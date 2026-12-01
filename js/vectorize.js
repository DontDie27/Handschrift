// Tinte (Binärmaske) → Stiftstriche.
// Gemeinsam genutzt vom Vorlagen-Scan und vom Text-Scan.
//
//  1. Distanztransformation → Strichbreite
//  2. Zhang-Suen-Ausdünnung → 1 Pixel breite Mittellinien
//  3. Skelett in Linienzüge verfolgen, an Kreuzungen sinnvoll verbinden, kurze Ausläufer entfernen
//  4. Glätten und vereinfachen

/** Distanz jedes Tintenpixels zum Rand (Chamfer 3-4), in Pixeln. */
export function distance(m, W, H) {
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = m[i] ? 1e6 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!d[i]) continue;
    if (x === 0 || y === 0) { d[i] = 3; continue; }
    d[i] = Math.min(d[i], d[i - 1] + 3, d[i - W] + 3, d[i - W - 1] + 4, x < W - 1 ? d[i - W + 1] + 4 : 1e6);
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; if (!d[i]) continue;
    if (x === W - 1 || y === H - 1) { d[i] = Math.min(d[i], 3); continue; }
    d[i] = Math.min(d[i], d[i + 1] + 3, d[i + W] + 3, d[i + W + 1] + 4, x > 0 ? d[i + W - 1] + 4 : 1e6);
  }
  for (let i = 0; i < d.length; i++) d[i] /= 3;
  return d;
}

/** Zhang-Suen-Ausdünnung. */
export function thin(m, W, H) {
  const a = Uint8Array.from(m);
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : a[y * W + x]);
  let changed = true;
  while (changed) {
    changed = false;
    for (let step = 0; step < 2; step++) {
      const del = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!a[y * W + x]) continue;
        const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
        let B = 0; for (const v of p) B += v;
        if (B < 2 || B > 6) continue;
        let A = 0;
        for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) A++;
        if (A !== 1) continue;
        if (step === 0 ? (p[0] && p[2] && p[4]) || (p[2] && p[4] && p[6]) : (p[0] && p[2] && p[6]) || (p[0] && p[4] && p[6])) continue;
        del.push(y * W + x);
      }
      for (const i of del) a[i] = 0;
      if (del.length) changed = true;
    }
  }
  return a;
}

const NB = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** Skelett in Linienzüge zerlegen. */
export function trace(sk, W, H) {
  const isOn = (x, y) => x >= 0 && y >= 0 && x < W && y < H && sk[y * W + x];
  const nbrs = (x, y) => NB.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => isOn(a, b));
  const deg = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (sk[y * W + x]) deg[y * W + x] = nbrs(x, y).length;
  const used = new Set();
  const key = (a, b) => (a < b ? a * W * H + b : b * W * H + a);
  const isNode = (i) => deg[i] !== 2;
  const paths = [];

  const walk = (sx, sy, nx, ny) => {
    const path = [[sx, sy]];
    let px = sx, py = sy, cx = nx, cy = ny;
    used.add(key(sy * W + sx, cy * W + cx));
    for (;;) {
      path.push([cx, cy]);
      const ci = cy * W + cx;
      if (isNode(ci)) break;
      const next = nbrs(cx, cy).find(([a, b]) => !(a === px && b === py) && !used.has(key(ci, b * W + a)));
      if (!next) break;
      used.add(key(ci, next[1] * W + next[0]));
      px = cx; py = cy; [cx, cy] = next;
      if (cx === sx && cy === sy) { path.push([cx, cy]); break; }
    }
    return path;
  };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!sk[i] || !isNode(i)) continue;
    if (deg[i] === 0) { paths.push([[x, y]]); continue; }
    for (const [a, b] of nbrs(x, y)) if (!used.has(key(i, b * W + a))) paths.push(walk(x, y, a, b));
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!sk[i]) continue;
    for (const [a, b] of nbrs(x, y)) if (!used.has(key(i, b * W + a))) paths.push(walk(x, y, a, b));
  }
  return paths;
}

/** Linienzüge an Kreuzungen zu längeren Strichen verbinden, kurze Ausläufer entfernen. */
export function joinPaths(paths, minLen) {
  let ps = paths.filter((p) => p.length >= 1);
  const touchesOther = (p) => [p[0], p[p.length - 1]].some(([x, y]) =>
    ps.some((q) => q !== p && q.length >= minLen && q.some(([a, b]) => Math.abs(a - x) <= 2 && Math.abs(b - y) <= 2)));
  ps = ps.filter((p) => p.length >= minLen || !touchesOther(p));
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
      if (i === j || ps[i].length < 2 || ps[j].length < 2) continue;
      for (const [ri, rj] of [[false, false], [true, false], [false, true]]) {
        const a = ri ? [...ps[i]].reverse() : ps[i], b = rj ? [...ps[j]].reverse() : ps[j];
        const ea = a[a.length - 1], sb = b[0];
        if (Math.hypot(ea[0] - sb[0], ea[1] - sb[1]) > 3) continue;
        const da = dir(a, true), db = dir(b, false);
        const cos = -(da[0] * db[0] + da[1] * db[1]);
        if (cos >= 0.5 && (!best || cos > best.cos)) best = { i, j, a, b, cos };
      }
    }
    if (best) {
      ps[best.i] = [...best.a, ...best.b.slice(1)];
      ps.splice(best.j, 1);
      merged = true;
    }
  }
  return ps;
}

export function smoothAndSimplify(p, eps = 0.6) {
  if (p.length < 3) return p;
  const sm = p.map((pt, i) => {
    if (i === 0 || i === p.length - 1) return pt;
    const a = p[i - 1], c = p[i + 1];
    return [(a[0] + 2 * pt[0] + c[0]) / 4, (a[1] + 2 * pt[1] + c[1]) / 4];
  });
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

/**
 * Punkte entlang einer glatten Kurve (Catmull-Rom) dicht nachfüllen, Abstand höchstens `step`.
 * Stift-Apps zeichnen ihre Striche als Abfolge von Stempeln an den Stiftpunkten; liegen die
 * Punkte weit auseinander, entstehen gepunktete Linien.
 */
export function densify(pts, step) {
  if (pts.length < 2) return pts;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const pt = [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
      for (let j = 2; j < p1.length; j++) pt.push(p1[j] + (p2[j] - p1[j]) * t); // z. B. Druck
      out.push(pt);
    }
  }
  return out;
}

/**
 * Binärmaske → Linienzüge in Maskenpixeln plus Strichbreite (Pixel).
 * @returns {{ paths: number[][][], width: number } | null}
 */
export function maskToPaths(m, W, H) {
  let count = 0;
  for (let i = 0; i < m.length; i++) count += m[i];
  if (count < 4) return null;
  const dist = distance(m, W, H);
  const sk = thin(m, W, H);
  const widths = [];
  for (let i = 0; i < sk.length; i++) if (sk[i]) widths.push(dist[i] * 2);
  widths.sort((a, b) => a - b);
  const width = Math.max(1.5, widths[Math.floor(widths.length / 2)] || 2);
  let paths = joinPaths(trace(sk, W, H), Math.max(3, width * 1.2));
  if (!paths.length) {
    let sx = 0, sy = 0;
    for (let i = 0; i < m.length; i++) if (m[i]) { sx += i % W; sy += Math.floor(i / W); }
    paths = [[[sx / count, sy / count]]];
  }
  return { paths: paths.map((p) => densify(smoothAndSimplify(p), 1.2)), width };
}
