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
  { group: 'Schrift', key: 'inkColor', label: 'Schriftfarbe', type: 'color', swatches: INK_SWATCHES },
  { group: 'Schrift', key: 'letterSize', label: 'Schriftgröße', type: 'range', min: 6, max: 24, step: 0.5, unit: 'mm' },
  { group: 'Schrift', key: 'letterSpacing', label: 'Buchstabenabstand', type: 'range', min: -2, max: 3, step: 0.1, unit: 'mm' },
  { group: 'Schrift', key: 'wordSpacing', label: 'Wortabstand', type: 'range', min: 0.5, max: 8, step: 0.1, unit: 'mm' },
  { group: 'Schrift', key: 'messiness', label: 'Unregelmäßigkeit', type: 'range', min: 0, max: 5, step: 0.5, format: levelLabel },
  { group: 'Schrift', key: 'variation', label: 'Varianten mischen', type: 'range', min: 0, max: 5, step: 1, format: levelLabel },

  { group: 'Zeilen', key: 'lineSpacing', label: 'Zeilenabstand', type: 'range', min: 5, max: 20, step: 0.25, unit: 'mm' },
  { group: 'Zeilen', key: 'lineDrift', label: 'Schräge Zeilen', type: 'range', min: 0, max: 5, step: 0.5, format: levelLabel },

  { group: 'Ränder', key: 'marginLeft', label: 'Rand links', type: 'range', min: 0, max: 50, step: 0.5, unit: 'mm' },
  { group: 'Ränder', key: 'marginRight', label: 'Rand rechts', type: 'range', min: 0, max: 50, step: 0.5, unit: 'mm' },
  { group: 'Ränder', key: 'marginTop', label: 'Rand oben', type: 'range', min: 5, max: 60, step: 0.5, unit: 'mm' },
  { group: 'Ränder', key: 'marginBottom', label: 'Rand unten', type: 'range', min: 0, max: 50, step: 0.5, unit: 'mm' },
  { group: 'Ränder', key: 'marginJitter', label: 'Rand-Unregelmäßigkeit', type: 'range', min: 0, max: 5, step: 0.1, unit: 'mm' },

  { group: 'Seite', key: 'paper', label: 'Papier', type: 'select', options: PAPERS },
  { group: 'Seite', key: 'paperColor', label: 'Papierfarbe', type: 'select', options: PAPER_COLORS },
  { group: 'Seite', key: 'pageFormat', label: 'Format', type: 'select',
    options: Object.fromEntries(Object.entries(PAGE_FORMATS).map(([k, v]) => [k, v.label])) },
];

export const DEFAULT_SETTINGS = {
  inkColor: '#1b2f8a',
  letterSize: 12,
  letterSpacing: 0.5,
  wordSpacing: 2.8,
  messiness: 2,
  variation: 4,
  lineSpacing: 9,
  lineDrift: 0,
  marginLeft: 20,
  marginRight: 15,
  marginTop: 25,
  marginBottom: 15,
  marginJitter: 1,
  paper: 'lined',
  paperColor: '#ffffff',
  pageFormat: 'a4',
  seed: 1,
};

function levelLabel(v) {
  if (v <= 0) return 'aus';
  if (v <= 1.5) return 'leicht';
  if (v <= 3) return 'mittel';
  return 'stark';
}
