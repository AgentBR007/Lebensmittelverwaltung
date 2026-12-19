# Änderungen

## 0.4.0

- Umlagern zwischen Lagerorten: per Scan (dritter Modus „Umlagern“), über den Pfeil-Button in der Lagerort-Liste oder auf der Produktseite
- Beim Umlagern wird das MHD immer neu abgefragt (Datum, „Wie bisher“ oder „Ohne MHD“); Hinweis beim Ein- und Auftauen
- Der Gesamtbestand bleibt gleich, daher kein falscher Nachkaufen-Alarm; Umlagern ist eine einzige Transaktion
- Keine Datenbankänderung: ein Zurück auf 0.3.0 ist jederzeit möglich


## 0.3.0

- Suche über alle Produkte (Name, Marke, Barcode; Umlaute und Groß-/Kleinschreibung egal)
- Filter direkt in der Liste eines Lagerorts
- Liste aller Produkte mit Mindestbestand, auch wenn der Bestand 0 ist; Mindestbestand dort mit einem Tipp entfernbar

## 0.2.0

- Mindestbestand pro Produkt (über alle Lagerorte zusammen)
- Drei Sensoren in Home Assistant: `sensor.vorrat_unter_mindestbestand`, `sensor.vorrat_mhd_bald`, `sensor.vorrat_mhd_abgelaufen`
- Neue Option `mhd_warntage`: ab wie vielen Tagen vor Ablauf ein Produkt als „bald fällig“ gilt (Standard 3)

## 0.1.0

- Erste Version: vier Lagerorte, Barcode-Scanner, Produktsuche über Open Food Facts, Ein- und Ausbuchen, Sync zwischen Handys
- Eigene HTTPS-Adresse im Heimnetz (Port 8443) für die Handykamera
