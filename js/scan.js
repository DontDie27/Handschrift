// Handschrift aus einem Foto, Bild oder PDF der ausgefüllten Vorlage erkennen.
//
// Ablauf:
//  1. Datei → Graustufenbild (PDF-Seiten rendert pdf.js, lokal mitgeliefert)
//  2. Vier Ecken-Markierungen finden → Homographie (entzerrt auch schräge Fotos)
//  3. Jedes Schreibfeld in ein S×S-Raster abtasten, Tinte vom hellgrauen Vordruck trennen
//  4. Tinte auf 1 Pixel ausdünnen (Zhang-Suen), Skelett in Linienzüge verfolgen,
//     Strichbreite per Distanztransformation messen → echte Stiftstriche (radierbar)
import { SHEET, SHEET_CHARS, boxOrigin } from './scan-template.js';
import { PAD, normalizeStrokes } from './glyph.js';

const S = 160; // Abtastauflösung pro Schreibfeld
const WORK_MAX = 1400; // Kantenlänge für die Markersuche

// ------------------------------------------------------------ Laden

export async function loadPages(file) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return loadPdf(file);
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(async () => {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    return img;
  });
  return [toCanvas(bitmap, bitmap.width, bitmap.height)];
}

function toCanvas(src, w, h) {
  const max = 3200; // sehr große Fotos verkleinern
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s);
  c.height = Math.round(h * s);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}

let pdfjsPromise = null;
async function loadPdf(file) {
  pdfjsPromise ||= import(new URL('../vendor/pdfjs/pdf.min.js', import.meta.url).href).then((m) => {
    m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.js', import.meta.url).href;
    return m;
  });
  const pdfjs = await pdfjsPromise;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(pdf.numPages, 5); i++) {
    const page = await pdf.getPage(i);
    const vp0 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 2400 / Math.max(vp0.width, vp0.height) });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    pages.push(c);
  }
  return pages;
}

function grayOf(canvas) {
  const { width: w, height: h } = canvas;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const g = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
  return { g, w, h };
}

// ------------------------------------------------------------ Markersuche

/** Findet die 4 Ecken-Markierungen. Liefert ihre Mittelpunkte (Bildpixel) oder null. */
function findMarkers(img) {
  const s = Math.min(1, WORK_MAX / Math.max(img.w, img.h));
  const w = Math.round(img.w * s), h = Math.round(img.h * s);
  const small = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) small[y * w + x] = img.g[Math.floor(y / s) * img.w + Math.floor(x / s)];
  }
  // Schwelle aus der lokalen Helligkeit (Integralbild), robust gegen Schatten auf Fotos
  const integ = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += small[y * w + x];
      integ[(y + 1) * (w + 1) + x + 1] = integ[y * (w + 1) + x + 1] + row;
    }
  }
  const r = Math.max(8, Math.round(Math.min(w, h) / 25));
  const dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = integ[y1 * (w + 1) + x1] - integ[y0 * (w + 1) + x1] - integ[y1 * (w + 1) + x0] + integ[y0 * (w + 1) + x0];
      const mean = sum / ((y1 - y0) * (x1 - x0));
      dark[y * w + x] = small[y * w + x] < Math.min(mean * 0.7, 140) ? 1 : 0;
    }
  }
  // Zusammenhängende Flächen
  const label = new Int32Array(w * h);
  const comps = [];
  const stack = [];
  for (let i = 0; i < w * h; i++) {
    if (!dark[i] || label[i]) continue;
    const id = comps.length + 1;
    let n = 0, sx = 0, sy = 0, minX = w, maxX = 0, minY = h, maxY = 0;
    stack.push(i);
    label[i] = id;
    while (stack.length) {
      const p = stack.pop();
      const px = p % w, py = (p - px) / w;
      n++; sx += px; sy += py;
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
      for (const q of [p - 1, p + 1, p - w, p + w]) {
        if (q < 0 || q >= w * h || label[q] || !dark[q]) continue;
        if ((q === p - 1 && px === 0) || (q === p + 1 && px === w - 1)) continue;
        label[q] = id;
        stack.push(q);
      }
    }
    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    comps.push({ n, cx: sx / n, cy: sy / n, bw, bh });
  }
  // Markierungen: annähernd quadratisch, fast vollständig gefüllt, nicht winzig
  const minSide = Math.min(w, h) / 80, maxSide = Math.min(w, h) / 6;
  const cands = comps.filter((c) => {
    const side = Math.max(c.bw, c.bh);
    return side >= minSide && side <= maxSide && c.bw / c.bh > 0.6 && c.bw / c.bh < 1.6 && c.n / (c.bw * c.bh) > 0.75;
  });
  if (cands.length < 4) return null;
  // Für jede Bildecke den nächstgelegenen Kandidaten wählen
  const corners = [[0, 0], [w, 0], [0, h], [w, h]];
  const picked = corners.map(([X, Y]) => cands.reduce((best, c) =>
    !best || Math.hypot(c.cx - X, c.cy - Y) < Math.hypot(best.cx - X, best.cy - Y) ? c : best, null));
  if (new Set(picked).size < 4) return null;
  // Plausibilität: Markierungen etwa gleich groß
  const sizes = picked.map((c) => Math.sqrt(c.n));
  if (Math.max(...sizes) > 2.2 * Math.min(...sizes)) return null;
  return picked.map((c) => [c.cx / s, c.cy / s]);
}

// ------------------------------------------------------------ Homographie

function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
    x[i] = s / A[i][i];
  }
  return x;
}

/** Abbildung Vorlage (mm) → Bild (px) aus 4 Punktpaaren. */
function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = solve(A, b);
  return (x, y) => {
    const d = h[6] * x + h[7] * y + 1;
    return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d];
  };
}

// ------------------------------------------------------------ Schreibfeld → Striche

function sampleBox(img, H, x0, y0) {
  const out = new Float32Array(S * S);
  const inset = 0.6; // mm, Rahmenlinie auslassen
  const size = SHEET.box - 2 * inset;
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const [u, v] = H(x0 + inset + ((i + 0.5) / S) * size, y0 + inset + ((j + 0.5) / S) * size);
      const xi = Math.min(img.w - 2, Math.max(0, Math.floor(u))), yi = Math.min(img.h - 2, Math.max(0, Math.floor(v)));
      const fx = u - xi, fy = v - yi, g = img.g, w = img.w;
      const a = g[yi * w + xi], b2 = g[yi * w + xi + 1], c = g[(yi + 1) * w + xi], d = g[(yi + 1) * w + xi + 1];
      out[j * S + i] = (a * (1 - fx) + b2 * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    }
  }
  return out;
}

function inkMask(px) {
  const sorted = Float32Array.from(px).sort();
  const paper = sorted[Math.floor(sorted.length * 0.9)];
  const thr = Math.min(paper * 0.55, paper - 60);
  const m = new Uint8Array(S * S);
  let count = 0;
  for (let i = 0; i < m.length; i++) if (px[i] < thr) { m[i] = 1; count++; }
  // Winzige Flecken entfernen
  const seen = new Uint8Array(S * S);
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || seen[i]) continue;
    const comp = [i]; seen[i] = 1;
    for (let k = 0; k < comp.length; k++) {
      const p = comp[k], x = p % S;
      for (const q of [p - 1, p + 1, p - S, p + S, p - S - 1, p - S + 1, p + S - 1, p + S + 1]) {
        if (q < 0 || q >= m.length || seen[q] || !m[q]) continue;
        const qx = q % S;
        if (Math.abs(qx - x) > 1) continue;
        seen[q] = 1; comp.push(q);
      }
    }
    if (comp.length < 6) for (const p of comp) { m[p] = 0; count--; }
  }
  return { m, count };
}

/** Distanz jedes Tintenpixels zum Rand (Chamfer 3-4). */
function distance(m) {
  const d = new Float32Array(S * S);
  for (let i = 0; i < d.length; i++) d[i] = m[i] ? 1e6 : 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x; if (!d[i]) continue;
    if (x > 0) d[i] = Math.min(d[i], d[i - 1] + 3);
    if (y > 0) d[i] = Math.min(d[i], d[i - S] + 3);
    if (x > 0 && y > 0) d[i] = Math.min(d[i], d[i - S - 1] + 4);
    if (x < S - 1 && y > 0) d[i] = Math.min(d[i], d[i - S + 1] + 4);
    if (x === 0 || y === 0) d[i] = Math.min(d[i], 3);
  }
  for (let y = S - 1; y >= 0; y--) for (let x = S - 1; x >= 0; x--) {
    const i = y * S + x; if (!d[i]) continue;
    if (x < S - 1) d[i] = Math.min(d[i], d[i + 1] + 3);
    if (y < S - 1) d[i] = Math.min(d[i], d[i + S] + 3);
    if (x < S - 1 && y < S - 1) d[i] = Math.min(d[i], d[i + S + 1] + 4);
    if (x > 0 && y < S - 1) d[i] = Math.min(d[i], d[i + S - 1] + 4);
    if (x === S - 1 || y === S - 1) d[i] = Math.min(d[i], 3);
  }
  for (let i = 0; i < d.length; i++) d[i] /= 3;
  return d;
}

/** Zhang-Suen-Ausdünnung auf 1 Pixel breite Mittellinien. */
function thin(m) {
  const a = Uint8Array.from(m);
  const at = (x, y) => (x < 0 || y < 0 || x >= S || y >= S ? 0 : a[y * S + x]);
  let changed = true;
  while (changed) {
    changed = false;
    for (let step = 0; step < 2; step++) {
      const del = [];
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        if (!a[y * S + x]) continue;
        const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
        const B = p.reduce((s, v) => s + v, 0);
        if (B < 2 || B > 6) continue;
        let A = 0;
        for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) A++;
        if (A !== 1) continue;
        if (step === 0 ? (p[0] && p[2] && p[4]) || (p[2] && p[4] && p[6]) : (p[0] && p[2] && p[6]) || (p[0] && p[4] && p[6])) continue;
        del.push(y * S + x);
      }
      for (const i of del) a[i] = 0;
      if (del.length) changed = true;
    }
  }
  return a;
}

const NB = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** Skelett in Linienzüge zerlegen (Endpunkte/Verzweigungen als Knoten). */
function trace(sk) {
  const isOn = (x, y) => x >= 0 && y >= 0 && x < S && y < S && sk[y * S + x];
  const nbrs = (x, y) => NB.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => isOn(a, b));
  const deg = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (sk[y * S + x]) deg[y * S + x] = nbrs(x, y).length;
  const usedEdge = new Set();
  const key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  const node = (i) => deg[i] !== 2;
  const paths = [];

  const walk = (sx, sy, nx, ny) => {
    const path = [[sx, sy]];
    let px = sx, py = sy, cx = nx, cy = ny;
    usedEdge.add(key(sy * S + sx, cy * S + cx));
    for (;;) {
      path.push([cx, cy]);
      const ci = cy * S + cx;
      if (node(ci)) break;
      const next = nbrs(cx, cy).find(([a, b]) => !(a === px && b === py) && !usedEdge.has(key(ci, b * S + a)));
      if (!next) break;
      usedEdge.add(key(ci, next[1] * S + next[0]));
      px = cx; py = cy; [cx, cy] = next;
      if (cx === sx && cy === sy) { path.push([cx, cy]); break; }
    }
    return path;
  };

  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (!sk[i] || !node(i)) continue;
    if (deg[i] === 0) { paths.push([[x, y]]); continue; }
    for (const [a, b] of nbrs(x, y)) if (!usedEdge.has(key(i, b * S + a))) paths.push(walk(x, y, a, b));
  }
  // Geschlossene Schleifen ohne Knoten (z. B. „o“)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (!sk[i]) continue;
    for (const [a, b] of nbrs(x, y)) if (!usedEdge.has(key(i, b * S + a))) paths.push(walk(x, y, a, b));
  }
  return paths;
}

/** Linienzüge an Verzweigungen zu längeren, natürlichen Strichen verbinden. */
function joinPaths(paths, minLen) {
  let ps = paths.filter((p) => p.length >= 1);
  // Kurze Ausläufer an Verzweigungen entfernen, alleinstehende kurze Striche (i-Punkt, Komma) behalten
  const touchesOther = (p) => [p[0], p[p.length - 1]].some(([x, y]) =>
    ps.some((q) => q !== p && q.length >= minLen && q.some(([a, b]) => Math.abs(a - x) <= 2 && Math.abs(b - y) <= 2)));
  ps = ps.filter((p) => p.length >= minLen || !touchesOther(p));
  // Doppelte Mini-Pfade (Pixeldreiecke im Skelett) nach dem Filtern entfernen
  ps = ps.filter((p, i) => p.length > 2 || !ps.some((q, j) => j < i && q.length <= 2 && q.every(([a, b]) => p.some(([x, y]) => x === a && y === b))));
  const dir = (p, atEnd) => {
    const n = Math.min(6, p.length - 1);
    const [a, b] = atEnd ? [p[p.length - 1 - n], p[p.length - 1]] : [p[n], p[0]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  let merged = true;
  while (merged) {
    merged = false;
    let best = null;
    for (let i = 0; i < ps.length; i++) for (let j = 0; j < ps.length; j++) {
      if (i === j) continue;
      const a = ps[i], b = ps[j];
      const ea = a[a.length - 1], sb = b[0];
      const dist = Math.hypot(ea[0] - sb[0], ea[1] - sb[1]);
      if (dist > 3) continue;
      const da = dir(a, true), db = dir(b, false);
      const cos = -(da[0] * db[0] + da[1] * db[1]); // db zeigt von b weg nach hinten
      if (cos < 0.5) continue;
      if (!best || cos > best.cos) best = { i, j, cos };
    }
    if (best) {
      const a = ps[best.i], b = ps[best.j];
      ps[best.i] = [...a, ...b.slice(1)];
      ps.splice(best.j, 1);
      merged = true;
      continue;
    }
    // auch umgedrehte Richtung versuchen
    for (let i = 0; i < ps.length && !merged; i++) for (let j = i + 1; j < ps.length && !merged; j++) {
      for (const [ra, rb] of [[false, true], [true, false]]) {
        const a = ra ? [...ps[i]].reverse() : ps[i], b = rb ? [...ps[j]].reverse() : ps[j];
        const ea = a[a.length - 1], sb = b[0];
        if (Math.hypot(ea[0] - sb[0], ea[1] - sb[1]) > 3) continue;
        const da = dir(a, true), db = dir(b, false);
        if (-(da[0] * db[0] + da[1] * db[1]) < 0.5) continue;
        ps[i] = [...a, ...b.slice(1)];
        ps.splice(j, 1);
        merged = true;
        break;
      }
    }
  }
  return ps;
}

function smoothAndSimplify(p) {
  if (p.length < 3) return p;
  const sm = p.map((pt, i) => {
    if (i === 0 || i === p.length - 1) return pt;
    const a = p[i - 1], c = p[i + 1];
    return [(a[0] + 2 * pt[0] + c[0]) / 4, (a[1] + 2 * pt[1] + c[1]) / 4];
  });
  const eps = 0.6;
  const rdp = (pts) => {
    if (pts.length < 3) return pts;
    const [a, b] = [pts[0], pts[pts.length - 1]];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let idx = 0, max = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / L;
      if (d > max) { max = d; idx = i; }
    }
    if (max <= eps) return [a, b];
    return [...rdp(pts.slice(0, idx + 1)).slice(0, -1), ...rdp(pts.slice(idx))];
  };
  return rdp(sm);
}

/** Schreibfeld → gespeicherte Variante (oder null, wenn leer). */
function vectorize(px) {
  const { m, count } = inkMask(px);
  if (count < 12) return null;
  const dist = distance(m);
  const sk = thin(m);
  const widths = [];
  for (let i = 0; i < sk.length; i++) if (sk[i]) widths.push(dist[i] * 2);
  widths.sort((a, b) => a - b);
  const width = Math.max(1.5, widths[Math.floor(widths.length / 2)] || 2);
  let paths = joinPaths(trace(sk), Math.max(3, width * 1.2));
  if (!paths.length) {
    // Punkt (z. B. „.“): Schwerpunkt der Tinte
    let sx = 0, sy = 0;
    for (let i = 0; i < m.length; i++) if (m[i]) { sx += i % S; sy += Math.floor(i / S); }
    paths = [[[sx / count, sy / count]]];
  }
  const k = PAD.size / S;
  const strokes = paths.map((p) => ({
    width: width * k,
    points: smoothAndSimplify(p).map(([x, y]) => [(x + 0.5) * k, (y + 0.5) * k, 0.5]),
  }));
  return normalizeStrokes(strokes);
}

// ------------------------------------------------------------ Öffentliche API

/**
 * Erkennt eine ausgefüllte Vorlage.
 * @returns {Promise<{ found: { char, variant, preview }[], pages: number, problems: string[] }>}
 */
export async function scanFile(file, onProgress) {
  const pages = await loadPages(file);
  const found = [];
  const problems = [];
  for (let pi = 0; pi < pages.length; pi++) {
    const img = grayOf(pages[pi]);
    const markers = findMarkers(img);
    if (!markers) {
      problems.push(pages.length > 1 ? `Seite ${pi + 1}: Ecken-Markierungen nicht gefunden` : 'Ecken-Markierungen nicht gefunden');
      continue;
    }
    const H = homography(SHEET.marker.centers, markers);
    for (let i = 0; i < SHEET_CHARS.length; i++) {
      const [x0, y0] = boxOrigin(i);
      const variant = vectorize(sampleBox(img, H, x0, y0));
      if (variant) found.push({ char: SHEET_CHARS[i], variant });
      if (i % 10 === 9) {
        onProgress?.((pi + (i + 1) / SHEET_CHARS.length) / pages.length);
        await new Promise((r) => setTimeout(r));
      }
    }
  }
  return { found, pages: pages.length, problems };
}
