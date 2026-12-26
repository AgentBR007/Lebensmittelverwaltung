# Änderungen

## 0.9.1

- Neu (Android): Langer Druck auf das App-Symbol zeigt „Ausbuchen“, „Einbuchen“ und „Umlagern“ und öffnet direkt den passenden Scanner
- Anleitung für eine Kachel „Ausbuchen“ im Android-Schnellmenü über die Home-Assistant-App, siehe „Dokumentation“

## 0.9.0

- Neu: Beim Einbuchen steht direkt unter dem Lagerort, wie viel von dem Produkt dort schon liegt, dazu die Mengen an anderen Lagerorten. Beim Wechsel des Lagerorts passt sich die Anzeige an
- Behoben: Wer in einer Liste ein Produkt oder Rezept öffnet und zurückgeht, landet wieder an derselben Stelle statt ganz oben. Auch der eingegebene Suchtext bleibt erhalten

## 0.8.0

- Neu: Karte „Vorrat“ für das Home-Assistant-Dashboard. Sie zeigt einen Lagerort, ausgewählte Produkte, „Läuft bald ab“, „Nachkaufen“ oder den gesamten Bestand – mit Plus und Minus zum direkten Ein- und Ausbuchen und „Rückgängig“ nach dem Ausbuchen
- Die Karte muss einmal eingerichtet werden, Anleitung unter „Dokumentation“. Danach kommen Neuerungen mit jedem Add-on-Update
- Neuer Sensor `sensor.vorrat_karte` (nur für die Karte)
- „Vorrat“ ist jetzt auch für Home-Assistant-Benutzer ohne Admin-Rechte freigegeben, sonst könnten sie die Karte nicht nutzen

## 0.7.0

- Neu: Flaschen- bzw. Packungsgröße bei Produkten in ml, l, g oder kg („Inhalt pro Flasche“, z. B. 700 ml)
- Einbuchen wahlweise in Flaschen („2 Flaschen“ = 1.400 ml) oder in ml
- Ausbuchen bei ml/g-Produkten über eine Auswahl: 2 cl, 4 cl, 10 cl, „Flasche leer“ (bucht genau den Rest der angebrochenen Flasche aus), andere Menge oder alles
- Bestand wird zusätzlich in Flaschen angezeigt („1 Flasche + 1 angebrochene (660 ml)“)
- Mindestbestand wird bei solchen Produkten in Flaschen eingegeben
- Bestehende Bestände in ml bleiben unverändert. Wo die Packungsgröße schon bekannt war (z. B. „0,7 l“ von Open Food Facts), wird die Flaschengröße automatisch übernommen; sonst weist die Produktseite darauf hin, sie einmal einzutragen

## 0.6.5

- Behoben: Beim Umlagern mehrerer Flaschen mit verschiedenen MHDs bekamen alle das älteste MHD. Jetzt behält standardmäßig jede Flasche ihr eigenes MHD („Wie bisher“); die Maske zeigt vorher, welche MHDs mitwandern
- Wahlweise „Neues MHD für alle“, z. B. beim Auftauen
- MHD-Feld zum direkten Eintippen: leer, nichts vorausgewählt, Zahlentastatur, Punkte werden automatisch gesetzt („301226“ → 30.12.26); Kalender-Knopf daneben für den System-Kalender

## 0.6.4

- Neu: „Produkt bearbeiten“ auf der Produktseite – Name, Marke, Packungsgröße und Einheit lassen sich nachträglich korrigieren
- Neu: Produkte ohne Bestand lassen sich löschen (z. B. falsch angelegte)
- Die Suche findet jetzt standardmäßig auch Produkte ohne Bestand; wer nur vorrätige sehen will, wählt „Im Bestand“

## 0.6.3

- Neu: Beim Einbuchen (Scan, ohne Barcode, „Mehr einbuchen“) kann jetzt direkt die Sorte eingetragen werden, mit Vorschlägen beim Tippen und einem automatischen Vorschlag aus dem Produktnamen
- Bei bereits bekannten Produkten lässt sich die Sorte beim Einbuchen ebenfalls ergänzen oder ändern

## 0.6.2

- Abgesichert: Ein Fehler beim Anlegen der Standardrezepte kann den Start des Add-ons nicht mehr verhindern; die Rezepte werden beim nächsten Start nachgeholt
- Das Add-on-Log zeigt beim Start die Versionsnummer

## 0.6.1

- Behoben: Das Add-on startete nach dem Update auf 0.6.0 nicht, weil die Standardrezepte im Add-on fehlten

## 0.6.0

- Neues Produktfeld „Sorte“ (z. B. Gin, Weißer Rum, Limette): Freitext mit Vorschlägen beim Tippen, dazu ein Vorschlag aus dem Produktnamen
- Rezepte: 29 klassische Cocktails als Startsammlung, eigene Rezepte anlegen, ändern und löschen
- Die Rezeptliste zeigt, was du jetzt mixen kannst und wo nur eine oder zwei Zutaten fehlen; im Rezept steht, welches Produkt in welchem Lagerort passt
- Eis und Wasser gelten immer als vorhanden, optionale Zutaten (Garnitur) zählen nicht als fehlend
- Die Produktsuche findet Produkte auch über ihre Sorte

## 0.5.0

- Lagerorte frei verwalten: neue anlegen, umbenennen, Symbol und Farbe wählen, Reihenfolge ändern, leere Lagerorte löschen
- Acht Symbole (u. a. Bar, Kiste, Korb, Regal) und acht Farben
- Startseite: „Lagerorte“ und „Mindestbestände“ als Schaltflächen unter den Kacheln
- Bestehende Lagerorte und Bestände bleiben beim Update unverändert

## 0.4.1

- Umlagern als eigene, übersichtliche Ansicht: „Von → Nach“ auf einen Blick, Menge mit Angabe des Vorrats
- MHD ist mit dem bisherigen Datum vorausgefüllt und lässt sich bei Bedarf ändern („Wie bisher“ stellt es zurück)
- Nach dem Umlagern aus einer Lagerort-Liste geht es direkt zurück in diese Liste

## 0.4.0

- Umlagern zwischen Lagerorten: per Scan (dritter Modus „Umlagern“), über den Pfeil-Button in der Lagerort-Liste oder auf der Produktseite
- Beim Umlagern wird das MHD immer abgefragt; Hinweis beim Ein- und Auftauen
- Der Gesamtbestand bleibt gleich, daher kein falscher Nachkaufen-Alarm; Umlagern ist eine einzige Transaktion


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
