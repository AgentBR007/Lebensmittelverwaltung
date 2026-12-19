#!/usr/bin/env bash
# Startskript im Add-on-Container
set -euo pipefail

DATA_ROOT="${DATA_ROOT:-/data}"
OPTIONS="$DATA_ROOT/options.json"
SSL_DIR="$DATA_ROOT/ssl"
HTTPS_PORT="${HTTPS_PORT:-8443}"
INGRESS_PORT="${INGRESS_PORT:-8099}"

# Optionen aus Home Assistant lesen und prüfen (nur erlaubte Zeichen)
read -r HOST IP WARN_DAYS < <(python3 - "$OPTIONS" <<'PY'
import ipaddress, json, os, re, sys
opts = json.load(open(sys.argv[1])) if os.path.exists(sys.argv[1]) else {}
host = str(opts.get("hostname") or "homeassistant.local").strip()
if not re.fullmatch(r"[A-Za-z0-9.-]{1,253}", host):
    print("Ungültiger Hostname – verwende homeassistant.local", file=sys.stderr)
    host = "homeassistant.local"
ip = str(opts.get("ip_address") or "").strip()
try:
    ip = str(ipaddress.ip_address(ip)) if ip else "-"
except ValueError:
    print(f"Ungültige IP-Adresse '{ip}' – wird ignoriert", file=sys.stderr)
    ip = "-"
try:
    days = max(0, min(60, int(opts.get("mhd_warntage", 3))))
except (TypeError, ValueError):
    days = 3
print(host, ip, days)
PY
)

mkdir -p "$SSL_DIR"
chmod 700 "$SSL_DIR"

# Haus-Zertifizierungsstelle (einmalig, 10 Jahre)
if [ ! -s "$SSL_DIR/ca.crt" ] || [ ! -s "$SSL_DIR/ca.key" ]; then
  echo "[Vorrat] Erzeuge Haus-Zertifikat …"
  openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 3650 \
    -keyout "$SSL_DIR/ca.key" -out "$SSL_DIR/ca.crt" \
    -subj "/CN=Lebensmittelverwaltung Haus-CA" \
    -addext "basicConstraints=critical,CA:TRUE" \
    -addext "keyUsage=critical,keyCertSign,cRLSign" 2>/dev/null
  rm -f "$SSL_DIR/server.crt"
fi

SAN="DNS:${HOST},DNS:localhost"
[ "$IP" != "-" ] && SAN="${SAN},IP:${IP}"

# Server-Zertifikat (800 Tage – iPhones akzeptieren max. 825); erneuern bei
# geänderter Adresse oder wenn es in 30 Tagen abläuft
if [ ! -s "$SSL_DIR/server.crt" ] \
   || [ "$(cat "$SSL_DIR/san.txt" 2>/dev/null)" != "$SAN" ] \
   || ! openssl x509 -checkend 2592000 -noout -in "$SSL_DIR/server.crt" >/dev/null 2>&1; then
  echo "[Vorrat] Erzeuge Server-Zertifikat für ${SAN}"
  cat > "$SSL_DIR/server.ext" <<EXT
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=${SAN}
EXT
  openssl req -newkey rsa:2048 -nodes -sha256 \
    -keyout "$SSL_DIR/server.key" -out "$SSL_DIR/server.csr" \
    -subj "/CN=${HOST}" 2>/dev/null
  openssl x509 -req -sha256 -days 800 -in "$SSL_DIR/server.csr" \
    -CA "$SSL_DIR/ca.crt" -CAkey "$SSL_DIR/ca.key" -CAcreateserial \
    -extfile "$SSL_DIR/server.ext" -out "$SSL_DIR/server.crt" 2>/dev/null
  echo "$SAN" > "$SSL_DIR/san.txt"
fi
chmod 600 "$SSL_DIR"/*.key

export LMV_DATA_DIR="$DATA_ROOT"
export LMV_CA_CERT_FILE="$SSL_DIR/ca.crt"
export LMV_HTTPS_PORT="$HTTPS_PORT"
export LMV_EXPIRY_WARNING_DAYS="${WARN_DAYS:-3}"

echo "[Vorrat] Version $(python3 -c 'import app; print(app.__version__)')"
# Datenbank einmal vorbereiten, bevor zwei Prozesse starten
python3 -c "from app.config import get_settings; from app.db import make_engine, init_db; s=get_settings(); s.data_dir.mkdir(parents=True, exist_ok=True); init_db(make_engine(s.database_url))"

echo "[Vorrat] Start: Home-Assistant-Seitenleiste (Port ${INGRESS_PORT}) und https://${HOST}:${HTTPS_PORT}"
uvicorn app.main:app --host 0.0.0.0 --port "$HTTPS_PORT" \
  --ssl-keyfile "$SSL_DIR/server.key" --ssl-certfile "$SSL_DIR/server.crt" --no-server-header &
# Nur dieser Prozess meldet die Sensoren an Home Assistant (sonst doppelt)
LMV_HA_PUBLISH=true LMV_HA_TOKEN="${SUPERVISOR_TOKEN:-}" \
  uvicorn app.main:app --host 0.0.0.0 --port "$INGRESS_PORT" --no-server-header &

# Endet ein Prozess, stoppt der Container (Home Assistant startet ihn neu)
wait -n
exit $?
