// Sprachen der Bedienoberfläche.
//
// Der deutsche Text ist zugleich der Schlüssel: t('Speichern') liefert auf Englisch „Save“.
// Platzhalter: t('{n} Zeichen', { n: 5 }). Fehlt eine Übersetzung, erscheint der deutsche Text.
// Statische Texte in index.html übersetzt translateDom() beim Start (Textknoten + Attribute).
// Neue Sprache: in LANGUAGES eintragen und ein Wörterbuch wie EN anlegen.

const EN = {
  // ---- Navigation / Kopf
  'Handschrift-Generator': 'Handwriting Generator',
  'Schreiben': 'Write',
  'Meine Schrift': 'My letters',
  'Scannen': 'Scan',
  'Einstellungen': 'Settings',
  'Hauptmenü': 'Main menu',
  'Installieren': 'Install',
  'Hinweis schließen': 'Close notice',

  // ---- Schreiben
  'Text schreiben': 'Write text',
  'Text eingeben oder einfügen, zum Beispiel aus ChatGPT. Die Vorschau aktualisiert sich sofort.': 'Type or paste text, for example from ChatGPT. The preview updates instantly.',
  'Gib hier deinen Text ein …': 'Type your text here …',
  'Beispieltext': 'Sample text',
  'Leeren': 'Clear',
  'Noch nicht gezeichnet (wird mit Ersatzschrift gezeigt, antippen zum Zeichnen):': 'Not drawn yet (shown in a fallback font, tap to draw):',
  'Aussehen der Schrift': 'Handwriting style',
  'Feinschliff für Abstände, Größe und Papier.': 'Fine-tune spacing, size and paper.',
  'Standard': 'Default',
  'Preset wählen, passend zur Textart:': 'Choose a preset for the kind of text:',
  'Name für eigenes Preset': 'Name for your own preset',
  'Als Preset speichern': 'Save as preset',
  'Vorschau': 'Preview',
  'Vorherige Seite': 'Previous page',
  'Nächste Seite': 'Next page',
  'Zufälligkeit neu würfeln': 'Reroll randomness',
  '🎲 Neu mischen': '🎲 Shuffle',
  'Schriftfarbe': 'Ink colour',
  'PDF herunterladen': 'Download PDF',
  'Die PDF sieht in jeder App normal aus. In Samsung Notes wird deine Handschrift zu echten Stiftstrichen, die du einzeln wegradieren kannst.': 'The PDF looks normal in every app. In Samsung Notes your handwriting becomes real pen strokes that you can erase one by one.',
  'Als Bilder (PNG)': 'As images (PNG)',
  'PNG … {p} %': 'PNG … {p} %',
  'Nur Samsung-Notes-Datei': 'Samsung Notes file only',
  'Stiftdicke': 'Pen thickness',
  'Design': 'Design',
  'Weicht stark ab und wird beim Schreiben nicht benutzt': 'Differs strongly and is not used when writing',
  'Druckschrift verbinden': 'Join print letters',
  'Silben': 'syllables',
  'viel': 'a lot',
  'Position': 'Position',
  'Links': 'Left',
  'Mitte': 'Centre',
  'Rechts': 'Right',
  'Sonderzeichen': 'Symbols',
  'Stift & Kasten': 'Pen & box',
  'Paare': 'Pairs',
  'Wörter': 'Words',
  'Wort': 'Word',
  'Zeichnen': 'Draw',
  'Neue Handschrift': 'New handwriting',
  'Umbenennen': 'Rename',
  'Handschrift löschen': 'Delete handwriting',
  'Handschrift {n}': 'Handwriting {n}',
  'Name der neuen Handschrift': 'Name of the new handwriting',
  'Neuer Name': 'New name',
  '„{name}“ angelegt': '“{name}” created',
  'Handschrift „{name}“ mit allen Zeichen löschen?': 'Delete handwriting “{name}” with all characters?',
  'Verschreiber': 'Slips of the pen',
  'selten': 'rarely',
  'manchmal': 'sometimes',
  'oft': 'often',
  'Version {v} verfügbar': 'Version {v} available',
  'Du hast die neueste Version.': 'You have the latest version.',
  'Update-Prüfung fehlgeschlagen': 'Update check failed',
  'Bitte einmal die neueste APK installieren.': 'Please install the latest APK once.',
  'Fehlt': 'Missing',
  'Aussehen': 'Appearance',
  'Preset-Name': 'Preset name',
  'In Samsung Notes einfügen': 'Paste into Samsung Notes',
  'Samsung ohne Linien': 'Samsung without lines',
  'Kastengröße': 'Box size',
  'Schnell-Modus': 'Quick mode',
  'Vorlage anzeigen': 'Show template',
  'Datei wählen': 'Choose file',
  'Abgetippter Text': 'Typed text',
  'Erkennen': 'Recognise',
  'Vorlage': 'Template',
  'Hochladen': 'Upload',
  'Vorhandene ersetzen': 'Replace existing',
  'Übernehmen': 'Apply',
  'Sicherung': 'Backup',
  'Exportieren': 'Export',
  'Über': 'About',
  'Zeichen': 'Characters',
  'Lizenzen': 'Licences',
  'Handschrift': 'Handwriting',
  'Schließen': 'Close',
  'Varianten ({n})': 'Variants ({n})',
  'Variante {n}': 'Variant {n}',
  '{d} Zeichen erkannt': '{d} characters recognised',
  'Keine Buchstaben erkannt': 'No letters recognised',
  'Übernommen.': 'Applied.',
  '{n} Zeichen erkannt{extra}.': '{n} characters recognised{extra}.',
  'Neu mischen': 'Shuffle',
  'Für Samsung Notes kopieren (einfügen in eigene Notiz)': 'Copy for Samsung Notes (paste into your own note)',
  'Diese Android-App ist zu alt. Bitte die neueste APK installieren (Version unten unter „Über die App“).': 'This Android app is too old. Please install the latest APK (version shown under “About the app”).',
  'Funktioniert nur in der Android-App (APK), nicht auf der Webseite.': 'Only works in the Android app (APK), not on the website.',
  'Samsung Notes: zum Einfügen in eigene Notiz': 'Samsung Notes: to paste into your own note',
  'In Samsung Notes öffnen, mit dem Lasso alles markieren, „Kopieren“ und in deiner Notiz „Einfügen“. Die Striche bleiben radierbar.': 'Open in Samsung Notes, select everything with the lasso, tap “Copy” and “Paste” it into your note. The strokes stay erasable.',
  'Für Notability (radierbar, .note)': 'For Notability (erasable, .note)',
  'Seite {page} von {pages}': 'Page {page} of {pages}',
  '{n} Zeichen': '{n} characters',
  '„{ch}“ jetzt zeichnen': 'Draw “{ch}” now',
  'Diese Zeichen sind noch nicht gezeichnet: {chars}\n\nSie erscheinen in einer Ersatz-Handschrift. Trotzdem exportieren?': 'These characters have not been drawn yet: {chars}\n\nThey appear in a fallback handwriting. Export anyway?',
  'Strichstärke variieren': 'Vary stroke weight',
  'Diese Zeichen sind noch nicht gezeichnet und fehlen in der Samsung-Notes-Datei: {chars}\n\nTrotzdem exportieren?': 'These characters have not been drawn yet and will be missing in the Samsung Notes file: {chars}\n\nExport anyway?',
  'Diese Zeichen sind noch nicht gezeichnet und fehlen in der Notability-Notiz: {chars}\n\nTrotzdem exportieren?': 'These characters have not been drawn yet and will be missing in the Notability note: {chars}\n\nExport anyway?',
  'PDF … {p} %': 'PDF … {p} %',
  'PDF erstellt (mit Samsung-Notes-Daten)': 'PDF created (with Samsung Notes data)',
  'PDF erstellt': 'PDF created',
  'Samsung-Notes-Datei erstellt ({n} Striche)': 'Samsung Notes file created ({n} strokes)',
  'Notability-Notiz erstellt ({n} Striche)': 'Notability note created ({n} strokes)',
  'Keine gezeichneten Buchstaben im Text': 'No drawn letters in the text',
  'Eigene Farbe': 'Custom colour',
  'Speicher voll: Bitte Handschrift exportieren.': 'Storage full: please export your handwriting.',
  'BEISPIELTEXT': 'Greetings from Hamburg!\n\nThis is a sample text. Draw a few letters first, then it appears in your own handwriting. Characters that are still missing are shown in a fallback font.',

  // ---- Einstellungen der Schrift (Schema)
  'Schrift': 'Letters',
  'Natürlichkeit': 'Natural look',
  'Zeilen': 'Lines',
  'Ränder': 'Margins',
  'Seite': 'Page',
  'Schriftgröße': 'Letter size',
  'Buchstabenabstand': 'Letter spacing',
  'Wortabstand': 'Word spacing',
  'Unregelmäßigkeit': 'Irregularity',
  'Varianten mischen': 'Mix variants',
  'Grundlinie & Größe angleichen': 'Align baseline & size',
  'Formen & Abstände variieren': 'Vary shapes & spacing',
  'Zeilen leicht wellen': 'Slightly wavy lines',
  'Zeilenabstand': 'Line spacing',
  'Schräge Zeilen': 'Slanted lines',
  'Rand links': 'Left margin',
  'Rand rechts': 'Right margin',
  'Rand oben': 'Top margin',
  'Rand unten': 'Bottom margin',
  'Rand-Unregelmäßigkeit': 'Margin irregularity',
  'Papier': 'Paper',
  'Papierfarbe': 'Paper colour',
  'Format': 'Format',
  'Blanko': 'Blank',
  'Liniert': 'Lined',
  'Liniert mit Rand': 'Lined with margin',
  'Samsung Notes liniert': 'Samsung Notes lined',
  'Kariert (5 mm)': 'Squared (5 mm)',
  'Gepunktet (5 mm)': 'Dotted (5 mm)',
  'Weiß': 'White',
  'Creme': 'Cream',
  'Hellgrau': 'Light grey',
  'Schwarz': 'Black',
  'Königsblau': 'Royal blue',
  'Blau': 'Blue',
  'Rot': 'Red',
  'Grün': 'Green',
  'Lila': 'Purple',
  'aus': 'off',
  'leicht': 'light',
  'mittel': 'medium',
  'stark': 'strong',

  // ---- Presets
  'Personal': 'Personal',
  'Ordentlich': 'Neat',
  'Schnelle Notizen': 'Quick notes',
  'Brief': 'Letter',
  'Unverändert': 'Unchanged',
  'Auf deine Handschrift abgestimmt: Buchstaben sitzen auf der Linie, gleich groß, enger und lebendiger.': 'Tuned to your handwriting: letters sit on the line, even in size, tighter and livelier.',
  'Wie Personal, aber exakt auf den Linien von Samsung Notes (9,45 mm). Die Linien werden beim Export als Samsung-Vorlage mitgeschickt.': 'Like Personal, but exactly on the Samsung Notes lines (9.45 mm). The lines are exported as a Samsung template.',
  'Für Abgaben und Hausaufgaben: gleichmäßig, gerade Zeilen, gut lesbar.': 'For homework and hand-ins: even, straight lines, easy to read.',
  'Kleiner, enger und lockerer, wie eilig mitgeschrieben.': 'Smaller, tighter and looser, like hastily jotted down.',
  'Größer und luftiger, mit ruhigem Zeilenbild.': 'Larger and airier, with calm lines.',
  'Buchstaben genau so, wie du sie gezeichnet hast, ohne Angleichung.': 'Letters exactly as you drew them, without alignment.',
  'Eigenes Preset': 'Own preset',
  '„{name}“ löschen': 'Delete “{name}”',
  'Preset „{name}“ löschen?': 'Delete preset “{name}”?',
  'Preset {name} löschen': 'Delete preset {name}',
  'Eigene Einstellungen (kein Preset aktiv). Mit Namen speichern, um sie wiederzuverwenden.': 'Custom settings (no preset active). Save them with a name to reuse them.',
  'Eigenes Preset „{name}“ (nur auf diesem Gerät gespeichert).': 'Own preset “{name}” (saved on this device only).',
  'Diesen Namen hat schon ein fertiges Preset': 'A built-in preset already has this name',
  '„{name}“ gibt es schon. Mit den aktuellen Einstellungen überschreiben?': '“{name}” already exists. Overwrite it with the current settings?',
  '„{name}“ aktualisiert': '“{name}” updated',
  'Preset „{name}“ gespeichert': 'Preset “{name}” saved',
  'Alle Einstellungen auf Standard zurücksetzen?': 'Reset all settings to default?',

  // ---- Meine Schrift
  'Zeichne jedes Zeichen einmal oder mehrmals. Mehrere Varianten wirken natürlicher.': 'Draw each character once or several times. Several variants look more natural.',
  '📷 Scannen': '📷 Scan',
  'Kleinbuchstaben': 'Lowercase',
  'Großbuchstaben': 'Uppercase',
  'Ziffern': 'Digits',
  'Satzzeichen': 'Punctuation',
  'Vorheriges Zeichen': 'Previous character',
  'Nächstes Zeichen': 'Next character',
  'Zeichen:': 'Character:',
  'Zeichenfläche': 'Drawing area',
  'Der Fuß des Zeichens sitzt auf der durchgezogenen blauen Grundlinie. Kleinbuchstaben reichen bis zur mittleren gestrichelten Linie.': 'The foot of the character sits on the solid blue baseline. Lowercase letters reach up to the middle dashed line.',
  'Rückgängig (Strg+Z)': 'Undo (Ctrl+Z)',
  '↶ Zurück': '↶ Undo',
  'Radierer: wischt einzelne Striche weg': 'Eraser: wipes away single strokes',
  'Radierer': 'Eraser',
  'Löschen (Entf)': 'Clear (Del)',
  'Löschen': 'Clear',
  'Speichern (Enter)': 'Save (Enter)',
  'Speichern': 'Save',
  'Änderung speichern': 'Save changes',
  'Abbrechen': 'Cancel',
  'Stiftbreite': 'Pen width',
  'Größe des Zeichenkastens': 'Drawing box size',
  'Stell den Kasten so ein, dass du darin so groß schreibst wie auf Papier. Die Schriftgröße im Text änderst du unter „Schreiben“.': 'Set the box so that you write in it as large as on paper. The letter size in the text is changed under “Write”.',
  'Schnell-Modus: nach dem Speichern zum nächsten fehlenden Zeichen': 'Quick mode: jump to the next missing character after saving',
  'Vorlage-Buchstabe anzeigen': 'Show guide letter',
  'Tastatur: Enter speichern · Strg+Z zurück · Entf löschen · ← → Zeichen wechseln': 'Keyboard: Enter save · Ctrl+Z undo · Del clear · ← → switch character',
  '{n} von {total} Zeichen gezeichnet': '{n} of {total} characters drawn',
  '{ch}: {n} Variante(n)': '{ch}: {n} variant(s)',
  '{ch}: noch nicht gezeichnet': '{ch}: not drawn yet',
  'Gespeicherte Varianten von „{ch}“ ({n})': 'Saved variants of “{ch}” ({n})',
  'Noch keine Variante von „{ch}“, mehrere Varianten wirken natürlicher.': 'No variant of “{ch}” yet. Several variants look more natural.',
  'Bearbeiten': 'Edit',
  'Variante löschen': 'Delete variant',
  'Variante {n} löschen': 'Delete variant {n}',
  'Variante {n} wird bearbeitet': 'Editing variant {n}',
  '„{ch}“ gespeichert': '“{ch}” saved',
  'Alle Zeichen sind gezeichnet 🎉': 'All characters are drawn 🎉',

  // ---- Scannen
  'Schrift scannen': 'Scan handwriting',
  'Statt jeden Buchstaben einzeln zu zeichnen: Die App lernt deine Buchstaben aus einem Foto oder einer PDF.': 'Instead of drawing every letter: the app learns your letters from a photo or PDF.',
  'Aus einem geschriebenen Text': 'From a written text',
  'Foto oder PDF von etwas, das du geschrieben hast (Heft, Notiz, Samsung Notes …). Am besten in Druckschrift mit einzeln stehenden Buchstaben.': 'Photo or PDF of something you wrote (notebook, note, Samsung Notes …). Works best with print-style letters that stand apart.',
  'Foto, Bild oder PDF wählen': 'Choose photo, image or PDF',
  'Genau abtippen, was dort steht:': 'Type exactly what it says:',
  'z. B. Aufgabe 1: Man hält sich streng an die Regeln …': 'e.g. Task 1: You strictly follow the rules …',
  'Buchstaben erkennen': 'Recognise letters',
  'Mit Vorlage': 'With template',
  'Ein Blatt mit einem Kästchen pro Zeichen. Damit bekommst du garantiert alle Zeichen.': 'A sheet with one box per character. Guarantees you get every character.',
  'Vorlage herunterladen (PDF)': 'Download template (PDF)',
  'Ausfüllen: ausdrucken und mit dunklem Stift schreiben, oder die PDF in Samsung Notes, Notability oder GoodNotes öffnen und darauf schreiben.': 'Fill it in: print it and write with a dark pen, or open the PDF in Samsung Notes, Notability or GoodNotes and write on it.',
  'Ausgefüllte Vorlage hochladen': 'Upload filled-in template',
  'Foto, Bild oder PDF': 'Photo, image or PDF',
  'Bisher gezeichnete Varianten dieser Zeichen ersetzen (sonst als zusätzliche Variante hinzufügen)': 'Replace existing variants of these characters (otherwise add as extra variants)',
  'Ausgewählte übernehmen': 'Use selected',
  'Verwerfen': 'Discard',
  'Bitte zuerst ein Foto, Bild oder PDF wählen': 'Please choose a photo, image or PDF first',
  'Bitte abtippen, was im Bild steht': 'Please type what the image says',
  'Wird erkannt …': 'Recognising …',
  'Wird erkannt … {p} %': 'Recognising … {p} %',
  'Keine Buchstaben sicher zuordnen können ({lines} Zeilen gefunden). Stimmt der abgetippte Text genau mit dem Bild überein?': 'Could not reliably match any letters ({lines} lines found). Does the typed text exactly match the image?',
  '{matched} von {chars} Buchstaben zugeordnet ({wm} von {w} Wörtern), {d} verschiedene Zeichen. ': '{matched} of {chars} letters matched ({wm} of {w} words), {d} different characters. ',
  'Unsichere Wörter (z. B. zusammenhängende Buchstaben) wurden ausgelassen. ': 'Uncertain words (e.g. joined-up letters) were skipped. ',
  'Bitte prüfen und übernehmen.': 'Please check and apply.',
  'Fehler: {msg}': 'Error: {msg}',
  '{problems}. Bitte darauf achten, dass alle vier schwarzen Ecken vollständig und gut sichtbar sind.': '{problems}. Make sure all four black corners are complete and clearly visible.',
  'Keine Zeichen gefunden. Wurde mit einem dunklen Stift geschrieben?': 'No characters found. Was it written with a dark pen?',
  '{n} Zeichen erkannt{extra}. Bitte prüfen und übernehmen.': '{n} characters recognised{extra}. Please check and apply.',
  'Datei konnte nicht gelesen werden: {msg}': 'Could not read the file: {msg}',
  'Keine Zeichen ausgewählt': 'No characters selected',
  '{n} Zeichen übernommen': '{n} characters applied',
  'Übernommen. Für mehr Abwechslung einfach eine zweite ausgefüllte Vorlage scannen.': 'Applied. For more variety, simply scan a second filled-in template.',
  'Seite {n}: Ecken-Markierungen nicht gefunden': 'Page {n}: corner markers not found',
  'Ecken-Markierungen nicht gefunden': 'Corner markers not found',
  'Bitte den geschriebenen Text abtippen': 'Please type the written text',
  'Keine Schrift gefunden': 'No handwriting found',

  // ---- Einstellungen (App)
  'Einstellungen der App. Das Aussehen der Schrift stellst du unter „Schreiben“ ein.': 'App settings. The handwriting style is set under “Write”.',
  'Sprache': 'Language',
  'Sprache der Bedienoberfläche': 'Language of the interface',
  'Darstellung': 'Appearance',
  'Hell, dunkel oder wie das Gerät': 'Light, dark or like the device',
  'Wie das Gerät': 'Like the device',
  'Hell': 'Light',
  'Dunkel': 'Dark',
  'Handschrift sichern': 'Back up handwriting',
  'Deine Buchstaben, Einstellungen und eigenen Presets werden nur auf diesem Gerät gespeichert. Exportiere sie, um sie auf einem anderen Gerät zu nutzen.': 'Your letters, settings and own presets are only stored on this device. Export them to use them on another device.',
  'Exportieren (.json)': 'Export (.json)',
  'Importieren': 'Import',
  'Alle Buchstaben löschen': 'Delete all letters',
  'Über die App': 'About the app',
  'Version': 'Version',
  'Ausführung': 'Running as',
  'Gezeichnete Zeichen': 'Drawn characters',
  'Nach Updates suchen': 'Check for updates',
  'Projekt auf GitHub': 'Project on GitHub',
  'Verwendet pdf.js (Apache 2.0) zum Einlesen von PDFs. Samsung-Notes- und Notability-Formate nach öffentlicher Dokumentation und eigenen Analysen.': 'Uses pdf.js (Apache 2.0) to read PDFs. Samsung Notes and Notability formats based on public documentation and our own analysis.',
  'Android-App': 'Android app',
  'Installierte Web-App': 'Installed web app',
  'Im Browser': 'In the browser',
  '{n} von {total}': '{n} of {total}',
  'Handschrift geladen': 'Handwriting loaded',
  'Import fehlgeschlagen: {msg}': 'Import failed: {msg}',
  'Wirklich alle gezeichneten Buchstaben löschen? Das kann nicht rückgängig gemacht werden.': 'Really delete all drawn letters? This cannot be undone.',
  'Alle Buchstaben gelöscht': 'All letters deleted',
  'Ungültige Datei': 'Invalid file',
  'Die App ist auf dem neuesten Stand.': 'The app is up to date.',
  'Neue Version wird geladen …': 'Loading new version …',
  'Updates werden in der Android-App über eine neue APK installiert.': 'Updates for the Android app are installed with a new APK.',
  'Ohne Internetverbindung kann nicht nach Updates gesucht werden.': 'Cannot check for updates without an internet connection.',

  // ---- Schreibschrift
  'Schriftart': 'Script',
  'Druckschrift': 'Print',
  'Schreibschrift': 'Cursive',
  'Form': 'Form',
  'Normal': 'Normal',
  'Anschluss oben': 'Top join',
  'Wortanfang': 'Word start',
  '{n} von {total} Schreibschrift-Formen gezeichnet': '{n} of {total} cursive forms drawn',
  'Nichts zwischen den Hilfsbuchstaben gezeichnet': 'Nothing drawn between the guide letters',
  'Schreibe den Buchstaben zwischen die blassen Hilfsbuchstaben: Beginne am linken blauen Punkt und ende am rechten, wie in einem echten Wort. Was in die Hilfsbuchstaben hineinragt, schneidet die App ab.': 'Write the letter between the faint guide letters: start at the left blue dot and end at the right one, as in a real word. Anything reaching into the guide letters is cut off.',
  'Schreibschrift-Vorlage (PDF, 2 Seiten)': 'Cursive template (PDF, 2 pages)',
  'Schreibschrift-Vorlage': 'Cursive template',
  'Jeden Buchstaben zwischen die blassen Hilfsbuchstaben schreiben: am linken Punkt beginnen, am rechten enden.': 'Write each letter between the faint guide letters: start at the left dot, end at the right one.',
  'Die schwarzen Ecken und Quadrate nicht abdecken. Leere Felder werden übersprungen.': 'Do not cover the black corners and squares. Empty boxes are skipped.',

  // ---- Installation (PWA)
  'Als App installieren: startet wie eine echte App und funktioniert offline.': 'Install as an app: starts like a real app and works offline.',
  'Als App nutzen: in Safari auf Teilen ⎋ tippen, dann „Zum Home-Bildschirm“.': 'Use as an app: in Safari tap Share ⎋, then “Add to Home Screen”.',
  'App installiert': 'App installed',

  // ---- Vorlage (PDF)
  'Handschrift-Vorlage': 'Handwriting template',
  'Jedes Zeichen mit dunklem Stift in sein Feld schreiben. Fuß auf die durchgezogene Linie.': 'Write each character into its box with a dark pen. Foot on the solid line.',
  'Dann fotografieren oder als Bild/PDF speichern und in der App unter „Scannen“ hochladen.': 'Then take a photo or save it as an image/PDF and upload it in the app under “Scan”.',
  'Die schwarzen Ecken nicht abdecken. Leere Felder werden übersprungen.': 'Do not cover the black corners. Empty boxes are skipped.',
};

export const LANGUAGES = { de: 'Deutsch', en: 'English' };
const DICTS = { en: EN };
const KEY = 'hs.lang';

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && LANGUAGES[saved]) return saved;
  } catch {}
  return (navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en';
}

export const lang = detect();

/** Übersetzen. Ohne Wörterbucheintrag bleibt der deutsche Text. */
export function t(text, vars) {
  let out = DICTS[lang]?.[text] ?? text;
  if (vars) out = out.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
  return out;
}

/** Zahlen im Format der gewählten Sprache. */
export const numberLocale = lang === 'de' ? 'de-DE' : 'en-GB';

/** Sprache wechseln: speichern und neu laden, damit alle Texte einheitlich sind. */
export function setLanguage(code) {
  try { localStorage.setItem(KEY, code); } catch {}
  location.reload();
}

/** Statische Texte im HTML übersetzen (Textknoten und title/placeholder/aria-label). */
export function translateDom(root = document.body) {
  document.documentElement.lang = lang;
  if (lang === 'de') return;
  document.title = t(document.title);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const raw = n.nodeValue;
    const key = raw.trim().replace(/\s+/g, ' ');
    if (!key) continue;
    const tr = t(key);
    if (tr !== key) n.nodeValue = raw.replace(raw.trim(), tr);
  }
  for (const el of root.querySelectorAll('[title],[placeholder],[aria-label]')) {
    for (const attr of ['title', 'placeholder', 'aria-label']) {
      const v = el.getAttribute(attr);
      if (v) el.setAttribute(attr, t(v));
    }
  }
}
