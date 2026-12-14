// Einstellungs-Schema: Neue Einstellungen hier eintragen. Die UI wird daraus
// automatisch erzeugt (siehe ui-settings.js), der Wert landet in state.settings.

export const PAGE_FORMATS = {
  a4: { w: 210, h: 297, label: 'A4' },
  a5: { w: 148, h: 210, label: 'A5' },
  letter: { w: 215.9, h: 279.4, label: 'US Letter' },
};

export const PAPERS = {
  blank: 'Blanko',
  lined: 'Liniert',
  'lined-margin': 'Liniert mit Rand',
  'samsung-lined': 'Samsung Notes liniert',
  grid: 'Kariert (5 mm)',
  dots: 'Gepunktet (5 mm)',
};

export const PAPER_COLORS = {
  '#ffffff': 'Weiß',
  '#fbf7ec': 'Creme',
  '#f3f6f9': 'Hellgrau',
};

export const INK_SWATCHES = [
  ['#111111', 'Schwarz'],
  ['#1b2f8a', 'Königsblau'],
  ['#0b4ea2', 'Blau'],
  ['#b3261e', 'Rot'],
  ['#2e6b30', 'Grün'],
  ['#5b2a86', 'Lila'],
];

/**
 * type: 'range' | 'select' | 'color'
 * Für range: min, max, step, unit, format(v) für die Anzeige.
 */
export const SETTINGS_SCHEMA = [
  { group: 'Schrift', key: 'script', label: 'Schriftart', type: 'select', options: { print: 'Druckschrift', cursive: 'Schreibschrift' } },
  { group: 'Schrift', key: 'inkColor', label: 'Schriftfarbe', type: 'color', swatches: INK_SWATCHES },
  { group: 'Schrift', key: 'penScale', label: 'Stiftdicke', type: 'range', min: 0.15, max: 1.5, step: 0.05, format: percent },
  { group: 'Schrift', key: 'letterSize', label: 'Schriftgröße', type: 'range', min: 6, max: 24, step: 0.5, unit: 'mm' },
  { group: 'Schrift', key: 'letterSpacing', label: 'Buchstabenabstand', type: 'range', min: -2, max: 3, step: 0.1, unit: 'mm' },
  { group: 'Schrift', key: 'wordSpacing', label: 'Wortabstand', type: 'range', min: 0.5, max: 8, step: 0.1, unit: 'mm' },
  { group: 'Schrift', key: 'messiness', label: 'Unregelmäßigkeit', type: 'range', min: 0, max: 5, step: 0.5, format: levelLabel },
  { group: 'Schrift', key: 'printJoin', label: 'Druckschrift verbinden', type: 'range', min: 0, max: 2, step: 1, format: (v) => ['aus', 'Silben', 'viel'][v] ?? 'aus' },
  { group: 'Schrift', key: 'variation', label: 'Varianten mischen', type: 'range', min: 0, max: 5, step: 1, format: levelLabel },

  { group: 'Natürlichkeit', key: 'normalize', label: 'Grundlinie & Größe angleichen', type: 'range', min: 0, max: 1, step: 0.05, format: percent },
  { group: 'Natürlichkeit', key: 'shapeJitter', label: 'Formen & Abstände variieren', type: 'range', min: 0, max: 5, step: 0.5, format: levelLabel },
  { group: 'Natürlichkeit', key: 'inkFlow', label: 'Strichstärke variieren', type: 'range', min: 0, max: 5, step: 0.5, format: levelLabel },
  { group: 'Natürlichkeit', key: 'mistakes', label: 'Verschreiber', type: 'range', min: 0, max: 3, step: 1, format: (v) => ['aus', 'selten', 'manchmal', 'oft'][v] ?? 'aus' },
  { group: 'Natürlichkeit', key: 'baselineWave', label: 'Zeilen leicht wellen', type: 'range', min: 0, max: 5, step: 0.5, format: levelLabel },

  { group: 'Zeilen', key: 'lineSpacing', label: 'Zeilenabstand', type: 'range', min: 5, max: 20, step: 0.05, unit: 'mm' },
  { group: 'Zeilen', key: 'lineDrift', label: 'Schräge Zeilen', type: 'range', min: 0, max: 5, step: 0.5, format: levelLabel },

  { group: 'Ränder', key: 'marginLeft', label: 'Rand links', type: 'range', min: 0, max: 50, step: 0.5, unit: 'mm' },
  { group: 'Ränder', key: 'marginRight', label: 'Rand rechts', type: 'range', min: 0, max: 50, step: 0.5, unit: 'mm' },
  { group: 'Ränder', key: 'marginTop', label: 'Rand oben', type: 'range', min: 5, max: 60, step: 0.05, unit: 'mm' },
  { group: 'Ränder', key: 'marginBottom', label: 'Rand unten', type: 'range', min: 0, max: 50, step: 0.5, unit: 'mm' },
  { group: 'Ränder', key: 'marginJitter', label: 'Rand-Unregelmäßigkeit', type: 'range', min: 0, max: 5, step: 0.1, unit: 'mm' },

  { group: 'Seite', key: 'paper', label: 'Papier', type: 'select', options: PAPERS },
  { group: 'Seite', key: 'paperColor', label: 'Papierfarbe', type: 'select', options: PAPER_COLORS },
  { group: 'Seite', key: 'pageFormat', label: 'Format', type: 'select',
    options: Object.fromEntries(Object.entries(PAGE_FORMATS).map(([k, v]) => [k, v.label])) },
];

/**
 * Presets: setzen die Schrift-Werte (nicht Farbe, Format). Das Samsung-Preset setzt
 * zusätzlich Papier und oberen Rand, damit die Schrift auf Samsungs Linien sitzt.
 * Neue Presets einfach hier ergänzen.
 */
export const PRESETS = [
  {
    id: 'personal',
    label: 'Personal',
    hint: 'Auf deine Handschrift abgestimmt: Buchstaben sitzen auf der Linie, gleich groß, enger und lebendiger.',
    values: { letterSize: 12, letterSpacing: 0.1, wordSpacing: 2.4, messiness: 1.5, variation: 5, lineSpacing: 9, lineDrift: 0.5, marginJitter: 1, normalize: 0.85, shapeJitter: 2, baselineWave: 1.5 },
  },
  {
    id: 'samsung',
    label: 'Samsung Notes liniert',
    hint: 'Wie Personal, aber exakt auf den Linien von Samsung Notes (9,45 mm). Die Linien werden beim Export als Samsung-Vorlage mitgeschickt.',
    values: { letterSize: 12, letterSpacing: 0.1, wordSpacing: 2.4, messiness: 1.5, variation: 5, lineSpacing: 9.45, lineDrift: 0, marginJitter: 1, normalize: 0.85, shapeJitter: 2, baselineWave: 1, marginTop: 24.85, paper: 'samsung-lined' },
  },
  {
    id: 'neat',
    label: 'Ordentlich',
    hint: 'Für Abgaben und Hausaufgaben: gleichmäßig, gerade Zeilen, gut lesbar.',
    values: { letterSize: 11.5, letterSpacing: 0.25, wordSpacing: 2.6, messiness: 0.5, variation: 5, lineSpacing: 9, lineDrift: 0, marginJitter: 0.5, normalize: 1, shapeJitter: 1, baselineWave: 0.5 },
  },
  {
    id: 'notes',
    label: 'Schnelle Notizen',
    hint: 'Kleiner, enger und lockerer, wie eilig mitgeschrieben.',
    values: { letterSize: 10.5, letterSpacing: 0, wordSpacing: 2.1, messiness: 2.5, variation: 5, lineSpacing: 8, lineDrift: 1.5, marginJitter: 2, normalize: 0.6, shapeJitter: 3, baselineWave: 2.5 },
  },
  {
    id: 'letter',
    label: 'Brief',
    hint: 'Größer und luftiger, mit ruhigem Zeilenbild.',
    values: { letterSize: 13, letterSpacing: 0.3, wordSpacing: 3, messiness: 1, variation: 5, lineSpacing: 10.5, lineDrift: 0.5, marginJitter: 1, normalize: 0.9, shapeJitter: 1.5, baselineWave: 1 },
  },
  {
    id: 'raw',
    label: 'Unverändert',
    hint: 'Buchstaben genau so, wie du sie gezeichnet hast, ohne Angleichung.',
    values: { letterSize: 12, letterSpacing: 0.5, wordSpacing: 2.8, messiness: 2, variation: 4, lineSpacing: 9, lineDrift: 0, marginJitter: 1, normalize: 0, shapeJitter: 0, baselineWave: 0 },
  },
];

export function matchingPreset(settings) {
  return PRESETS.find((p) => Object.entries(p.values).every(([k, v]) => settings[k] === v))?.id ?? null;
}

export const DEFAULT_SETTINGS = {
  script: 'print',
  inkFlow: 3,
  mistakes: 0,
  printJoin: 1,
  penScale: 1,
  inkColor: '#1b2f8a',
  ...PRESETS[0].values,
  marginLeft: 20,
  marginRight: 15,
  marginTop: 25,
  marginBottom: 15,
  paper: 'lined',
  paperColor: '#ffffff',
  pageFormat: 'a4',
  seed: 1,
};

function percent(v) {
  return v <= 0 ? 'aus' : `${Math.round(v * 100)} %`;
}

function levelLabel(v) {
  if (v <= 0) return 'aus';
  if (v <= 1.5) return 'leicht';
  if (v <= 3) return 'mittel';
  return 'stark';
}
