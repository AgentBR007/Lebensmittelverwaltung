# Lebensmittelverwaltung

Lebensmittel per Barcode scannen, einbuchen und ausbuchen. Alle Daten bleiben auf deinem Home Assistant (Ordner `/data` des Add-ons, wird bei Updates behalten).

## Öffnen

- **Am PC:** Seitenleiste → „Vorrat“
- **Am Handy mit Kamera:** über die sichere Adresse `https://homeassistant.local:8443`. Die Einrichtung ist pro Handy einmalig nötig und wird in der App unter „Kamera auf diesem Handy einrichten“ erklärt.

## Warum eine eigene sichere Adresse?

Handys geben die Kamera nur Seiten mit verschlüsselter Verbindung (https) frei. Wird Home Assistant per `http://` geöffnet, gilt das auch für die Seitenleiste. Darum bringt das Add-on eine eigene https-Adresse mit. Das passende Zertifikat erzeugt es beim ersten Start selbst. Nichts davon ist aus dem Internet erreichbar.

## Sensoren in Home Assistant

Das Add-on legt drei Sensoren an und hält sie aktuell: sofort nach jeder Buchung, außerdem jede Minute.

| Sensor | Wert | Bedeutung |
|---|---|---|
| `sensor.vorrat_unter_mindestbestand` | Anzahl Produkte | Bestand (alle Lagerorte zusammen) unter dem Mindestbestand |
| `sensor.vorrat_mhd_bald` | Anzahl Produkte | MHD heute oder in den nächsten `mhd_warntage` Tagen |
| `sensor.vorrat_mhd_abgelaufen` | Anzahl Produkte | MHD vor heute |

Attribute jedes Sensors:

- `produkte`: Liste mit Details zu jedem Produkt
  - Mindestbestand: `name`, `marke`, `barcode`, `bestand`, `mindestbestand`, `fehlmenge`, `einheit`
  - MHD: `name`, `marke`, `menge`, `einheit`, `mhd` (JJJJ-MM-TT), `mhd_text` (TT.MM.JJJJ), `tage` (negativ = abgelaufen), `lagerorte`
- `namen`: nur die Produktnamen als einfache Liste

Den Mindestbestand stellst du in der App auf der Produktseite ein (Produkt antippen → „Mindestbestand“).

Alle Produkte mit Mindestbestand (auch ausgebuchte) findest du auf der Startseite unter „Mindestbestände verwalten“. Dort kannst du den Mindestbestand mit „Entfernen“ wieder löschen.

## Suche

Auf der Startseite „Produkt suchen“ antippen und einen Teil des Namens, der Marke oder des Barcodes eingeben. Umlaute und Groß-/Kleinschreibung sind egal, mehrere Wörter dürfen in beliebiger Reihenfolge stehen. In einem vollen Lagerort gibt es oben zusätzlich ein Suchfeld, das nur diesen Lagerort filtert.
Vorschau der Daten: `<Adresse der App>/api/ha/sensors`

Hinweis: Diese Sensoren lassen sich in Home Assistant nicht umbenennen. Nach einem Neustart von Home Assistant können sie bis zu einer Minute fehlen.

## Optionen

| Option | Bedeutung |
|---|---|
| `hostname` | Name, unter dem die Handys Home Assistant erreichen. Standard: `homeassistant.local` |
| `ip_address` | Optional: die IP-Adresse von Home Assistant (z. B. `192.168.178.50`), falls die Handys sie statt des Namens nutzen |
| `mhd_warntage` | Ab wie vielen Tagen vor Ablauf ein Produkt als „bald fällig“ gilt. Standard: 3 |

Nach einer Änderung das Add-on neu starten. Das Zertifikat wird dann automatisch angepasst, die Handys müssen es nicht neu installieren.

## Port

`8443` ist die sichere Adresse. Wer sie nicht braucht (z. B. mit Home Assistant Cloud), kann den Port im Reiter „Netzwerk“ leeren.

## Umlagern

Wenn du etwas an einen anderen Ort legst (z. B. Milch vom Vorratsschrank in den Kühlschrank):

- **Per Scan:** Scanner öffnen, oben „Umlagern“ wählen, Packung scannen.
- **Aus der Liste:** In einem Lagerort den Pfeil neben dem Produkt antippen.
- **Von der Produktseite:** „Umlagern“ antippen.

Dann den neuen Lagerort wählen und die Menge prüfen. Das MHD ist mit dem bisherigen Datum vorausgefüllt. Weil sich die Haltbarkeit mit dem Ort ändert (z. B. beim Auftauen), solltest du es kurz prüfen und bei Bedarf ändern oder „Ohne MHD“ wählen.

## Lagerorte

Auf der Startseite „Lagerorte“ antippen. Dort kannst du:

- mit „Neuer Lagerort“ einen Ort anlegen (Name, Symbol, Farbe),
- einen Ort antippen, um ihn umzubenennen oder Symbol und Farbe zu ändern,
- mit den Pfeilen die Reihenfolge auf der Startseite ändern,
- einen leeren Ort löschen. Liegt dort noch etwas, erst umlagern oder ausbuchen.

## Sorte und Rezepte

Jedes Produkt kann eine **Sorte** bekommen: ein allgemeiner Begriff wie „Gin“, „Weißer Rum“ oder „Limette“. Produkt antippen, dann „Sorte“. Beim Tippen schlägt die App bekannte Sorten vor. Steckt eine bekannte Sorte schon im Produktnamen, bietet sie diese direkt an.

Über die Sorte verbindet die App deinen Bestand mit den **Rezepten** (Startseite, „Rezepte“). Dort steht oben, was du jetzt mixen kannst, darunter, wo nur eine oder zwei Zutaten fehlen. Im Rezept siehst du, welches Produkt in welchem Lagerort passt.

- 29 klassische Cocktails sind schon dabei. Du kannst sie ändern oder löschen, gelöschte kommen nicht wieder.
- Eigene Rezepte legst du mit „Neues Rezept“ an.
- Eis und Wasser gelten immer als vorhanden. Als „optional“ markierte Zutaten, etwa eine Garnitur, zählen nicht als fehlend.
