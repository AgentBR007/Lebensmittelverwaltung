# Architektur

## Überblick

```
 Handy A (PWA)      Handy B (PWA)      Tablet …
      │                  │                │
      └──────── WLAN / Heimnetz ──────────┘
                         │  HTTP(S), REST /api/…
               ┌─────────▼──────────┐
               │  FastAPI-Backend   │  ← später: HA-Add-on-Container (ARM64)
               │  (Python, uvicorn) │
               │   ├─ REST-API      │
               │   ├─ liefert das gebaute Frontend aus (Produktion)
               │   └─ OFF-Client ───┼──► Open Food Facts API v3 (nur Produktdaten)
               └─────────┬──────────┘
                         │ SQLAlchemy
               ┌─────────▼──────────┐
               │ SQLite-Datei       │  data/lebensmittel.db  (Add-on: /data)
               └────────────────────┘
```

- **Eine Quelle der Wahrheit:** Alle Geräte sprechen mit demselben Backend. Es gibt keine Cloud-Datenbank für den eigenen Bestand.
- **Ins Internet geht nur das Backend**, und nur zu Open Food Facts (Produktname, Marke, Bild). Der eigene Bestand verlässt das Heimnetz nie.
- **Keine öffentliche Freigabe:** Das Backend lauscht nur im Heimnetz. Später läuft es hinter dem Home-Assistant-Ingress.

## Backend (`backend/`)

| Datei | Aufgabe |
|---|---|
| `app/main.py` | App-Fabrik `create_app()`, Fehlerbehandlung, Router, Ausliefern des gebauten Frontends |
| `app/config.py` | Einstellungen über Umgebungsvariablen `LMV_*` (Datenordner, OFF-Timeout, Cache-Dauer) |
| `app/db.py` | SQLite-Engine (WAL, Fremdschlüssel), Tabellen anlegen, beim ersten Start 4 Standard-Lagerorte anlegen, Migration |
| `app/models.py` | Datenmodell (siehe unten) |
| `app/schemas.py` | Pydantic-Schemas für Ein- und Ausgabe, Validierung |
| `app/gtin.py` | EAN/GTIN-Prüfziffer |
| `app/services/off_client.py` | Open Food Facts v3, wirft nie Netzwerkfehler nach oben |
| `app/services/products.py` | Suche (lokal → Cache → OFF), Anlage ohne Dubletten |
| `app/services/stock.py` | Einbuchen, Ausbuchen (Charge / nach MHD), Lagerort-Übersichten |
| `app/services/revision.py` | Änderungszähler für den Geräte-Sync |
| `app/routers/*.py` | REST-Endpunkte |

### Produktsuche per Barcode

```
GET /api/products/lookup/{barcode}
  1. Prüfziffer falsch?        → status "invalid"
  2. Produkt lokal bekannt?     → status "local"  (kein Internet nötig)
  3. frischer Cache-Eintrag?    → "found"/"not_found", from_cache = true
  4. Open Food Facts fragen     → Ergebnis cachen → "found"/"not_found"
  5. OFF-Ausfall (Timeout, 5xx, 429, kaputtes JSON):
       alter Cache vorhanden?   → "found" mit Hinweis
       sonst                    → "unavailable" → App zeigt manuelle Erfassung
```

Cache-Dauer: gefundene Produkte 30 Tage, „nicht gefunden“ 3 Tage. Beides ist einstellbar.
Open Food Facts bekommt einen eigenen User-Agent. Lesezugriffe sind dort auf 100 pro Minute begrenzt, für einen Haushalt also kein Thema.

### Geräte-Sync

Jede schreibende Aktion erhöht in derselben Transaktion den Zähler `meta.revision`.
Die App fragt alle 4 Sekunden `GET /api/revision` ab, außerdem beim Zurückkehren in die App.
Ändert sich der Wert, laden die offenen Seiten neu. Das ist einfach und robust und braucht keine WebSockets. Hinter dem HA-Ingress funktioniert es problemlos.

### Sensoren für Home Assistant

`app/services/ha_sensors.py` berechnet drei Sensoren (unter Mindestbestand, MHD bald, MHD abgelaufen) und meldet sie per `POST /api/states/<entity>` über die Home-Assistant-API (`homeassistant_api: true`, Token `SUPERVISOR_TOKEN`). Ein Hintergrund-Thread prüft alle 2 Sekunden den Änderungszähler und meldet bei Änderungen sofort, sonst jede Minute. Im Add-on meldet nur der Ingress-Prozess (`LMV_HA_PUBLISH`), damit nichts doppelt kommt. Lokal ohne Token ist das Melden aus. Vorschau: `GET /api/ha/sensors`.

**Dashboard-Karte:** `app/karte/vorrat-karte.js` ist die Ladedatei, die der Nutzer einmalig nach `/config/www` legt. Sie liest aus `sensor.vorrat_karte` den Ingress-Pfad des Add-ons, öffnet über Home Assistant eine Ingress-Sitzung (`supervisor/ingress/session`, bei älteren Versionen `supervisor/api`) und lädt `vorrat-karte-inhalt.js` aus dem Add-on. Der Wert des Sensors ist der Änderungszähler: Ändert er sich, lädt die Karte neu. Damit Benutzer ohne Admin-Rechte sie nutzen können, steht `panel_admin: false` in der `config.yaml`. Das Add-on braucht keinen Zugriff auf den Konfigurationsordner.

## Datenmodell

```
storage_locations            products                        stock_batches
─────────────────            ────────                        ─────────────
id         PK                id          PK                  id           PK
key        UNIQUE            barcode     UNIQUE, NULL erlaubt product_id   FK → products (CASCADE)
name                         name                            location_id  FK → storage_locations
icon                         brand                           quantity     > 0 (CHECK)
sort_order                   image_url                       best_before  NULL = kein MHD
                             package_size  ("400 g")         created_at
                             unit  (Stk, Pkg, g, kg, ml, l)
                             min_stock  NULL = nicht überwacht
                             source ("off" | "manual")
                             created_at, updated_at

off_cache                    meta
─────────                    ────
barcode    PK                key   PK   ("revision", "schema_version")
status     found/not_found   value
payload    JSON
fetched_at
```

Regeln:

- **Keine Dubletten:** `products.barcode` ist UNIQUE. `POST /api/products` gibt bei bekanntem Barcode das vorhandene Produkt zurück (HTTP 200 statt 201), auch wenn zwei Geräte gleichzeitig anlegen.
- **Mindestbestand** gilt für alle Lagerorte zusammen. Bestehende Datenbanken bekommen die Spalte beim Start automatisch (`_migrate` in `db.py`), die Daten bleiben erhalten.
- **Produkte ohne Barcode** (Eier vom Hof) sind erlaubt.
- **Chargen zusammenfassen:** Wird dasselbe Produkt am selben Tag mit gleichem MHD in denselben Lagerort gebucht, erhöht sich die vorhandene Charge. Drei nacheinander gescannte Joghurts ergeben also eine Charge mit Menge 3.
- **Ausbuchen nach MHD:** `POST /api/products/{id}/consume` nimmt zuerst die Charge mit dem ältesten MHD, Chargen ohne MHD zuletzt.
- Fällt eine Charge auf 0, wird sie gelöscht.

## REST-API

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/health` | Lebenszeichen |
| GET | `/api/revision` | Änderungszähler (Sync) |
| GET | `/api/locations` | Lagerorte mit Anzahl und fälligen MHDs |
| POST | `/api/locations` | Lagerort anlegen (Name, Symbol, Farbe) |
| PATCH/DELETE | `/api/locations/{id}` | Lagerort ändern / leeren Lagerort löschen |
| PUT | `/api/locations/order` | Reihenfolge der Lagerorte |
| GET | `/api/locations/{id}/stock` | Produkte eines Lagerorts mit Chargen |
| GET | `/api/products/lookup/{barcode}` | Barcode-Suche |
| GET | `/api/products?q=&in_stock=&with_min_stock=` | Suche in Name, Marke, Barcode (Teilwörter, Umlaute egal) |
| POST | `/api/products` | Produkt anlegen (ohne Dubletten) |
| GET/PATCH | `/api/products/{id}` | Produkt lesen / ändern (u. a. `min_stock`) |
| GET | `/api/ha/sensors` | Vorschau der Home-Assistant-Sensoren |
| POST | `/api/products/{id}/consume` | Ausbuchen nach MHD (optional pro Lagerort) |
| GET | `/api/sorten` | Bekannte Sorten aus Produkten und Rezepten (für Vorschläge) |
| GET/POST | `/api/recipes` | Rezepte mit fehlenden Zutaten / Rezept anlegen |
| GET/PUT/DELETE | `/api/recipes/{id}` | Rezept mit Abgleich je Zutat / ändern / löschen |
| POST | `/api/stock/move` | Umlagern (Quelle, Ziel, Menge, neues MHD) in einer Transaktion |
| POST | `/api/stock` | Einbuchen |
| POST | `/api/stock/{id}/consume` | Teilmenge einer Charge ausbuchen |
| DELETE | `/api/stock/{id}` | Charge ganz ausbuchen |

Interaktive Doku: <http://localhost:8000/docs>

## Frontend (`frontend/`)

React 19 + TypeScript + Vite, PWA über `vite-plugin-pwa`.

| Pfad | Aufgabe |
|---|---|
| `src/App.tsx` | Routen (HashRouter, funktioniert auch hinter dem HA-Ingress) |
| `src/api/` | typisierter REST-Client mit Timeouts und deutschen Fehlermeldungen |
| `src/hooks/useLiveData.tsx` | Sync-Polling + `useApiData` (lädt bei Änderungen automatisch neu) |
| `src/hooks/useLocations.tsx`, `useToast.tsx` | Lagerorte, Kurzmeldungen |
| `src/components/BarcodeScanner.tsx` | Kamera + Erkennung (nativer BarcodeDetector, sonst ZXing) |
| `src/components/BookInForm.tsx` | Einbuchen: Lagerort, Menge, MHD (+ Name bei neuen Produkten) |
| `src/components/common.tsx` | Scan-Taste, Kopfzeile, Bild, Mengenwähler, Chargenliste |
| `src/pages/` | Start, Lagerort, Scanner, Barcode-Ergebnis, Produkt, Ohne Barcode |
| `src/utils/format.ts` | deutsche Mengen- und Datumsformate, MHD-Texte |
| `src/styles/app.css` | Gestaltung |

**Bedienablauf Einbuchen:** Scannen → Produkt erscheint (Lagerort vorausgewählt, Menge 1) → „Einbuchen“ → zurück im Scanner für das nächste Produkt.
**Ausbuchen:** Im Scanner auf „Ausbuchen“ stellen → scannen → „1 Stk ausbuchen“. Alternativ in der Lagerort-Liste auf „−“ tippen.

## Home-Assistant-Add-on

Umgesetzt im Ordner `lebensmittelverwaltung/` (`config.yaml`, `Dockerfile`, `run.sh`). Das Add-on läuft auf zwei Wegen:

- **Ingress (Port 8099, intern):** App in der HA-Seitenleiste „Vorrat“
- **Eigene HTTPS-Adresse (Port 8443, Heimnetz):** für die Handykamera, wenn HA nur per http läuft. Beim ersten Start erzeugt `run.sh` eine Haus-Zertifizierungsstelle (10 Jahre) und ein Server-Zertifikat (800 Tage, wird automatisch erneuert). Die Handys vertrauen der Haus-CA einmalig über die Seite „Kamera einrichten“.

Weitere Eigenschaften:

- Datenordner per `LMV_DATA_DIR=/data`. `/data` bleibt bei Add-on-Updates erhalten.
- Backend liefert das gebaute Frontend selbst aus (`LMV_FRONTEND_DIST`), also ein Container, ein Port.
- Relative Pfade (`base: './'`, HashRouter, `api/…` relativ), damit der Ingress-Pfad `/api/hassio_ingress/<token>/` funktioniert.
