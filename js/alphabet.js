// Zeichensätze, die man zeichnen kann. Neue Gruppen (z. B. Mathe-Symbole,
// andere Sprachen) einfach hier ergänzen.
export const CHAR_GROUPS = [
  { id: 'lower', label: 'Kleinbuchstaben', chars: 'abcdefghijklmnopqrstuvwxyzäöüß' },
  { id: 'upper', label: 'Großbuchstaben', chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ' },
  { id: 'digits', label: 'Ziffern', chars: '0123456789' },
  { id: 'punct', label: 'Satzzeichen', chars: '.,;:!?-–()"\'„“/+=%&€@*#' },
  { id: 'symbols', label: 'Sonderzeichen', chars: '…‚‘’«»<>[]{}§$°²³~_|\\^·×÷±≈→←½' },
].map((g) => ({ ...g, chars: Array.from(g.chars) }));

export const ALL_CHARS = CHAR_GROUPS.flatMap((g) => g.chars);

export function groupOf(ch) {
  return CHAR_GROUPS.find((g) => g.chars.includes(ch));
}
