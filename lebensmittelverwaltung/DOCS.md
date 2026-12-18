# Lebensmittelverwaltung

Lebensmittel per Barcode scannen, einbuchen und ausbuchen. Alle Daten bleiben auf deinem Home Assistant (Ordner `/data` des Add-ons, wird bei Updates behalten).

## Öffnen

- **Am PC:** Seitenleiste → „Vorrat“
- **Am Handy mit Kamera:** über die sichere Adresse `https://homeassistant.local:8443`. Die Einrichtung ist pro Handy einmalig nötig und wird in der App unter „Kamera auf diesem Handy einrichten“ erklärt.

## Warum eine eigene sichere Adresse?

Handys geben die Kamera nur Seiten mit verschlüsselter Verbindung (https) frei. Wird Home Assistant per `http://` geöffnet, gilt das auch für die Seitenleiste. Darum bringt das Add-on eine eigene https-Adresse mit. Das passende Zertifikat erzeugt es beim ersten Start selbst. Nichts davon ist aus dem Internet erreichbar.

## Optionen

| Option | Bedeutung |
|---|---|
| `hostname` | Name, unter dem die Handys Home Assistant erreichen. Standard: `homeassistant.local` |
| `ip_address` | Optional: die IP-Adresse von Home Assistant (z. B. `192.168.178.50`), falls die Handys sie statt des Namens nutzen |

Nach einer Änderung das Add-on neu starten. Das Zertifikat wird dann automatisch angepasst, die Handys müssen es nicht neu installieren.

## Port

`8443` ist die sichere Adresse. Wer sie nicht braucht (z. B. mit Home Assistant Cloud), kann den Port im Reiter „Netzwerk“ leeren.
