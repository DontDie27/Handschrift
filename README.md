# Handschrift-Generator

Buchstaben einmal (oder mehrmals) von Hand zeichnen, Text eingeben und als
Handschrift-PDF oder -PNG herunterladen. Läuft komplett im Browser, ohne Server-Logik
und ohne Anmeldung. Alle Daten bleiben im `localStorage`.

## Starten

ES-Module brauchen einen kleinen Webserver (ein Doppelklick auf `index.html` reicht nicht):

```bash
cd handschrift-generator
python3 -m http.server 8000     # oder: npx serve .
# → http://localhost:8000
```

## Funktionsweise

1. **Zeichnen** (`ui-letters.js`, `drawing.js`): Jedes Zeichen wird als **Vektor-Striche**
   gespeichert, nicht als Bild. Ein Strich besteht aus Punkten `[x, y, druck]`.
   Beim Speichern normalisiert `glyph.js` die Koordinaten: x beginnt am linken Rand
   des Zeichens, y ist relativ zur Grundlinie, und beides ist durch die Größe der
   Zeichenfläche geteilt. Dadurch lässt sich jedes Zeichen in jeder Größe und Farbe
   verlustfrei rendern. Pro Zeichen sind beliebig viele Varianten möglich.
2. **Layout** (`renderer.js` → `layoutDocument`): Der Text wird in Wörter zerlegt und mit
   Wortumbruch auf Zeilen und Seiten verteilt. Alle Positionen sind in **Millimetern**.
   Pro Zeichen wählt der Generator zufällig eine Variante (`variation`) und versetzt,
   dreht und skaliert sie leicht (`messiness`). Dazu kommen schräge Zeilen und
   unregelmäßige Ränder. Der Zufall ist geseedet: Gleicher Seed ergibt gleiches
   Ergebnis, „Neu mischen“ erhöht den Seed.
3. **Malen** (`renderer.js` → `paintPage`): Papier (liniert, kariert …) und Zeichen
   werden in beliebiger Auflösung auf ein Canvas gemalt (`k` = Pixel pro mm).
   Vorschau, PNG (300 dpi) und PDF (~200 dpi, jsPDF) nutzen dieselbe Funktion.
   Fehlende Zeichen erscheinen in einer Ersatzschrift und werden als Chips angezeigt.

## Dateistruktur

| Datei | Aufgabe |
|---|---|
| `js/main.js` | Einstiegspunkt, verdrahtet Text, Vorschau, Export, Backup |
| `js/store.js` | Zentraler Zustand, Persistenz, Event-Bus (`on` / `emit`) |
| `js/settings.js` | **Einstellungs-Schema** und Standardwerte, Papier- und Seitenformate |
| `js/ui-settings.js` | Erzeugt die Einstellungs-UI automatisch aus dem Schema |
| `js/alphabet.js` | Zeichensätze (Tabs im Schrift-Bereich) |
| `js/ui-letters.js` | Schrift-Bereich: Raster, Zeichenfläche, Varianten, Schnell-Modus |
| `js/drawing.js` | Zeichenfläche (Pointer Events, Stiftdruck, Radierer) |
| `js/glyph.js` | Geometrie: Hilfslinien, Normalisierung, Strich-Rendering |
| `js/renderer.js` | Layout (Text → Positionen) und Seitenrendering |
| `js/export.js` | PDF, PNG, Handschrift als JSON |
| `vendor/jspdf.umd.min.js` | jsPDF 2.5.1 (MIT), wird erst beim PDF-Export geladen |

## Typische Erweiterungen

- **Neue Einstellung:** einen Eintrag in `SETTINGS_SCHEMA` und `DEFAULT_SETTINGS`
  (`settings.js`) anlegen und den Wert in `layoutDocument` oder `paintPage` als
  `s.deinKey` verwenden. Die UI entsteht automatisch.
- **Neues Papier:** einen Key in `PAPERS` anlegen und einen Zweig in `paintPaper`
  (`renderer.js`) ergänzen.
- **Neue Zeichen oder Sprachen:** eine Gruppe in `CHAR_GROUPS` (`alphabet.js`) ergänzen.
- **Formatierung** (z. B. `**fett**`, `==Marker==`): den Text vor dem Layout parsen,
  Items mit Stil-Flags versehen und in `paintPage` auswerten (dickere Striche,
  Markerrechteck).
- **Vektor-PDF / SVG-Export:** Das Layout liefert schon Positionen in mm. Ein zweiter
  „Painter“ kann daraus Pfade für jsPDF (`pdf.lines`) oder SVG erzeugen.
- **Konten / Cloud-Sync:** `store.js` ist die einzige Stelle mit Persistenz. Dort
  `load` und `persist` gegen eine API austauschen.
