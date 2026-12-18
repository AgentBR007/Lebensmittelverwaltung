# Lebensmittelverwaltung

Lebensmittel im Haushalt per Barcode scannen, einbuchen und ausbuchen, als Home-Assistant-Add-on für Home Assistant Green.
Die Daten bleiben zu Hause auf dem Home Assistant. Produktnamen und -bilder kommen von [Open Food Facts](https://world.openfoodfacts.org).

## Installation in Home Assistant

1. **Einstellungen → Add-ons → Add-on Store**
2. Oben rechts **⋮ → Repositories**
3. Diese Adresse einfügen und **Hinzufügen** tippen:
   `https://github.com/AgentBR007/Lebensmittelverwaltung`
4. Den Store neu laden (⋮ → Nach Updates suchen). Unten erscheint **Lebensmittelverwaltung**.
5. Öffnen → **Installieren**. Das dauert beim ersten Mal einige Minuten, weil der Green die App selbst baut.
6. **Starten** und **In Seitenleiste anzeigen** einschalten.

Danach steht links in der Seitenleiste **Vorrat**.

## Auf dem Handy nutzen (iPhone und Android)

Die Kamera funktioniert nur über eine verschlüsselte Adresse. Das Add-on bringt dafür eine eigene mit:

1. Am Handy im Browser (iPhone: Safari, Android: Chrome) öffnen: `https://homeassistant.local:8443`
2. Die Warnung einmal bestätigen.
3. In der App auf **Kamera auf diesem Handy einrichten** tippen und der Anleitung folgen (Zertifikat einmal installieren).
4. **Zum Home-Bildschirm hinzufügen**. Danach startet „Vorrat“ wie eine normale App.

## Für Entwickler

Code: `lebensmittelverwaltung/backend` (Python, FastAPI, SQLite) und `lebensmittelverwaltung/frontend` (React, TypeScript, PWA).
Architektur: [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md). Lokales Entwickeln und Tests: [`docs/ENTWICKLUNGSSCHRITTE.md`](docs/ENTWICKLUNGSSCHRITTE.md).
