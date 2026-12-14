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

## Als Web-App installieren (PWA)

Die Web-Version ist eine installierbare Web-App: `manifest.webmanifest`, Symbole in
`icons/`, `sw.js` (Offline-Cache) und `js/pwa.js` (Installieren-Knopf, iOS-Hinweis,
Update-Hinweis, dauerhafter Speicher).

- **Android/Chrome/Edge:** Knopf „Installieren“ im Hinweisbalken.
- **iPhone/iPad:** in Safari auf Teilen → „Zum Home-Bildschirm“.
- Auf Handy und Tablet öffnet der Export das **Teilen-Menü**, damit die Datei direkt in
  Notability, GoodNotes oder „Dateien“ landet.
- **Updates:** Nach jeder Änderung `VERSION` in `sw.js` erhöhen und neue Dateien in
  `FILES` eintragen. Installierte Apps fragen dann, ob sie neu laden sollen.
- **Hosting:** Eine PWA braucht HTTPS auf einer eigenen Adresse, zum Beispiel GitHub
  Pages, Netlify oder Cloudflare Pages. Einfach den Projektordner (ohne `android/`)
  hochladen.

## Aufbau der Oberfläche

Eine Leiste unten wechselt zwischen vier Bereichen (`js/nav.js`, Adresse `#write`,
`#font`, `#scan`, `#settings`, die Zurück-Taste funktioniert):

- **Schreiben:** Text, Vorschau, Aussehen der Schrift (Presets), Export
- **Meine Schrift:** Buchstaben zeichnen und verwalten
- **Scannen:** aus geschriebenem Text oder mit Vorlage
- **Einstellungen:** Sprache, Darstellung (hell/dunkel/System), Sicherung, Version, Updates
  (`js/ui-app-settings.js`, Version in `js/version.js`)

**Sprachen** (`js/i18n.js`): Deutsch und Englisch. Der deutsche Text ist zugleich der
Schlüssel, `t('Speichern')` liefert auf Englisch „Save“. Statische HTML-Texte übersetzt
`translateDom()` beim Start. Neue Sprache: in `LANGUAGES` eintragen und ein Wörterbuch
wie `EN` anlegen. Ohne Eintrag erscheint der deutsche Text.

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
   Vorschau, PNG (300 dpi) und PDF (~200 dpi, eigener PDF-Schreiber) nutzen dieselbe Funktion.
   Fehlende Zeichen erscheinen in einer Ersatzschrift und werden als Chips angezeigt.

## Natürlicheres Schriftbild und Presets (`js/naturalize.js`)

Weil jeder Buchstabe einzeln im Kasten gezeichnet wird, sitzt er mal zu hoch oder zu
tief und ist mal zu groß oder zu klein. `naturalize.js` misst die typischen Maße
der eigenen Handschrift (Median von x-Höhe, Oberlängen und Großbuchstaben) und
gleicht jeden Buchstaben zu einem einstellbaren Anteil an: Fuß auf die Grundlinie,
Unterlängen am Kopf ausgerichtet, Größe auf das typische Maß. Dazu kommen leichte
Form- und Abstandsvariation, eine sanfte Wellung der Grundlinie und ein Rand, der
langsam driftet statt zu springen.

Eigene Presets: aktuelle Einstellungen unter einem Namen speichern (nur lokal im
Browser bzw. in der App, `hs.presets.v1`), anwenden, überschreiben, löschen. Sie sind in
der Handschrift-Sicherung (.json) enthalten.

Fertige Presets (`PRESETS` in `settings.js`): **Personal**, Ordentlich, Schnelle Notizen,
Brief, Unverändert. Sie setzen nur Schriftwerte, nicht Farbe, Papier oder Ränder.

## Handschrift scannen (`js/scan.js`, `js/scan-template.js`)

Statt jeden Buchstaben einzeln zu zeichnen: Vorlage (PDF, A4, 10 × 10 Kästchen mit
Ecken-Markierungen) herunterladen, ausfüllen (Papier oder Notiz-App), als Foto, Bild
oder PDF hochladen. Die Erkennung findet die vier Markierungen (auch auf schrägen
Fotos, per Homographie), schneidet jedes Schreibfeld aus, trennt Tinte vom
hellgrauen Vordruck, dünnt sie auf die Mittellinie aus (Zhang-Suen) und verfolgt das
Skelett zu echten Stiftstrichen mit gemessener Strichbreite. Dadurch bleiben die
Buchstaben auch in Samsung Notes und Notability radierbar. PDFs rendert pdf.js
(Apache 2.0, `vendor/pdfjs/`, wird nur beim Scannen einer PDF geladen).

### Aus einem geschriebenen Text lernen (`js/text-scan.js`)

Foto/Bild/PDF eines beliebigen handgeschriebenen Textes plus der abgetippte Text. Die
App findet Tinte (Papierlinien werden ignoriert), Zeilen (horizontale Projektion) und
Buchstaben (Hauptteile, dann Kleinteile wie i-Punkte und Umlautpunkte per Überlappung).
Ein Needleman-Wunsch-Abgleich ordnet die Buchstaben dem Text zu, mit Wortgrenzen und
Buchstabenhöhe (klein, x-Höhe, hoch, Unterlänge) als Hinweisen. Übernommen werden nur
Wörter, die vollständig passen. Grundlinie und x-Höhe je Zeile bestimmen die Skalierung.
Pro Zeichen werden bis zu 5 Varianten gespeichert. Funktioniert mit Druckschrift, nicht
mit verbundener Schreibschrift. Die Strich-Umwandlung teilen sich beide Scan-Arten
(`js/vectorize.js`).

## Schreibschrift (`js/cursive.js`)

Für die 30 Kleinbuchstaben gibt es je drei Formen, gespeichert unter `cur:<Zeichen>:<Form>`:
**Normal** (Anschluss unten, geschrieben zwischen „u_u“), **Anschluss oben** (nach o, v, w, b, r, ö,
zwischen „o_o“) und **Wortanfang** (vor „_u“). Großbuchstaben, Ziffern und Satzzeichen bleiben
Druckschrift. Pro Form sind mehrere Varianten möglich.

- **Zeichnen** („Meine Schrift“ → Schreibschrift): breiter Kasten (2,2 : 1) mit blassen
  Hilfsbuchstaben und zwei Anschlusspunkten. Beim Speichern schneidet `finalizeCursive` alles ab,
  was in die Hilfsbuchstaben ragt, kürzt zu lange Anschlussbögen auf eine natürliche Länge
  (Bereich mit viel senkrechter Bewegung = Buchstabe) und speichert Anfangs- und Endpunkt
  (`entry`, `exit`).
- **Vorlage** (`drawCursiveTemplate`, 2 Seiten, 90 Felder): Seitenkennung über kleine Quadrate
  unten in der Mitte. Beim Scan läuft `walkSkeleton` durch das Skelett (Lücken an Kreuzungen
  werden geschlossen, Sackgassen auf derselben Linie zurückgegangen), damit jeder Buchstabe
  ein einziger Zug vom Anfangs- zum Endpunkt wird.
- **Schreiben** (Einstellung „Schriftart“): `renderer.js` wählt pro Buchstabe die Form (Wortanfang,
  Anschluss oben, normal; fehlende Form → normal → Druckschrift), setzt den nächsten Buchstaben an
  das Ende des vorigen und verbindet beide mit einem weichen Bézier-Bogen entlang der
  Schreibrichtung (`pageStrokeList`). So wird jedes Wort möglichst ein einziger Strich.
  Vorschau, PDF, Samsung Notes und Notability verwenden dieselbe Strichliste; die
  Punktdichte-Regeln gelten auch für die Bögen.

### Aufbereitung beim Schreiben (`js/glyph-prep.js`)

Wirkt auch auf bereits gezeichnete Buchstaben, ohne die gespeicherten Daten zu ändern:

- **Ein-/Ausgang prüfen:** Der Ausgang muss rechts, der Eingang links liegen; geschlossene
  Schleifen aus dem Scan werden am äußersten Punkt aufgetrennt (verhindert lange Querstriche).
- **Kompaktes Kerning:** Anschlussbögen höchstens 0,075 em über den Buchstabenkörper hinaus.
- **Top-Joins:** Nach o, v, w, b, ö läuft die Verbindung oben auf x-Höhe weiter, ein nach unten
  fallendes Ende wird entfernt.
- **i-/Umlautpunkte** werden ergänzt, wenn sie in der Zeichnung fehlen.
- **Ersatzzeichen:** Nicht gezeichnete Zeichen (z. B. Großbuchstaben) werden aus einer
  Schreibschrift-Systemschrift als echte Mittellinien-Striche erzeugt, damit sie in Samsung Notes
  und Notability als radierbare Stiftstriche ankommen.

Im Renderer kommen hinzu: zufällige Variante pro Vorkommen, leichtes organisches Zittern
(Neigung, Größe, Grundlinie), Glättung (Chaikin) und Drucksimulation – Abstriche dicker,
Aufstriche dünner (Einstellung „Strichstärke variieren“, `inkFlow`).

### Verbindungen (`js/ligature.js`)

Die gezeichneten Buchstaben bleiben unverändert, neu berechnet wird nur der Übergang von
Buchstabe N zu N+1:

- **Ausstieg:** unten auf der Grundlinie (a, c, d, e, h, i, k, l, m, n, t, u …, steigt als Girlande auf),
  oben auf x-Höhe (b, o, r, v, w, ö – fällt nie zur Grundlinie ab, höchstens leicht durchhängend),
  Unterlängen-Schleife (g, j, y, z – geht fließend in den nächsten Aufstrich über).
- **Einstieg:** oben (i, j, m, n, p, r, u, v, w, x, y), Oberlänge (b, f, h, k, l, t – langer diagonaler
  Aufstrich), Oval (a, c, d, g, o, q – Verbindung bis zur Rundung oben rechts, dort Umkehrpunkt,
  der eigene Anlauf des Buchstabens wird ersetzt).
- **Kurve:** kubische Bézierkurve, Kontrollpunkte exakt auf der Verlängerung der End- bzw.
  Startrichtung (G1-stetig, keine Knicke); nur ihre Länge wird je nach Typ angepasst.
- **Abstand:** Verbindungen oben und Oval-Einstiege ca. 25 % enger als Grundlinie → Oberlänge.
- **Stift absetzen** nach Großbuchstaben, s, x, z; der nächste Buchstabe steht trotzdem eng daneben.

Bei der Vorlage „Samsung Notes liniert“ steht die Schrift mittig zwischen den Linien statt auf der
unteren Linie (nur dort; andere Papiere unverändert).

## Mehrere Handschriften, Paare, Wörter, Verschreiber

- **Mehrere Handschriften** (`js/ui-profiles.js`, `store.js`): Profile mit eigenen Zeichen
  (`hs.profiles.v1`; Zeichen unter `hs.glyphs.v1` bzw. `hs.glyphs.<id>`). Auswahl in „Meine Schrift“
  und – bei mehreren – im Bereich „Aussehen“.
- **Paare** (`CLUSTERS` in `cursive.js`): sch, ch, ck, ei, ie, au, en, er, st, ss, ll, tt als
  zusammenhängende Einheit, für Schreibschrift (`cur:<paar>:n`, mit Hilfsbuchstaben) und
  Druckschrift (`pair:<paar>`, eigener Kasten). Beim Schreiben ersetzt das längste
  gezeichnete Paar die Einzelbuchstaben; Verbindungen richten sich nach erstem/letztem Buchstaben.
- **Wörter** (`word:<wort>`): ganze Wörter im breiten Kasten. Steht das Wort im Text (Satzzeichen
  am Rand werden abgetrennt), wird es 1:1 übernommen. Außerdem lernt `learnedGap()` daraus den
  Abstand zwischen verbundenen Buchstaben: Wort aus Einzelbuchstaben setzen, Tintenbreite mit dem
  echten Wort vergleichen, Median der Abweichung pro Verbindung.
- **Verschreiber** (Einstellung, aus/selten/manchmal/oft): Wortanfang schreiben, ein- oder zweimal
  durchstreichen, Wort neu schreiben. Die Streichung ist ein normaler Stiftstrich (auch in Samsung
  Notes / Notability radierbar).

## Updates der Android-App (`js/updates.js`)

Jede Version wird mit `scripts/publish-apk.sh` auf den Zweig `apk` gelegt (`Handschrift.apk` +
`update.json` mit `{ version, apk }`; der Zweig enthält immer nur die neueste Version). Die App
prüft beim Start (höchstens alle 6 Stunden) und über „Nach Updates suchen“
`raw.githubusercontent.com/DontDie27/Handschrift/apk/update.json`; ist die Version neuer,
erscheint oben „Version X verfügbar · Installieren“. Die APK wird geladen
(`AndroidBridge.installUpdate`, nur von diesem Zweig) und der
Android-Installer geöffnet. Beim ersten Mal fragt Android, ob die App Updates installieren darf.

## Natürliche Druckschrift (`js/spacing.js`)

- **Kerning nach Tinte:** Für jede Variante wird ein Tintenprofil berechnet (linker/rechter Rand
  in 16 Höhenbändern, nach Formvariation). Der nächste Buchstabe rückt heran, bis die Tinte in
  einem Band (inkl. Nachbarbändern) den Mindestabstand erreicht – höchstens 30 % Boxüberlappung.
  So rutschen Buchstaben unter Querstriche (t, f, T) und in Öffnungen (c, e, r).
- **Schreibbewegung:** Grundlinie wandert innerhalb eines Worts (gedämpfter Zufallsweg), Neigung
  und Größe schwanken je Wort leicht.
- **Variantenwahl (Rotation):** eine Variante kommt erst wieder, wenn alle anderen benutzt wurden;
  unter den übrigen wird die zur vorigen unähnlichere Hälfte bevorzugt. Jedes Vorkommen wird
  zusätzlich leicht verformt (zwei Rauschfrequenzen) und an den Strichenden etwas gekürzt –
  auch eine wiederverwendete Variante ist nie exakt gleich.
- **Zwei Abstandsregeln:** im Buchstabenkörper (x-Höhe) mindestens etwa eine Strichbreite
  (kein Verschmelzen bei „in“, „lt“), darüber/darunter enger (Unterschneiden). Jeder Abstand
  schwankt leicht.
- **Lernen aus eigenen Wörtern:** Größe angleichen, dann Breite vergleichen. Schreibst du im Wort
  enger, werden die Einzelbuchstaben etwas schmaler (nicht die Abstände kleiner).
- **Echte Kollisionsprüfung** (`collisionShift`): nach dem Platzieren werden die fertigen Striche
  beider Buchstaben (mit Versatz, Drehung, Verformung) in feinen Höhenbändern verglichen und der
  Abstand auf den Zielwert gebracht – zu eng wird auseinandergeschoben, Lücken im Wort werden
  geschlossen (höchstens 0,22 em).
- **Grundlinie:** zwei überlagerte, niederfrequente Wellen je Zeile + gedeckelter Zufallsweg im
  Wort (±0,035 em). Zufall je Buchstabe gedeckelt: ±4 % Größe, ±1,5° Drehung.
- **Einheitliche Stiftbreite:** Strichbreiten werden zu 85 % an die typische Breite angeglichen.
- **Ausreißer** (viel zu breit/hoch gegenüber den anderen Varianten) werden nicht benutzt und in
  „Meine Schrift“ mit ⚠ markiert.
- **Tintendichte:** jeder Buchstabe leicht unterschiedlich kräftig (auch in Samsung Notes und
  Notability, als Farbton je Strich).
- **Endungen** -en, -er, -ie, -el, -em etwas flacher und breiter.
- **Druckschrift verbinden** (aus / Silben / viel): Strichende und -anfang benachbarter
  Buchstaben werden mit einer G1-stetigen Bézierkurve verbunden, wenn sie nah beieinander im
  Buchstabenkörper liegen.

## Designs (`css/designs.css`)

Unter Einstellungen → **Design**: Flat Design, Glassmorphism (Grund-Design in `style.css`),
Neumorphism, Skeuomorphism, Minimalism, Brutalist, Hand-drawn – jeweils hell und dunkel.
Gewählt über `<html data-design="…">` (gespeichert in `hs.design`, schon vor dem ersten Zeichnen
gesetzt). `css/designs.css` wird aus `tools/build-designs.py` erzeugt (Farbvariablen je Design
für hell/dunkel + eigene Regeln); nach Änderungen `python3 tools/build-designs.py` ausführen.
Nur Glassmorphism nutzt einen Weichzeichner; alle anderen Designs kommen ohne Bilder und ohne
externe Schriften aus.

## Testbilder lokal rendern (`tools/render-png.mjs`)

Für die Verbesserungs-Schleife (Blindtest gegen echte Handschrift): rendert einen Text mit dem
Generator der App als PNG.

```bash
npm install --no-save playwright && npx playwright install chromium   # einmalig
node tools/render-png.mjs --data meine-handschrift.json --text tools/beispieltext.txt --out tools/out/bild.png
python3 tools/measure-stroke.py original.jpg tools/out/bild.png        # optional: Strichbreite vergleichen
```

`meine-handschrift.json` ist der Export aus der App (Einstellungen → Sicherung → Exportieren) und
bleibt lokal (steht in `.gitignore`). Standardwerte wie in Runde 3: Breite 1570 px, Stiftdicke 0.24,
„Strichstärke variieren“ 4, „Schräge Zeilen“ 4, Zeilenabstand 4,9 % der längsten Zeile;
alles per Option änderbar (`--help`).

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
| `js/naturalize.js` | Angleichung von Grundlinie und Größe aus den eigenen Maßen |
| `js/notability.js` | Notability-Notiz (.note) mit Bézier-Stiftstrichen |
| `js/cursive.js` | Schreibschrift: Formen, Hilfsbuchstaben, Ausschneiden, Skelett-Weg |
| `js/ui-profiles.js` | Mehrere Handschriften: Auswahl, neu, umbenennen, löschen |
| `js/updates.js` | Android: neue Version auf GitHub finden und installieren |
| `js/spacing.js` | Tintenprofil-Kerning, Variantenwahl, Silben für Druckschrift |
| `js/ligature.js` | Verbindungen: Aus-/Einstiegstypen, Kerning, Stift absetzen, Bézier-Übergang |
| `js/glyph-prep.js` | Aufbereitung beim Schreiben: Ein-/Ausgang, Punkte, Top-Joins, Ersatz-Striche |
| `js/glyph.js` | Geometrie: Hilfslinien, Normalisierung, Strich-Rendering |
| `js/renderer.js` | Layout (Text → Positionen) und Seitenrendering |
| `js/export.js` | PDF, PNG, Handschrift als JSON |
| `js/pdf-writer.js` | Eigener PDF-Schreiber: Seiten als Bilder + eingebettete Samsung-Notes-Notiz |
| `js/sdocx.js` | Samsung-Notes-Datei (.sdocx) mit echten Stiftstrichen |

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
  „Painter“ kann daraus Pfade für die PDF (`pdf-writer.js`) oder SVG erzeugen.
- **Konten / Cloud-Sync:** `store.js` ist die einzige Stelle mit Persistenz. Dort
  `load` und `persist` gegen eine API austauschen.

## Samsung Notes: radierbare Handschrift (`js/sdocx.js`)

„Für Samsung Notes (radierbar)“ erzeugt eine echte Samsung-Notes-Datei (`.sdocx`).
Mehrseitige Texte kommen untereinander auf **eine** hohe Seite (so speichert Samsung Notes selbst:
echte Notizen haben z. B. 1440 × 4072 = 2 × A4); sonst zeigt Samsung Notes nur die erste Seite.
Bei Samsung-Linien ist der Seitenversatz ein Vielfaches des Linienabstands. In der kompatiblen
PDF bleibt es bei einer Samsung-Seite je PDF-Seite.

**Zum Einfügen in eine vorhandene Notiz** („Samsung Notes: zum Einfügen in eigene Notiz“):
Samsung Notes macht eine eingefügte PDF nur zum festen Hintergrund (auch PDF-Stiftanmerkungen
werden nicht übernommen, getestet). Darum gibt es eine `.sdocx` ohne eigene Linien, mit der
Schrift am Seitenanfang: in Samsung Notes öffnen, mit dem Lasso alles markieren, kopieren und in
der eigenen Notiz einfügen – die Striche bleiben einzeln radierbar.

**Direkt kopieren (nur Android-App)** – „Für Samsung Notes kopieren“: Samsung Notes legt beim
Kopieren HTML in die Zwischenablage, `<img src="content://…/0.jpg"><!--/pfad/zur/clip.sdocx-->`,
und liest beim Einfügen die `.sdocx` aus dem Kommentar. Die App macht es genauso: Sie speichert
die `.sdocx` unter `Download/Handschrift/Zwischenablage/` (frühere Dateien werden gelöscht) und
legt Vorschaubild + Pfad in die Zwischenablage. In Samsung Notes dann einfach „Einfügen“ – echte,
radierbare Striche in der eigenen Notiz. Ein Pfad im privaten App-Speicher oder eine Content-URI
funktioniert nicht; nötig ist ein öffentlicher Pfad (auf einem Galaxy mit Android 17 getestet).
Jeder Strich eines Buchstabens wird als eigener Stiftstrich (Füller) gespeichert. In
Samsung Notes lässt er sich also mit dem Radierer einzeln entfernen, verschieben
oder umfärben, als hättest du selbst geschrieben. Die Schriftfarbe kommt aus den
Einstellungen. Noch nicht gezeichnete Zeichen fehlen in der Datei, weil es für sie
keine Striche gibt.

Das `.sdocx`-Format ist nicht offiziell dokumentiert. Die Umsetzung folgt der
öffentlichen Reverse-Engineering-Dokumentation von
[twangodev/sdocx](https://github.com/twangodev/sdocx) und
[bxff/samsung-notes-format](https://github.com/bxff/samsung-notes-format) (MIT,
daraus stammen die Vorlagen für `note.note` und `end_tag.bin`). Alle Prüfsummen
(Notiz-, Seiten-, Ebenen- und Objekt-Hashes) werden neu berechnet. Geprüft wird mit
dem unabhängigen Parser `@twango/sdocx` und einer Hash-Kontrolle nach Spezifikation.

### Eine PDF für alles

Der Knopf „PDF herunterladen“ baut die PDF so auf wie die „Mit Notes kompatible PDF“
von Samsung Notes selbst (analysiert an einer echten Export-Datei):

- Jede Seite ist ein JPEG-Bild, die PDF sieht also in jeder App gleich aus.
- Im Katalog steckt `/PieceInfo/SPenSDK_PAGE_LIST/Private` mit `/Bin0` (die komplette
  `.sdocx`-Notiz, zlib-komprimiert), `/Count(1)` und `/Length(<ungepackte Größe>)`.
  Samsung Notes packt die Notiz beim Öffnen aus, andere Programme ignorieren den Block.

### Samsung-Notes-Linien

Papier „Samsung Notes liniert“ setzt beim Export auf jeder Seite den Vorlagentyp 1
(Seitenfeld Bit 9). Samsung Notes zeichnet dann seine eigenen, nicht radierbaren
Linien. Gemessen an einer echten Notiz: erste Linie bei 5,95 mm, Abstand 9,45 mm
(bezogen auf A4-Breite). Das Preset „Samsung Notes liniert“ legt die Schrift genau
darauf (Zeilenabstand 9,45 mm, Rand oben 24,85 mm).

## Notability: radierbare Handschrift (`js/notability.js`)

„Für Notability (radierbar, .note)“ erzeugt eine Notability-Notiz. Der Aufbau wurde an
einer echten Notiz aus Notability 16.8.1 (iPad) analysiert, `notability-template.js`
enthält deren leeres Grundgerüst (ohne Inhalte). Die Handschrift steht im
`InkedSpatialHash` der `Session.plist` (Apple Keyed Archive, binäre Plist): jeder Strich
als kubische Bézier-Kurve (Anker, Kontrollpunkt, Kontrollpunkt, Anker …) mit Breite,
Breitenverlauf je Anker, Druck, Neigung, Farbe, Stil und UUID. Seiten liegen
untereinander (Breite 574, US Letter). Den binären Plist-Schreiber enthält das Modul selbst.

## Android-App (APK)

`android/` ist ein natives Android-Projekt (Java, minSdk 26 = Android 8, targetSdk 35).
Es zeigt die Web-App in einer WebView. Beim Bauen werden `index.html`, `css/`, `js/`
automatisch nach `assets/www` kopiert, die Web-Version bleibt also die
einzige Quelle. Jede Änderung an der Web-App landet beim nächsten Build in der APK.

- Die Seite wird über `https://appassets.androidplatform.net/assets/www/` geladen
  (`WebViewAssetLoader`). So funktionieren ES-Module und localStorage wie im Browser.
- **Speichern:** In der App gibt es keine Browser-Downloads. `js/export.js` erkennt
  `window.AndroidBridge` und übergibt die Datei an `AndroidBridge.saveFile()`. Die Datei
  landet in `Download/Handschrift/`, danach bietet ein Dialog „Öffnen“ und „Teilen“ an.
- **Importieren:** `<input type="file">` öffnet den System-Dateiauswähler.

### Bauen

```bash
cd android
echo "sdk.dir=/pfad/zum/Android/sdk" > local.properties   # oder ANDROID_HOME setzen
./gradlew assembleRelease     # → app/build/outputs/apk/release/app-release.apk
./gradlew assembleDebug       # Debug-Variante ohne eigenen Schlüssel
```

Zum Signieren liest der Release-Build `android/keystore.properties`:

```
storeFile=keystore/handschrift-release.jks
storePassword=…
keyAlias=handschrift
keyPassword=…
```

Keystore und Passwörter stehen bewusst nicht im Git. **Bewahre den Keystore gut auf:**
Updates lassen sich nur mit demselben Schlüssel über eine installierte Version
installieren. Für eine neue Version `versionCode` in `android/app/build.gradle` erhöhen.
