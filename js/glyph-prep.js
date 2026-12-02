// Aufbereitung gespeicherter Buchstaben fürs Schreiben (wirkt auch auf bereits gezeichnete):
//
//  • Schreibschrift: Anschlussbögen auf eine kompakte Länge kürzen (enges Kerning).
//  • Top-Join: Bei o, v, w, b, ö ein nach unten abfallendes Ende entfernen, damit die
//    Verbindung oben auf x-Höhe weiterläuft.
//  • i-Punkte und Umlautpunkte ergänzen, falls sie in der Zeichnung fehlen.
//  • Nicht gezeichnete Zeichen (z. B. Großbuchstaben): aus einer Schreibschrift-Systemschrift
//    als echte Mittellinien-Striche erzeugen, damit sie auch in Samsung Notes / Notability
//    als Stiftstriche ankommen.
import { PAD } from './glyph.js';
import { TOP_EXIT, parseKey, isCursiveKey } from './cursive.js';
import { maskToPaths } from './vectorize.js';

const XH = -(PAD.baseline - PAD.xheight); // x-Höhe relativ zur Grundlinie (normalisiert): -0.24
const BOW = 0.075; // höchstens so weit (em) reicht ein Anschlussbogen über den Buchstabenkörper hinaus
const cache = new WeakMap();

const median = (a) => { const v = [...a].sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : 0; };

/** Waagerechter Bereich des Buchstabenkörpers (Spalten mit viel senkrechter Bewegung). */
function bodyRange(strokes) {
  const bin = 0.012, span = new Map();
  for (const st of strokes) for (const [x, y] of st.points) {
    const b = Math.floor(x / bin);
    const e = span.get(b) ?? [y, y];
    span.set(b, [Math.min(e[0], y), Math.max(e[1], y)]);
  }
  const tall = [...span].filter(([, [lo, hi]]) => hi - lo > 0.12).map(([b]) => b);
  if (tall.length) return [Math.min(...tall) * bin, (Math.max(...tall) + 1) * bin];
  // schräge Buchstaben (v, w, x): gröbere Spalten, relativ zur größten Höhe
  const bin2 = 0.03, span2 = new Map();
  for (const st of strokes) for (const [x, y] of st.points) {
    const b = Math.floor(x / bin2);
    const e = span2.get(b) ?? [y, y];
    span2.set(b, [Math.min(e[0], y), Math.max(e[1], y)]);
  }
  const maxSpan = Math.max(0, ...[...span2.values()].map(([lo, hi]) => hi - lo));
  if (maxSpan < 0.04) return null;
  const tall2 = [...span2].filter(([, [lo, hi]]) => hi - lo > maxSpan * 0.4).map(([b]) => b);
  return [Math.min(...tall2) * bin2, (Math.max(...tall2) + 1) * bin2];
}

/** Punkte (i, j, ä, ö, ü) ergänzen, falls zu wenige kleine Striche über der x-Höhe liegen. */
function ensureDots(ch, strokes) {
  const need = ch === 'i' || ch === 'j' ? 1 : 'äöü'.includes(ch) ? 2 : 0;
  if (!need) return strokes;
  const isDot = (st) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of st.points) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    return maxX - minX < 0.1 && maxY - minY < 0.1 && maxY < XH + 0.03;
  };
  const have = strokes.filter(isDot).length;
  if (have >= need) return strokes;
  const main = strokes.filter((st) => !isDot(st));
  let cx;
  if (need === 1) {
    // i/j: Punkt über die Spitze des Grundstrichs (funktioniert auch bei schräger Schrift)
    let peak = null;
    for (const st of main) for (const p of st.points) if (!peak || p[1] < peak[1]) peak = p;
    if (!peak) return strokes;
    cx = peak[0] + 0.015;
  } else {
    const body = bodyRange(main);
    if (body) cx = (body[0] + body[1]) / 2;
    else {
      let lo = Infinity, hi = -Infinity;
      for (const st of main) for (const [x] of st.points) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
      if (!isFinite(lo)) return strokes;
      cx = (lo + hi) / 2;
    }
  }
  const w = median(strokes.map((st) => st.width)) || 0.03;
  const y = XH - 0.085;
  const xs = need === 1 ? [cx] : [cx - 0.05, cx + 0.05];
  const dots = xs.slice(have).map((x) => ({ width: w * 1.15, points: [[x - 0.004, y + 0.003, 0.6], [x + 0.004, y - 0.003, 0.6]] }));
  return [...strokes, ...dots];
}

/** Punkte am Strichende entfernen, solange `drop(punkt)` zutrifft (mind. 3 Punkte bleiben). */
function trimEnd(points, end, drop) {
  const pts = end === 0 ? points : [...points].reverse();
  let k = 0;
  while (k < pts.length - 3 && drop(pts[k])) k++;
  const kept = pts.slice(k);
  return end === 0 ? kept : kept.reverse();
}

const isSmall = (st) => {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of st.points) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  return maxX - minX < 0.1 && maxY - minY < 0.1;
};

/**
 * Ein- und Ausgang plausibel machen: Der Ausgang muss rechts liegen, der Eingang links.
 * Liegt ein Ende falsch (z. B. weil die Skelett-Spur eine geschlossene Schleife war),
 * wird das äußerste Strichende gewählt; geschlossene Schleifen werden dort aufgetrennt.
 */
function fixEnds(strokes, entry, exit, useEntry) {
  const big = strokes.map((st, i) => i).filter((i) => !isSmall(strokes[i]));
  if (!big.length) return { entry, exit };
  let minX = Infinity, maxX = -Infinity;
  for (const i of big) for (const [x] of strokes[i].points) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
  const span = maxX - minX || 1;
  const ptOf = ({ s, end }) => { const p = strokes[s].points; return end === 0 ? p[0] : p[p.length - 1]; };
  const closed = (p) => Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.03;
  const pick = (wantRight, avoid) => {
    let best = null;
    for (const s of big) {
      const p = strokes[s].points;
      if (closed(p) && p.length > 6) {
        // Schleife am äußersten Punkt auftrennen
        let k = 0;
        for (let i = 1; i < p.length; i++) if (wantRight ? p[i][0] > p[k][0] : p[i][0] < p[k][0]) k = i;
        const x = p[k][0];
        if (!best || (wantRight ? x > best.x : x < best.x)) best = { s, end: wantRight ? 1 : 0, x, rotate: k };
        continue;
      }
      for (const end of [0, 1]) {
        if (avoid && avoid.s === s && avoid.end === end) continue;
        const x = (end === 0 ? p[0] : p[p.length - 1])[0];
        if (!best || (wantRight ? x > best.x : x < best.x)) best = { s, end, x };
      }
    }
    if (best && best.rotate != null) {
      const p = strokes[best.s].points.slice(0, -1);
      const k = best.rotate;
      const r = wantRight ? [...p.slice(k + 1), ...p.slice(0, k + 1)] : [...p.slice(k), ...p.slice(0, k + 1)];
      strokes[best.s].points = r;
    }
    return best && { s: best.s, end: best.end };
  };
  let ex = exit, en = entry;
  if (ptOf(exit)[0] < minX + span * 0.6) ex = pick(true, useEntry ? entry : null) ?? exit;
  if (useEntry && ptOf(en)[0] > minX + span * 0.4) en = pick(false, ex) ?? entry;
  if (en.s === ex.s && en.end === ex.end) en = { s: ex.s, end: 1 - ex.end };
  return { entry: en, exit: ex };
}

function prepareCursive(v, ch) {
  const strokes = v.strokes.map((st) => ({ ...st, points: st.points.map((p) => [...p]) }));
  const { entry, exit } = fixEnds(strokes, v.entry, v.exit, v.cursive !== 's');
  const body = bodyRange(strokes);
  if (body) {
    if (v.cursive !== 's') strokes[entry.s].points = trimEnd(strokes[entry.s].points, entry.end, ([x]) => x < body[0] - BOW);
    strokes[exit.s].points = trimEnd(strokes[exit.s].points, exit.end, ([x]) => x > body[1] + BOW);
  }
  if (TOP_EXIT.has(ch)) {
    // Ausgang oben halten: ab dem höchsten Punkt im letzten Drittel nichts mehr nach unten
    const pts = exit.end === 1 ? strokes[exit.s].points : [...strokes[exit.s].points].reverse();
    const from = Math.floor(pts.length * 0.6);
    let top = from;
    for (let i = from; i < pts.length; i++) if (pts[i][1] < pts[top][1]) top = i;
    // nur kürzen, wenn der Ausgang dadurch rechts bleibt (sonst entstehen lange Brücken)
    if (pts[top][1] < XH + 0.06 && top < pts.length - 1 && pts[top][0] > pts[pts.length - 1][0] - 0.08) {
      const kept = pts.slice(0, top + 1);
      strokes[exit.s].points = exit.end === 1 ? kept : kept.reverse();
    }
  }
  const all = ensureDots(ch, strokes);
  // neu ausrichten: linker Rand bei 0
  let minX = Infinity, maxX = -Infinity;
  for (const st of all) for (const [x] of st.points) { minX = Math.min(minX, x - st.width / 2); maxX = Math.max(maxX, x + st.width / 2); }
  for (const st of all) for (const p of st.points) p[0] -= minX;
  const endPt = ({ s, end }) => { const pts = all[s].points; return (end === 0 ? pts[0] : pts[pts.length - 1]).slice(0, 2); };
  return {
    ...v,
    adv: maxX - minX,
    strokes: all,
    entry: { ...entry, pt: endPt(entry) },
    exit: { ...exit, pt: endPt(exit) },
  };
}

/** Variante fürs Schreiben aufbereiten (gecacht pro gespeicherter Variante). */
export function prepareVariant(v, glyphKey) {
  if (!v) return v;
  let out = cache.get(v);
  if (out) return out;
  const ch = isCursiveKey(glyphKey) ? parseKey(glyphKey).ch : glyphKey;
  out = v.entry && v.exit ? prepareCursive(v, ch) : { ...v, strokes: ensureDots(ch, v.strokes) };
  cache.set(v, out);
  return out;
}

// ---------------------------------------------------------------- Ersatz aus Systemschrift

export const FALLBACK_FONT = '"Segoe Script", "Bradley Hand", "Snell Roundhand", "Dancing Script", "Comic Sans MS", cursive';
const synth = new Map();

/**
 * Nicht gezeichnetes Zeichen als Stiftstriche: Zeichen in einer Schreibschrift-Systemschrift
 * rendern und auf die Mittellinie ausdünnen. Strichbreite wie die eigene Handschrift.
 */
export function fallbackGlyph(ch, penWidth = 0.03) {
  const id = `${ch}|${penWidth.toFixed(3)}`;
  if (synth.has(id)) return synth.get(id);
  let v = null;
  try {
    const S = 240, c = document.createElement('canvas');
    c.width = S * 1.6; c.height = S;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000';
    ctx.font = `${S * 0.5}px ${FALLBACK_FONT}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(ch, S * 0.2, PAD.baseline * S);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const m = new Uint8Array(c.width * c.height);
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    const r = maskToPaths(m, c.width, c.height);
    if (r) {
      const strokes = r.paths.filter((p) => p.length).map((p) => ({
        width: penWidth,
        points: p.map(([x, y]) => [(x + 0.5) / S, (y + 0.5) / S - PAD.baseline, 0.5]),
      }));
      let minX = Infinity, maxX = -Infinity;
      for (const st of strokes) for (const [x] of st.points) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
      for (const st of strokes) for (const p of st.points) p[0] -= minX - penWidth / 2;
      v = { adv: maxX - minX + penWidth, strokes, synthetic: true };
    }
  } catch { v = null; }
  synth.set(id, v);
  return v;
}

/** Typische Strichbreite der eigenen Handschrift (für Ersatzzeichen). */
export function typicalPenWidth(glyphs) {
  const w = [];
  for (const [k, vs] of Object.entries(glyphs)) for (const v of vs) for (const st of v.strokes) w.push(st.width);
  return median(w) || 0.03;
}
