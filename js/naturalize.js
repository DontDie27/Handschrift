// Angleichung der gezeichneten Buchstaben, damit das Schriftbild natürlicher wirkt.
//
// Problem: Jeder Buchstabe wird einzeln in einem Kasten gezeichnet. Dabei landet er
// mal etwas höher, mal tiefer und mal größer oder kleiner als die anderen. Im Text
// fällt das sofort auf: Buchstaben „hüpfen“ über die Zeile, ein „o“ wirkt wie ein „O“.
//
// Lösung: Aus ALLEN gezeichneten Buchstaben werden die typischen Maße der eigenen
// Handschrift ermittelt (Median der x-Höhe, Oberlängen, Großbuchstaben). Jeder
// Buchstabe wird dann zu einem einstellbaren Anteil (strength) auf die Grundlinie
// gesetzt und auf diese typische Größe gebracht. Die eigenen Proportionen bleiben
// erhalten, nur die Ausreißer verschwinden.

const X_HEIGHT = new Set(Array.from('acemnorsuvwxzäöü'));
const ASCENDER = new Set(Array.from('bdhklß'));
const SHORT_ASC = new Set(Array.from('tfi')); // nur auf die Grundlinie setzen
const DESCENDER = new Set(Array.from('gjpqy'));
const CAPS = new Set(Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789'));

/** Rumpf eines Buchstabens: Striche ohne Punkte/Umlautpunkte (kleine Striche). */
function bodyBox(variant) {
  const boxes = variant.strokes.map((s) => {
    let t = Infinity, b = -Infinity, l = Infinity, r = -Infinity;
    for (const [x, y] of s.points) {
      t = Math.min(t, y); b = Math.max(b, y); l = Math.min(l, x); r = Math.max(r, x);
    }
    return { t, b, size: Math.hypot(r - l, b - t) };
  });
  const max = Math.max(...boxes.map((x) => x.size), 0);
  let t = Infinity, b = -Infinity;
  for (const bx of boxes) {
    if (bx.size < max * 0.3) continue; // i-Punkt, Umlautpunkte
    t = Math.min(t, bx.t); b = Math.max(b, bx.b);
  }
  return Number.isFinite(t) ? { top: t, bottom: b, height: b - t } : null;
}

function median(values) {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)];
}

/** Typische Maße der eigenen Handschrift (einmal pro Layout berechnet). */
export function measureHandwriting(glyphs) {
  const xh = [], asc = [], caps = [];
  const boxes = new Map();
  for (const [ch, variants] of Object.entries(glyphs)) {
    variants.forEach((v, i) => {
      const box = bodyBox(v);
      boxes.set(`${ch}\u0000${i}`, box);
      if (!box) return;
      if (X_HEIGHT.has(ch)) xh.push(box.height);
      else if (ASCENDER.has(ch)) asc.push(box.height);
      else if (CAPS.has(ch)) caps.push(box.height);
    });
  }
  return { xHeight: median(xh), ascender: median(asc), cap: median(caps), boxes };
}

/**
 * Korrektur für eine Variante: { ns: Skalierung, dy: Verschiebung } in em-Einheiten.
 * strength 0 = unverändert, 1 = vollständig angeglichen.
 */
export function normalizeGlyph(ch, index, metrics, strength) {
  const none = { ns: 1, dy: 0 };
  if (!strength) return none;
  const box = metrics.boxes.get(`${ch}\u0000${index}`);
  if (!box || box.height <= 0) return none;

  let target = null;
  if (X_HEIGHT.has(ch)) target = metrics.xHeight;
  else if (ASCENDER.has(ch)) target = metrics.ascender;
  else if (CAPS.has(ch)) target = metrics.cap;

  // Größe angleichen (begrenzt, damit nichts verzerrt wird)
  let ns = 1;
  if (target) ns = Math.min(1.35, Math.max(0.75, 1 + strength * (target / box.height - 1)));

  // Grundlinie: Fuß auf die Linie, bei Unterlängen den Kopf an die x-Höhe
  let dy = 0;
  const bottom = box.bottom * ns;
  const top = box.top * ns;
  const intendedDescender = bottom > 0.1; // tief gezeichnet, z. B. ein f mit Unterlänge
  if (DESCENDER.has(ch)) {
    if (metrics.xHeight) dy = strength * (-metrics.xHeight - top);
  } else if ((X_HEIGHT.has(ch) || ASCENDER.has(ch) || SHORT_ASC.has(ch) || CAPS.has(ch)) && !intendedDescender) {
    dy = -strength * bottom;
  }
  return { ns, dy };
}
