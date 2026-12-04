// Natürliche Abstände und Variantenwahl (Druckschrift).
//
//  • Tintenprofil: Für jede Höhenstufe (Band) der linke und rechte Rand der Tinte. Der nächste
//    Buchstabe rückt so nah heran, bis seine Tinte in irgendeinem Band den Mindestabstand erreicht.
//    So rutscht ein „o“ unter den Querstrich eines „t“/„T“/„f“ oder in die Öffnung von „c“/„e“/„r“,
//    statt starr hinter einer Box zu stehen.
//  • Variantenwahl: zuletzt benutzte Varianten sperren, unter den übrigen die zur vorigen
//    möglichst unähnliche bevorzugen (kein „Stempel“-Eindruck bei aa, nn, eee …).

const BANDS = 16;
const Y0 = -0.8, Y1 = 0.35; // em, relativ zur Grundlinie (negativ = oben)
const BAND_H = (Y1 - Y0) / BANDS;

/**
 * Tintenprofil einer Variante nach Formvariation (ns, xs, ys, shear, dy) – in em, x ab Box-Anfang.
 * @returns {{ left: Float64Array, right: Float64Array }}  NaN = Band leer
 */
export function inkProfile(v, { ns = 1, xs = 1, ys = 1, shear = 0, dy = 0 } = {}) {
  const left = new Float64Array(BANDS).fill(NaN), right = new Float64Array(BANDS).fill(NaN);
  for (const st of v.strokes) {
    const r = (st.width * ns) / 2;
    for (const [x0, y0] of st.points) {
      const y = y0 * ns * ys + dy;
      const x = x0 * ns * xs - shear * y;
      // Strichbreite auch senkrecht berücksichtigen (benachbarte Bänder)
      const b0 = Math.max(0, Math.floor((y - r - Y0) / BAND_H)), b1 = Math.min(BANDS - 1, Math.floor((y + r - Y0) / BAND_H));
      for (let b = b0; b <= b1; b++) {
        left[b] = Number.isNaN(left[b]) ? x - r : Math.min(left[b], x - r);
        right[b] = Number.isNaN(right[b]) ? x + r : Math.max(right[b], x + r);
      }
    }
  }
  return { left, right };
}

/** Bänder im Buchstabenkörper (zwischen Grundlinie und x-Höhe): dort bleibt ein echter Abstand. */
const BODY = Array.from({ length: BANDS }, (_, b) => { const yc = Y0 + (b + 0.5) * BAND_H; return yc > -0.27 && yc < 0.03; });

/**
 * Abstand vom Anfang des vorigen zum Anfang des nächsten Buchstabens (mm). Im Buchstabenkörper
 * muss die Tinte mindestens `gapBody` auseinander liegen (kein Verschmelzen bei „in“, „lt“),
 * darüber und darunter nur `gapOuter` (Unterschneiden von Querstrichen, Bögen, Unterlängen).
 * Nachbarbänder zählen mit (schräge Kanten). Höchstens 30 % Überlappung der Boxen.
 * null = kein gemeinsames Band.
 */
export function kernOffset(prev, prevE, next, nextE, gapBody, prevAdv, nextAdv, gapOuter = gapBody * 0.45) {
  let need = -Infinity;
  for (let b = 0; b < BANDS; b++) {
    const r = prev.right[b];
    if (Number.isNaN(r)) continue;
    for (let d = -1; d <= 1; d++) {
      const l = next.left[b + d];
      if (l === undefined || Number.isNaN(l)) continue;
      const gap = BODY[b] && BODY[b + d] ? gapBody : gapOuter;
      need = Math.max(need, r * prevE - l * nextE + gap * (d ? 0.7 : 1));
    }
  }
  if (need === -Infinity) return null;
  const pa = prevAdv * prevE, na = nextAdv * nextE;
  return Math.max(need, pa - 0.3 * Math.min(pa, na));
}

// ---------------------------------------------------------------- Variantenwahl

const featCache = new WeakMap();
/** Grobe Form-Merkmale einer Variante: Breite, Höhe, Schwerpunkt, Neigung. */
function features(v) {
  let f = featCache.get(v);
  if (f) return f;
  let n = 0, sx = 0, sy = 0, top = Infinity, bottom = -Infinity, sxy = 0, syy = 0;
  for (const st of v.strokes) for (const [x, y] of st.points) {
    n++; sx += x; sy += y; sxy += x * y; syy += y * y;
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  const cx = n ? sx / n : 0, cy = n ? sy / n : 0;
  const slope = n ? (sxy / n - cx * cy) / Math.max(1e-6, syy / n - cy * cy) : 0; // x pro y = Neigung
  f = [v.adv, bottom - top, cx / Math.max(v.adv, 1e-3), cy, slope * 0.5];
  featCache.set(v, f);
  return f;
}
const dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));

/**
 * Variante für ein Zeichen wählen. history: zuletzt benutzte Indizes je Zeichen (wird ergänzt).
 * level 0–5 (Einstellung „Varianten mischen“): 0 = immer die erste Variante.
 */
export function chooseVariant(vars, history, level, rnd) {
  const n = vars.length;
  if (n === 1 || !(level > 0)) return 0;
  // Sperrfenster: bei voller Mischung alle anderen Varianten erst einmal benutzen (Rotation),
  // erst danach darf eine Variante wiederkommen. Bei wenig Mischung kürzer.
  const win = Math.max(1, Math.min(n - 1, Math.round((n - 1) * Math.min(1, level / 4))));
  const recent = history.slice(-win);
  let cand = [];
  for (let i = 0; i < n; i++) if (!recent.includes(i)) cand.push(i);
  const last = history[history.length - 1];
  if (last != null && last < n && cand.length > 3) {
    const fl = features(vars[last]);
    cand.sort((a, b) => dist(features(vars[b]), fl) - dist(features(vars[a]), fl));
    cand = cand.slice(0, Math.max(2, Math.ceil(cand.length / 2))); // unähnlichere Hälfte
  }
  const idx = cand[Math.floor(rnd() * cand.length)];
  history.push(idx);
  if (history.length > 40) history.shift();
  return idx;
}

/** Typische Silben, die in Druckschrift oft verbunden geschrieben werden. */
export const PRINT_JOIN_PAIRS = new Set(['ch', 'ck', 'sc', 'ei', 'ie', 'er', 'en', 'el', 'em', 'in', 'un', 'an', 'll', 'tt', 'nn', 'mm', 'te', 'de', 'ne', 're', 'he', 'ge', 'be', 'le', 'ng', 'nd', 'st', 'it', 'ht', 'au', 'eu']);
