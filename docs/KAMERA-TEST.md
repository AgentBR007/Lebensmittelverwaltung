# Kamera-Test auf iOS und Android

Browser geben die Kamera nur in einem **sicheren Kontext** frei: `https://…` oder `http://localhost`.
Vom Handy aus ist dein Rechner aber `http://192.168.x.y`. Deshalb gibt es den HTTPS-Entwicklungsmodus.

## Vorbereitung

1. Backend starten (Rechner):
   ```bash
   cd backend && .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
2. Frontend mit HTTPS starten:
   ```bash
   cd frontend && npm run dev:https
   ```
   Vite zeigt eine Adresse wie `https://192.168.178.23:5173`.
3. Handy ins selbe WLAN. Adresse öffnen.
4. Zertifikatswarnung bestätigen (selbst signiertes Entwicklungszertifikat):
   - **iOS Safari:** „Details einblenden“ → „diese Website besuchen“
   - **Android Chrome:** „Erweitert“ → „Weiter zu … (unsicher)“

> Die Rechner-Firewall muss Port 5173 im Heimnetz erlauben.
> Das Backend selbst bleibt auf `127.0.0.1`. Das Handy erreicht es über den Vite-Proxy.

## Prüfliste

| # | Test | iOS Safari | Android Chrome |
|---|---|---|---|
| 1 | „Scannen“ → Berechtigungsabfrage erscheint | ☐ | ☐ |
| 2 | Rückkamera (nicht Selfie) ist aktiv | ☐ | ☐ |
| 3 | EAN-13 (z. B. Nutella, Milch) wird in < 2 s erkannt | ☐ | ☐ |
| 4 | EAN-8 (kleine Packungen) wird erkannt | ☐ | ☐ |
| 5 | Vibration bei Treffer (nur Android) | – | ☐ |
| 6 | Taschenlampen-Taste erscheint und funktioniert (meist nur Android) | ☐ | ☐ |
| 7 | Kamera verweigern → verständliche Meldung | ☐ | ☐ |
| 8 | Scanner schließen → Kamera-Anzeige im Statusbereich erlischt | ☐ | ☐ |
| 9 | „Barcode eintippen“ funktioniert | ☐ | ☐ |
| 10 | Nach „Einbuchen“ startet der Scanner direkt wieder | ☐ | ☐ |
| 11 | Als App installiert (Home-Bildschirm) → Kamera geht auch dort | ☐ | ☐ |

**Als App installieren:**
- iOS: Teilen-Symbol → „Zum Home-Bildschirm“
- Android: Menü ⋮ → „App installieren“ / „Zum Startbildschirm hinzufügen“

## Bekannte Eigenheiten

- **iOS fragt öfter nach der Kamera**, besonders in der installierten App. Das ist ein Verhalten von Safari, kein Fehler.
- **Selbst signiertes Zertifikat:** Die PWA-Installation und der Offline-Cache (Service Worker) funktionieren damit nur eingeschränkt. Für einen vollständigen Test vor dem Add-on-Schritt kann man mit [mkcert](https://github.com/FiloSottile/mkcert) ein lokal vertrautes Zertifikat erzeugen.
- **Taschenlampe** ist unter iOS im Browser nicht ansteuerbar. Die Taste erscheint dort nicht.
- **Schlechtes Licht / gewölbte Dosen:** Barcode flacher halten, etwas Abstand (10–20 cm).
