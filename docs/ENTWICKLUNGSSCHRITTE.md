# Entwicklungsschritte 1–8

Für jeden Schritt: welche Dateien entstanden sind und wie du ihn prüfst.
> Seit dem Add-on liegen `backend/` und `frontend/` im Ordner `lebensmittelverwaltung/`. Alle Pfade unten beziehen sich auf diesen Ordner.

---

## 1. Projektstruktur

```
lebensmittelverwaltung/
├── README.md                  Einrichten, Starten, Testen
├── docs/
│   ├── ARCHITEKTUR.md         Architektur, Datenmodell, API
│   ├── ENTWICKLUNGSSCHRITTE.md  diese Datei
│   └── KAMERA-TEST.md         Prüfliste iOS/Android
├── backend/
│   ├── requirements.txt       Laufzeit-Abhängigkeiten
│   ├── requirements-dev.txt   + pytest
│   ├── pytest.ini
│   ├── .env.example           Beispiel-Einstellungen
│   ├── app/                   FastAPI-Anwendung
│   └── tests/                 pytest
└── frontend/
    ├── package.json, vite.config.ts, tsconfig.json, index.html
    ├── public/                App-Icons
    └── src/                   React-App + Tests (src/test)
```

**Prüfen:** Ordner ansehen. Danach weiter mit „Einrichten“ im README.

---

## 2. Architektur

**Datei:** `docs/ARCHITEKTUR.md`

**Prüfen:** Lesen. Die wichtigsten Entscheidungen: ein Backend als einzige Quelle der Wahrheit, SQLite-Datei im Datenordner, Sync über einen Änderungszähler, Open Food Facts nur über das Backend.

---

## 3. Datenmodell

**Dateien:** `backend/app/models.py`, `backend/app/db.py`, `backend/app/schemas.py`, `backend/app/gtin.py`

- `Product` und `StockBatch` sind getrennte Tabellen. Ein Produkt hat beliebig viele Chargen.
- Charge: `product_id`, `location_id`, `quantity`, `best_before` (optional), `created_at`
- `barcode` ist UNIQUE, damit ein Produkt nicht doppelt angelegt werden kann.
- Beim allerersten Start werden 4 Standard-Lagerorte angelegt. Danach lassen sie sich in der App frei verwalten.

**Prüfen:**
```bash
cd backend
.venv/bin/uvicorn app.main:app --reload        # Windows: .venv\Scripts\uvicorn …
```
Danach liegt die Datei `backend/data/lebensmittel.db`. Öffne <http://localhost:8000/api/locations>. Dort müssen vier Lagerorte stehen. Optional kannst du die Datei mit „DB Browser for SQLite“ ansehen.

---

## 4. Startseite

**Dateien:** `frontend/src/main.tsx`, `App.tsx`, `pages/HomePage.tsx`, `components/common.tsx` (Scan-Taste), `components/Icons.tsx`, `hooks/useLocations.tsx`, `hooks/useLiveData.tsx`, `utils/locations.ts`, `styles/app.css`, `public/*`

**Prüfen:** Backend läuft, dann:
```bash
cd frontend
npm run dev
```
Öffne <http://localhost:5173>. Du siehst vier farbige Lagerort-Kacheln, unten die Taste „Scannen“. Mit den Entwicklertools des Browsers (Gerätesymbol) kannst du ein iPhone-Format einstellen.

---

## 5. Barcode-Scanner

**Dateien:** `frontend/src/components/BarcodeScanner.tsx`, `pages/ScannerPage.tsx`, `utils/gtin.ts`

- Android/Chrome: native `BarcodeDetector`-API. iOS/Safari: ZXing (wird erst beim Öffnen des Scanners geladen).
- Akzeptiert EAN-13, EAN-8, UPC-A, UPC-E, aber nur mit korrekter Prüfziffer. Das verhindert Fehllesungen.
- Taschenlampe (wo unterstützt, meist Android), Vibration bei Treffer, „Barcode eintippen“ als Ausweg.
- Verständliche Meldungen, wenn die Kamera verweigert wird, fehlt oder kein HTTPS vorliegt.

**Prüfen am Rechner:** „Scannen“ antippen. Der Browser fragt nach der Kamera. Halte einen Barcode vor die Webcam.
**Prüfen am Handy:** Siehe `docs/KAMERA-TEST.md`. Das Handy braucht HTTPS, deshalb `npm run dev:https`.

---

## 6. Produktsuche über Open Food Facts

**Dateien:** `backend/app/services/off_client.py`, `services/products.py`, `routers/products.py`, `frontend/src/pages/BarcodePage.tsx`

**Prüfen (Backend direkt):**
```bash
curl http://localhost:8000/api/products/lookup/3017624010701
```
→ `"status":"found"` mit Name „Nutella“. Rufst du es ein zweites Mal auf, steht dort `"from_cache":true`.

**Ausfall simulieren:** Backend mit einer falschen Adresse starten:
```bash
LMV_OFF_BASE_URL=https://example.invalid .venv/bin/uvicorn app.main:app
```
→ Die Suche antwortet `"status":"unavailable"`, die App zeigt die manuelle Erfassung mit Hinweis.

---

## 7. Ein- und Ausbuchen

**Dateien:** `backend/app/services/stock.py`, `routers/stock.py`, `routers/locations.py`, `services/revision.py`, `frontend/src/components/BookInForm.tsx`, `pages/LocationPage.tsx`, `pages/ProductPage.tsx`, `pages/NewProductPage.tsx`

**Prüfen in der App:**
1. „Scannen“ → „Barcode eintippen“ → `3017624010701` → Lagerort, Menge, MHD (z. B. „1 Woche“) → „Einbuchen“
2. Kachel des Lagerorts öffnen → das Produkt steht dort mit Menge und MHD
3. „−“ antippen → Menge sinkt um 1
4. Scanner auf „Ausbuchen“ stellen → denselben Barcode eingeben → „1 Stk ausbuchen“
5. **Sync:** Die App in zwei Browserfenstern (oder auf Handy + Rechner) öffnen, in einem buchen. Spätestens nach 4 Sekunden ist das andere aktuell.

---

## 8. Tests

**Backend** (`backend/tests/`, 47 Tests):

| Datei | Prüft |
|---|---|
| `test_gtin.py` | Prüfziffern |
| `test_off_client.py` | Parsing, 404, Timeout, Verbindungsfehler, 503, 429, kaputtes JSON, User-Agent |
| `test_products.py` | Suche, Cache, alter Cache bei Ausfall, lokal vor OFF, keine Dubletten, Validierung |
| `test_stock.py` | 4 Lagerorte, Ein-/Ausbuchen, Zusammenfassen, MHD-Reihenfolge, Überbuchung, Sync-Zähler, **Daten bleiben nach Neustart erhalten** |

Open Food Facts wird in den Tests simuliert. Sie laufen also ohne Internet.

```bash
cd backend && .venv/bin/pytest
```

**Frontend** (`frontend/src/test/`, 11 Tests): deutsche Mengen- und Datumsformate, MHD-Texte, Barcode-Prüfung inkl. UPC-E, Startseite rendert vier Lagerorte und die Scan-Taste.

```bash
cd frontend && npm test
```
