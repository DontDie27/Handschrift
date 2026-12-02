// Buchstaben aus einem frei geschriebenen Text lernen (Foto, Bild oder PDF + abgetippter Text).
//
//  1. Tinte finden (lokale Schwelle; helle Papierlinien und lange waagerechte Linien ignorieren)
//  2. Zusammenhängende Flächen → Zeilen → Buchstaben (i-Punkte, Umlaute usw. werden angehängt)
//  3. Abgleich mit dem abgetippten Text (Needleman-Wunsch): Wortgrenzen und Buchstabenhöhen
//     (klein, x-Höhe, hoch, Unterlänge) dienen als Hinweise. Nur Wörter, die vollständig
//     und eindeutig passen, werden übernommen — lieber auslassen als falsch zuordnen.
//  4. Pro Buchstabe: Grundlinie und x-Höhe der Zeile bestimmen, Tinte in Stiftstriche umwandeln
import { t } from './i18n.js';
import { loadPages, grayOf } from './scan.js';
import { maskToPaths } from './vectorize.js';
import { PAD, normalizeStrokes } from './glyph.js';

const MAX_W = 2200;
const MAX_VARIANTS = 5;

const X_CLASS = new Set(Array.from('acemnorsuvwxzäöü'));
const DESC = new Set(Array.from('gjpqy'));
const SMALL = new Set(Array.from('.,;:\'"„“-–*'));
const median = (a) => { if (!a.length) return 0; const v = [...a].sort((x, y) => x - y); return v[Math.floor(v.length / 2)]; };

function expectedClass(ch) {
  if (SMALL.has(ch)) return 'small';
  if (DESC.has(ch)) return 'desc';
  if (X_CLASS.has(ch)) return 'x';
  return 'tall';
}

// ------------------------------------------------------------ Bild → Komponenten

function binarize(img) {
  const { g, w, h } = img;
  const integ = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += g[y * w + x]; integ[(y + 1) * (w + 1) + x + 1] = integ[y * (w + 1) + x + 1] + row; }
  }
  const r = Math.max(10, Math.round(w / 40));
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const mean = (integ[y1 * (w + 1) + x1] - integ[y0 * (w + 1) + x1] - integ[y1 * (w + 1) + x0] + integ[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      m[y * w + x] = g[y * w + x] < Math.min(mean * 0.72, 165) ? 1 : 0;
    }
  }
  return m;
}

function components(m, w, h) {
  const label = new Int32Array(w * h);
  const comps = [];
  const stack = [];
  for (let i = 0; i < w * h; i++) {
    if (!m[i] || label[i]) continue;
    const id = comps.length + 1;
    const px = [];
    let minX = w, maxX = 0, minY = h, maxY = 0;
    stack.push(i); label[i] = id;
    while (stack.length) {
      const p = stack.pop();
      px.push(p);
      const x = p % w, y = (p - x) / w;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (m[q] && !label[q]) { label[q] = id; stack.push(q); }
      }
    }
    comps.push({ px, minX, maxX, minY, maxY, n: px.length, w: maxX - minX + 1, h: maxY - minY + 1, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 });
  }
  return comps;
}

// ------------------------------------------------------------ Zeilen und Buchstaben

function findLines(comps, imgW, imgH) {
  const real = comps.filter((c) => c.n >= 6 && !(c.w > imgW * 0.2 && c.h < c.w * 0.08) && c.h < imgH * 0.2);
  const hMed = median(real.filter((c) => c.h > 3).map((c) => c.h)) || 10;
  const big = real.filter((c) => c.h >= 0.45 * hMed && c.w < 8 * hMed);
  // Horizontale Projektion der großen Flächen
  const prof = new Float32Array(imgH);
  for (const c of big) for (let y = c.minY; y <= c.maxY; y++) prof[y] += c.w;
  const peak = Math.max(...prof);
  const bands = [];
  let start = -1;
  for (let y = 0; y <= imgH; y++) {
    const on = y < imgH && prof[y] > peak * 0.06;
    if (on && start < 0) start = y;
    if (!on && start >= 0) { bands.push([start, y - 1]); start = -1; }
  }
  // Nahe Bänder zusammenfassen, sehr dünne verwerfen
  const merged = [];
  for (const b of bands) {
    const last = merged[merged.length - 1];
    if (last && b[0] - last[1] < hMed * 0.2) last[1] = b[1];
    else merged.push([...b]);
  }
  const lines = merged.filter(([a, b]) => b - a >= hMed * 0.4).map(([a, b]) => ({ top: a, bottom: b, comps: [] }));
  for (const c of real) {
    let best = null, bd = Infinity;
    for (const L of lines) {
      const d = c.cy < L.top ? L.top - c.cy : c.cy > L.bottom ? c.cy - L.bottom : 0;
      if (d < bd) { bd = d; best = L; }
    }
    if (best && bd < hMed * 1.2) best.comps.push(c);
  }
  return { lines: lines.filter((L) => L.comps.length), hMed };
}

/**
 * Flächen einer Zeile zu Buchstaben gruppieren.
 * Stufe 1: Hauptteile (große Flächen), übereinanderliegende zusammenfassen (z. B. „k“ aus zwei Strichen).
 * Stufe 2: Kleinteile (i-Punkt, Umlautpunkte, t-Querstrich) dem Buchstaben zuordnen, mit dem sie
 *          relativ am stärksten überlappen; ohne Überlappung sind sie eigene Zeichen (Punkt, Komma …).
 */
function groupGlyphs(line, hMed) {
  const newGroup = (c) => ({ parts: [c], minX: c.minX, maxX: c.maxX, minY: c.minY, maxY: c.maxY, w: c.w, n: c.n });
  const add = (g, c) => {
    g.parts.push(c);
    g.minX = Math.min(g.minX, c.minX); g.maxX = Math.max(g.maxX, c.maxX);
    g.minY = Math.min(g.minY, c.minY); g.maxY = Math.max(g.maxY, c.maxY);
    g.w = g.maxX - g.minX + 1; g.n += c.n;
  };
  const overlap = (g, c) => Math.min(g.maxX, c.maxX) - Math.max(g.minX, c.minX);
  const isMinor = (c) => c.h < hMed * 0.42 && c.w < hMed * 1.3;
  const cs = [...line.comps].sort((a, b) => a.minX - b.minX);
  const groups = [];
  for (const c of cs.filter((x) => !isMinor(x))) {
    const g = groups.find((G) => overlap(G, c) > 0.5 * Math.min(G.w, c.w));
    if (g) add(g, c); else groups.push(newGroup(c));
  }
  const minors = [];
  for (const c of cs.filter(isMinor)) {
    let best = null, bestR = 0;
    for (const G of groups) {
      const ov = overlap(G, c);
      if (ov <= 0) continue;
      // Teil muss über oder dicht an dem Buchstaben liegen
      const vgap = c.maxY < G.minY ? G.minY - c.maxY : c.minY > G.maxY ? c.minY - G.maxY : 0;
      if (vgap > hMed * 0.6) continue;
      const r = ov / Math.min(G.w, c.w);
      if (r > bestR) { bestR = r; best = G; }
    }
    if (best && bestR > 0.3) add(best, c); else minors.push(c);
  }
  // Übrige Kleinteile: eigene Zeichen; nah beieinander liegende (z. B. „:“ oder Anführungszeichen) zusammenfassen
  for (const c of minors) {
    const g = groups.find((G) => G.parts.every(isMinor) && overlap(G, c) > 0.3 * Math.min(G.w, c.w));
    if (g) add(g, c); else groups.push(newGroup(c));
  }
  groups.sort((a, b) => a.minX - b.minX);
  for (const g of groups) { g.h = g.maxY - g.minY + 1; g.line = line; }
  return groups;
}

function lineGeometry(groups, hMed) {
  // vorläufig: Kern (x-Höhe) aus dem häufigsten Bereich der Unterkanten/Oberkanten
  const bottoms = groups.filter((g) => g.h > hMed * 0.4).map((g) => g.maxY);
  const baseline = median(bottoms);
  const xh = median(groups.filter((g) => g.h > hMed * 0.4 && g.h < hMed * 1.15).map((g) => g.h)) || hMed * 0.7;
  return { baseline, xh };
}

function classOf(g, geo) {
  if (g.h < geo.xh * 0.45 && g.w < geo.xh * 1.2) return 'small';
  const below = g.maxY - geo.baseline > geo.xh * 0.35;
  const above = geo.baseline - g.minY > geo.xh * 1.4;
  if (below && !above) return 'desc';
  if (above) return 'tall';
  return 'x';
}

// ------------------------------------------------------------ Abgleich

function align(groups, chars) {
  const n = groups.length, m = chars.length;
  const GAP = 1.2;
  const cost = (g, c) => {
    let k = 0;
    if (g.wordStart !== c.wordStart) k += 0.8;
    const gc = g.cls, cc = c.cls;
    if (gc !== cc) k += (gc === 'small' || cc === 'small') ? 1.5 : (cc === 'tall' && gc === 'x') || (cc === 'x' && gc === 'tall') ? 0.6 : 0.4;
    return k;
  };
  const D = Array.from({ length: n + 1 }, () => new Float32Array(m + 1));
  const B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 1; i <= n; i++) { D[i][0] = i * GAP; B[i][0] = 1; }
  for (let j = 1; j <= m; j++) { D[0][j] = j * GAP; B[0][j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const a = D[i - 1][j - 1] + cost(groups[i - 1], chars[j - 1]);
    const b = D[i - 1][j] + GAP, c = D[i][j - 1] + GAP;
    if (a <= b && a <= c) { D[i][j] = a; B[i][j] = 0; } else if (b <= c) { D[i][j] = b; B[i][j] = 1; } else { D[i][j] = c; B[i][j] = 2; }
  }
  const pairs = []; // [groupIndex|-1, charIndex|-1]
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const t = B[i][j];
    if (i > 0 && j > 0 && t === 0) { pairs.push([i - 1, j - 1]); i--; j--; } else if (i > 0 && (j === 0 || t === 1)) { pairs.push([i - 1, -1]); i--; } else { pairs.push([-1, j - 1]); j--; }
  }
  return pairs.reverse();
}

// ------------------------------------------------------------ Buchstabe → Variante

function groupToVariant(g, img, mask) {
  const pad = 2;
  const x0 = Math.max(0, g.minX - pad), y0 = Math.max(0, g.minY - pad);
  const W = g.maxX - x0 + 1 + pad, H = g.maxY - y0 + 1 + pad;
  const local = new Uint8Array(W * H);
  for (const c of g.parts) for (const p of c.px) {
    const x = p % img.w, y = (p - x) / img.w;
    const lx = x - x0, ly = y - y0;
    if (lx >= 0 && ly >= 0 && lx < W && ly < H) local[ly * W + lx] = 1;
  }
  const r = maskToPaths(local, W, H);
  if (!r) return null;
  const geo = g.line.geo;
  const scale = ((PAD.baseline - PAD.xheight) * PAD.size) / geo.xh;
  const baseY = geo.baseAt((g.minX + g.maxX) / 2);
  return normalizeStrokes(r.paths.map((p) => ({
    width: r.width * scale,
    points: p.map(([x, y]) => [(x + x0 - g.minX + 0.5) * scale + 50, PAD.baseline * PAD.size + (y + y0 + 0.5 - baseY) * scale, 0.5]),
  })));
}

// ------------------------------------------------------------ Öffentliche API

/**
 * @param {File} file  Foto/Bild/PDF eines handgeschriebenen Textes
 * @param {string} transcript  der Text, wie er dort steht
 * @returns {Promise<{ found: {char, variant}[], stats: { chars, matched, words, wordsMatched, lines } }>}
 */
export async function scanText(file, transcript, onProgress) {
  const words = transcript.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const chars = [];
  words.forEach((w, wi) => Array.from(w).forEach((ch, ci) => chars.push({ ch, word: wi, wordStart: ci === 0, cls: expectedClass(ch) })));
  if (!chars.length) throw new Error(t('Bitte den geschriebenen Text abtippen'));

  const pages = await loadPages(file);
  const allGroups = [];
  const pageData = [];
  for (const page of pages) {
    let canvas = page;
    if (page.width > MAX_W) {
      canvas = document.createElement('canvas');
      canvas.width = MAX_W; canvas.height = Math.round(page.height * (MAX_W / page.width));
      canvas.getContext('2d').drawImage(page, 0, 0, canvas.width, canvas.height);
    }
    const img = grayOf(canvas);
    const mask = binarize(img);
    const comps = components(mask, img.w, img.h);
    const { lines, hMed } = findLines(comps, img.w, img.h);
    onProgress?.(0.3);
    await new Promise((r) => setTimeout(r));
    for (const line of lines) {
      const groups = groupGlyphs(line, hMed);
      const geo = lineGeometry(groups, hMed);
      // Wortgrenzen: Lücken deutlich größer als die typische Buchstabenlücke
      const gaps = groups.slice(1).map((g, i) => g.minX - groups[i].maxX);
      const small = median(gaps.filter((x) => x < geo.xh * 0.6));
      const thr = Math.max(geo.xh * 0.42, small * 2.2);
      groups.forEach((g, i) => { g.wordStart = i === 0 || gaps[i - 1] > thr; g.cls = classOf(g, geo); g.img = img; });
      line.geo = geo;
      allGroups.push(...groups);
    }
    pageData.push({ img, mask });
  }
  if (!allGroups.length) throw new Error(t('Keine Schrift gefunden'));

  const pairs = align(allGroups, chars);
  // Nur Wörter übernehmen, deren Buchstaben alle sauber zugeordnet sind
  const byWord = new Map();
  for (const [gi, ci] of pairs) {
    if (ci >= 0) {
      const w = chars[ci].word;
      if (!byWord.has(w)) byWord.set(w, { ok: true, pairs: [] });
      const e = byWord.get(w);
      if (gi < 0) e.ok = false; else e.pairs.push([gi, ci]);
    } else if (gi >= 0) {
      // überzählige Fläche mitten im Wort → Wort unsicher
      const prev = pairs.find(([g2, c2]) => g2 === gi - 1 && c2 >= 0);
      if (prev && !allGroups[gi].wordStart) byWord.get(chars[prev[1]].word) && (byWord.get(chars[prev[1]].word).ok = false);
    }
  }
  for (const e of byWord.values()) {
    if (!e.ok) continue;
    // Wortgrenzen müssen passen und kein Buchstabe darf stark von der erwarteten Höhe abweichen
    for (const [gi, ci] of e.pairs) {
      const g = allGroups[gi], c = chars[ci];
      if (g.wordStart !== c.wordStart) e.ok = false;
      if ((g.cls === 'small') !== (c.cls === 'small')) e.ok = false;
    }
  }

  // Grundlinie je Zeile aus sicher zugeordneten Buchstaben verfeinern (leichte Schräglage)
  const okPairs = [...byWord.values()].filter((e) => e.ok).flatMap((e) => e.pairs);
  const perLine = new Map();
  for (const [gi, ci] of okPairs) {
    const g = allGroups[gi], cls = chars[ci].cls;
    if (cls !== 'x' && cls !== 'tall') continue;
    if (!perLine.has(g.line)) perLine.set(g.line, { pts: [], xh: [] });
    perLine.get(g.line).pts.push([(g.minX + g.maxX) / 2, g.maxY]);
    if (cls === 'x') perLine.get(g.line).xh.push(g.h);
  }
  for (const g of allGroups) {
    const L = g.line;
    if (L.geo.baseAt) continue;
    const d = perLine.get(L);
    let a = L.geo.baseline, b = 0;
    if (d && d.pts.length >= 3) {
      const mx = d.pts.reduce((s, p) => s + p[0], 0) / d.pts.length, my = median(d.pts.map((p) => p[1]));
      const sxx = d.pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
      b = sxx ? d.pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx : 0;
      if (Math.abs(b) > 0.08) b = 0;
      a = my - b * mx;
    } else if (d && d.pts.length) a = median(d.pts.map((p) => p[1]));
    if (d && d.xh.length >= 2) L.geo.xh = median(d.xh);
    L.geo.baseAt = (x) => a + b * x;
  }

  onProgress?.(0.6);
  const found = [];
  const perChar = new Map();
  let done = 0;
  for (const [gi, ci] of okPairs) {
    const ch = chars[ci].ch;
    const list = perChar.get(ch) ?? [];
    if (list.length >= MAX_VARIANTS) continue;
    const g = allGroups[gi];
    const variant = groupToVariant(g, g.img);
    if (variant) { list.push(variant); perChar.set(ch, list); found.push({ char: ch, variant }); }
    if (++done % 25 === 0) { onProgress?.(0.6 + 0.4 * (done / okPairs.length)); await new Promise((r) => setTimeout(r)); }
  }
  const wordsMatched = [...byWord.values()].filter((e) => e.ok).length;
  return {
    found,
    stats: {
      chars: chars.length,
      matched: okPairs.length,
      words: words.length,
      wordsMatched,
      lines: new Set(allGroups.map((g) => g.line)).size,
      distinct: perChar.size,
    },
  };
}
