// Schreibschrift: drei Formen pro Kleinbuchstabe, Hilfsbuchstaben, Ausschneiden, Anfangs-/Endpunkte.
//
// Formen (Schlüssel in state.glyphs: „cur:<Zeichen>:<Form>“):
//   n  Normal          Anschluss unten, geschrieben zwischen „u_u“
//   o  Anschluss oben  nach o, v, w, b, ö, geschrieben zwischen „o_o“
//   s  Wortanfang      ohne Eingangsbogen, geschrieben vor „_u“
//
// Der Zeichenkasten ist im Schreibschrift-Modus CURSIVE_ASPECT-mal so breit wie hoch.
// Koordinaten wie im normalen Zeichenkasten: Höhe PAD.size (300), Grundlinie bei 204.
import { PAD, normalizeStrokes, drawStroke } from './glyph.js';

export const CURSIVE_CHARS = Array.from('abcdefghijklmnopqrstuvwxyzäöüß');
export const TOP_EXIT = new Set(Array.from('ovwbrö'));
export const FORMS = ['n', 'o', 's'];
export const FORM_LABEL = { n: 'Normal', o: 'Anschluss oben', s: 'Wortanfang' };
export const FORM_GUIDE = { n: 'u_u', o: 'o_o', s: '_u' };
export const CURSIVE_ASPECT = 2.2;
export const PAD_W = PAD.size * CURSIVE_ASPECT; // 660

const S = PAD.size;
const BASE = PAD.baseline * S; // 204
const XH = PAD.xheight * S; // 132
const MID = (BASE + XH) / 2; // 168

/** Anschlusspunkte: Ende des linken Hilfsbuchstabens, Anfang des rechten. */
export const JOIN = {
  n: { left: [150, MID], right: [510, MID] },
  o: { left: [150, XH + 2], right: [510, MID] },
  s: { left: null, right: [510, MID] },
};

/**
 * Anschlusspunkte je Buchstabe: Buchstaben, die oben enden (o, v, w, b, ö), werden auch oben
 * aufgenommen; ihr Ausgang führt waagerecht auf x-Höhe in den nächsten Buchstaben (Top-Join).
 */
export function joinFor(form, ch) {
  const j = JOIN[form];
  return TOP_EXIT.has(ch) ? { left: j.left, right: [510, XH + 2], top: true } : j;
}

/**
 * Buchstabenpaare, die als zusammenhängende Einheit gezeichnet werden (Schlüssel „cur:<paar>:n“).
 * Beim Schreiben ersetzen sie die einzeln zusammengesetzten Buchstaben (längstes Paar zuerst).
 */
export const CLUSTERS = ['sch', 'ch', 'ck', 'ei', 'ie', 'au', 'en', 'er', 'st', 'ss', 'll', 'tt'];
/** Ganze Wörter: breiter Kasten, Schlüssel „word:<wort>“; werden 1:1 übernommen. */
export const WORD_ASPECT = 3.6;
/** Paare in Druckschrift: eigener Kasten ohne Hilfsbuchstaben, Schlüssel „pair:<paar>“. */
export const PRINT_PAIR_ASPECT = 1.8;
export const pairKey = (p) => `pair:${p}`;
export const wordKey = (w) => `word:${w}`;
export const isWordKey = (k) => k.startsWith('word:');
export const WORD_SUGGESTIONS = ['und', 'die', 'der', 'das', 'ist', 'ich', 'nicht', 'ein', 'eine', 'mit', 'auf', 'sich', 'auch', 'wir', 'sie', 'zu', 'den', 'dem', 'von', 'für'];

export const key = (ch, form) => `cur:${ch}:${form}`;
export const isCursiveKey = (k) => k.startsWith('cur:');
export const parseKey = (k) => { const [, ch, form] = k.split(':'); return { ch, form }; };
export const isCursiveChar = (ch) => CURSIVE_CHARS.includes(ch);

// ---- Hilfsbuchstaben als Strichzüge (Kasten-Koordinaten)
const arc = (cx, cy, rx, ry, a0, a1, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

function uShape(x0, withEntry, withExit, exitTo) {
  const pts = [];
  if (withEntry) pts.push([x0 - 22, MID + 6], [x0 - 10, XH + 18], [x0, XH]);
  else pts.push([x0, XH]);
  pts.push([x0 + 2, BASE - 18], ...arc(x0 + 16, BASE - 18, 14, 18, Math.PI, Math.PI * 0.05, 8).slice(1), [x0 + 31, XH]);
  pts.push([x0 + 32, BASE - 8], [x0 + 38, BASE]);
  if (withExit) pts.push([x0 + 60, BASE - 6], [exitTo[0] - 30, MID + 16], exitTo);
  return pts;
}

function oShape(x0, entryFrom, exitTo) {
  const pts = [];
  if (entryFrom) pts.push(entryFrom, [x0 - 8, XH + 14], [x0 + 6, XH + 2]);
  pts.push(...arc(x0 + 20, (XH + BASE) / 2, 20, (BASE - XH) / 2, -Math.PI / 2, -Math.PI / 2 - Math.PI * 2, 24));
  if (exitTo) pts.push([x0 + 24, XH + 6], [x0 + 40, XH + 4], [exitTo[0] - 40, XH + 2], exitTo);
  return pts;
}

/** Hilfsbuchstaben (blass) für eine Form, als Liste von Strichzügen. */
export function guideStrokes(form, ch = 'a') {
  const j = joinFor(form, ch);
  // Rechter Hilfsbuchstabe: Eingang unten (normal) oder waagerecht oben (nach o, v, w, b, ö)
  const right = form === 'o' && !j.top
    ? oShape(565, j.right, null)
    : j.top
      ? [j.right, [540, XH + 2], ...uShape(560, false, false, null)]
      : uShape(560, true, false, null).map((p, i) => (i === 0 ? j.right : p));
  if (form === 'n') return [uShape(40, true, true, j.left), right];
  if (form === 'o') return [oShape(50, null, j.left), right];
  return [right];
}

/** Hilfslinien + Hilfsbuchstaben + Anschlusspunkte zeichnen (ctx in Kasten-Koordinaten). */
export function drawCursiveGuides(ctx, form, { guide = '#9aa7b8', base = '#2f6fde', width = PAD_W, height = S } = {}, ch = 'a') {
  const sy = height / S, sx = width / PAD_W;
  ctx.save();
  ctx.scale(sx, sy);
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 6]);
  ctx.strokeStyle = guide;
  for (const f of [PAD.ascender, PAD.xheight, PAD.descender]) {
    ctx.beginPath(); ctx.moveTo(0, f * S); ctx.lineTo(PAD_W, f * S); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = base;
  ctx.beginPath(); ctx.moveTo(0, BASE); ctx.lineTo(PAD_W, BASE); ctx.stroke();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = guide;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const pts of guideStrokes(form, ch)) drawStroke(ctx, { width: 5, points: pts.map(([x, y]) => [x, y, 0.5]) }, 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = base;
  const jj = joinFor(form, ch);
  for (const p of [jj.left, jj.right]) {
    if (!p) continue;
    ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---- Ausschneiden und Anschlusspunkte bestimmen

/**
 * Gezeichnete Striche (Kasten-Koordinaten) → Schreibschrift-Variante.
 * Was in die Hilfsbuchstaben hineinragt, wird abgeschnitten. Gespeichert werden zusätzlich
 * entry/exit: { s: Strich, end: 0 = Anfang | 1 = Ende, pt: [x, y] } (normalisiert).
 */
export function finalizeCursive(strokes, form, ch = 'a') {
  const j = joinFor(form, ch);
  const lo = j.left ? j.left[0] - 6 : -Infinity;
  const hi = j.right[0] + 6;
  const cut = [];
  for (const st of strokes) {
    let cur = [];
    for (const p of st.points) {
      if (p[0] >= lo && p[0] <= hi) cur.push(p);
      else if (cur.length) { cut.push({ width: st.width, points: cur }); cur = []; }
    }
    if (cur.length) cut.push({ width: st.width, points: cur });
  }
  let kept = cut.filter((st) => st.points.length >= 2 || cut.length === 1);
  if (!kept.length) return null;
  // Teilstücke (z. B. aus dem Scan) zu einem durchgehenden Zug verbinden
  kept = chainStrokes(kept, j.left ?? [-1e4, MID]);

  // Anschlusspunkte (Kasten-Koordinaten): Strichenden, die den Punkten am nächsten liegen
  const ends = [];
  kept.forEach((st, i) => {
    if (st.points.length < 2) return;
    ends.push({ s: i, end: 0, pt: st.points[0] });
    ends.push({ s: i, end: 1, pt: st.points[st.points.length - 1] });
  });
  if (!ends.length) return normalizeStrokes(kept);
  const nearest = (target, exclude) => ends
    .filter((e) => !(exclude && e.s === exclude.s && e.end === exclude.end))
    .reduce((best, e) => {
      const d = Math.hypot(e.pt[0] - target[0], e.pt[1] - target[1]);
      return !best || d < best.d ? { ...e, d } : best;
    }, null);
  const entry = nearest(j.left ?? [-1e4, MID]);
  const exit = nearest(j.right, entry);

  // Zu lange Anschlussbögen kürzen (nur den Bogen, nicht den Buchstaben)
  const [bodyL, bodyR] = bodyRange(kept);
  if (j.left) trimBow(kept[entry.s], entry.end, (x) => x >= bodyL - MAX_BOW_X);
  trimBow(kept[exit.s], exit.end, (x) => x <= bodyR + MAX_BOW_X);

  const v = normalizeStrokes(kept);
  const endPt = ({ s, end }) => { const pts = v.strokes[s].points; return (end === 0 ? pts[0] : pts[pts.length - 1]).slice(0, 2); };
  v.entry = { s: entry.s, end: entry.end, pt: endPt(entry) };
  v.exit = { s: exit.s, end: exit.end, pt: endPt(exit) };
  v.cursive = form;
  return v;
}

const CHAIN_TOL = 10; // Kasten-Einheiten: so nah müssen Teilstücke aneinander liegen

/**
 * Teilstücke zu einem Zug verbinden: am Anfangspunkt beginnen, dann immer das Stück anhängen,
 * das direkt anschließt und die Schreibrichtung am besten fortsetzt. Krümel an Kreuzungen fallen weg.
 */
function chainStrokes(strokes, startTarget) {
  const near = (a, b, d) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= d;
  // Krümel (sehr kurze Stücke direkt an anderen Strichen) entfernen
  let pool = strokes.filter((st) => st.points.length > 3 ||
    !st.points.every((p) => strokes.some((o) => o !== st && o.points.length > 3 && o.points.some((q) => near(p, q, 6)))));
  const long = pool.filter((st) => st.points.length >= 2);
  if (long.length < 2) return pool;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // Startstück: Ende, das dem Anfangspunkt am nächsten liegt
  let best = null;
  for (const st of long) for (const end of [0, 1]) {
    const p = end ? st.points[st.points.length - 1] : st.points[0];
    const d = dist(p, startTarget);
    if (!best || d < best.d) best = { st, end, d };
  }
  let chain = best.end ? [...best.st.points].reverse() : [...best.st.points];
  let rest = pool.filter((st) => st !== best.st);
  const width = best.st.width;
  for (;;) {
    const e = chain[chain.length - 1], b = chain[Math.max(0, chain.length - 5)];
    const dl = dist(b, e) || 1, dir = [(e[0] - b[0]) / dl, (e[1] - b[1]) / dl];
    let pick = null;
    for (const st of rest) {
      if (st.points.length < 2) continue;
      for (const end of [0, 1]) {
        const pts = end ? [...st.points].reverse() : st.points;
        const d = dist(e, pts[0]);
        if (d > CHAIN_TOL) continue;
        const f = pts[Math.min(pts.length - 1, 4)], fl = dist(pts[0], f) || 1;
        const cos = (dir[0] * (f[0] - pts[0][0]) + dir[1] * (f[1] - pts[0][1])) / fl;
        const score = d - 8 * cos;
        if (!pick || score < pick.score) pick = { st, pts, score };
      }
    }
    if (!pick) break;
    chain = [...chain, ...pick.pts.slice(1)];
    rest = rest.filter((st) => st !== pick.st);
  }
  return [{ width, points: chain }, ...rest];
}

/**
 * Skelett-Teilstücke (aus dem Scan) zu einem Zug vom Anfangs- zum Endpunkt verbinden.
 * Die Teilstücke bilden ein Netz; der Zug läuft per Tiefensuche durch alle Äste und kehrt aus
 * Sackgassen auf derselben Linie zurück (wie beim echten Schreiben, z. B. „n“: hoch und wieder
 * runter). Der Ast zum Endpunkt kommt zuletzt, damit der Zug dort endet.
 */
export function walkSkeleton(paths, startTarget, endTarget, tol = 13) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const nodes = [];
  const nodeOf = (pt) => {
    let n = nodes.find((q) => dist(q, pt) <= tol);
    if (!n) { n = [pt[0], pt[1]]; n.edges = []; nodes.push(n); }
    return n;
  };
  const edges = [];
  const singles = [];
  for (const p of paths) {
    if (p.length < 2) { singles.push(p); continue; }
    const e = { pts: p, a: nodeOf(p[0]), b: nodeOf(p[p.length - 1]), used: false };
    e.a.edges.push(e); e.b.edges.push(e);
    edges.push(e);
  }
  if (!edges.length) return paths;
  const comp = (start) => {
    const seen = new Set([start]), stack = [start];
    while (stack.length) for (const e of stack.pop().edges) for (const n of [e.a, e.b]) if (!seen.has(n)) { seen.add(n); stack.push(n); }
    return seen;
  };
  const nearest = (target, set) => [...set].reduce((b, n) => (!b || dist(n, target) < dist(b, target) ? n : b), null);

  // Lücken im Skelett schließen: getrennte größere Teile über ihre nächstgelegenen Enden verbinden
  // (an Kreuzungen fehlen oft kurze Stücke). Kleine Teile wie i-Punkte bleiben eigenständig.
  const lengthOf = (set) => edges.filter((e) => set.has(e.a)).reduce((sum, e) => {
    let l = 0; for (let i = 1; i < e.pts.length; i++) l += dist(e.pts[i - 1], e.pts[i]); return sum + l;
  }, 0);
  const linkTol = Math.max(70, tol * 3);
  for (let guard = 0; guard < 40; guard++) {
    const comps = [];
    const seen = new Set();
    for (const n of nodes) if (!seen.has(n)) { const c = comp(n); c.forEach((x) => seen.add(x)); comps.push(c); }
    const big = comps.filter((c) => lengthOf(c) > 0.09 * S);
    let best = null;
    for (let i = 0; i < big.length; i++) for (let k = i + 1; k < big.length; k++) {
      for (const a of big[i]) for (const b of big[k]) {
        const d = dist(a, b);
        if (d <= linkTol && (!best || d < best.d)) best = { a, b, d };
      }
    }
    if (!best) break;
    const e = { pts: [[best.a[0], best.a[1], 0.5], [best.b[0], best.b[1], 0.5]], a: best.a, b: best.b, used: false };
    best.a.edges.push(e); best.b.edges.push(e); edges.push(e);
  }
  const out = [];
  let remaining = new Set(nodes);
  let first = true;
  while (remaining.size) {
    // Hauptzug: Komponente am Anfangspunkt; danach weitere Komponenten (i-Punkt, t-Strich …)
    const start = first ? nearest(startTarget, remaining) : [...remaining][0];
    const nodesC = comp(start);
    for (const n of nodesC) remaining.delete(n);
    const end = first ? nearest(endTarget, nodesC) : null;
    first = false;
    // Weg zum Endpunkt (Breitensuche), dessen Kanten zuletzt gegangen werden
    const spine = new Set();
    if (end && end !== start) {
      const prev = new Map([[start, null]]), q = [start];
      while (q.length) {
        const n = q.shift();
        if (n === end) break;
        for (const e of n.edges) { const m = e.a === n ? e.b : e.a; if (!prev.has(m)) { prev.set(m, e); q.push(m); } }
      }
      for (let n = end; prev.get(n); ) { const e = prev.get(n); spine.add(e); n = e.a === n ? e.b : e.a; }
    }
    const walk = [];
    const add = (pts) => { for (const p of walk.length ? pts.slice(1) : pts) walk.push(p); };
    // Hauptzug geht die Route zum Endpunkt; Abstecher (Äste, Schleifen) kehren immer zurück
    // und benutzen die Route selbst nie, sonst endet der Zug an der falschen Stelle.
    const visit = (n, main) => {
      const order = [...n.edges].sort((x, y) => (spine.has(x) ? 1 : 0) - (spine.has(y) ? 1 : 0));
      for (const e of order) {
        if (e.used) continue;
        const isSpine = spine.has(e);
        if (isSpine && !main) continue;
        e.used = true;
        const forward = e.a === n;
        const pts = forward ? e.pts : [...e.pts].reverse();
        add(pts);
        const m = forward ? e.b : e.a;
        if (isSpine) { visit(m, true); return; }
        visit(m, false);
        add([...pts].reverse()); // zurück zum Ausgangspunkt
      }
    };
    visit(start, true);
    if (walk.length) out.push(walk);
  }
  return [...out, ...singles];
}

const MAX_BOW_X = 0.13 * S; // höchstens so weit reicht ein Bogen über den Buchstaben hinaus

/**
 * Waagerechter Bereich des eigentlichen Buchstabens: Spalten, in denen die Tinte senkrecht weit
 * ausgreift. Anschlussbögen verlaufen flach und zählen nicht dazu.
 */
function bodyRange(strokes) {
  const bin = 4, span = new Map();
  for (const st of strokes) for (const [x, y] of st.points) {
    const b = Math.floor(x / bin);
    const e = span.get(b) ?? [y, y];
    span.set(b, [Math.min(e[0], y), Math.max(e[1], y)]);
  }
  const tall = [...span].filter(([, [lo, hi]]) => hi - lo > 0.12 * S).map(([b]) => b);
  if (!tall.length) return [-Infinity, Infinity];
  return [Math.min(...tall) * bin, (Math.max(...tall) + 1) * bin];
}

/** Entfernt Punkte am Anschlussende, solange sie außerhalb von `keep` liegen. */
function trimBow(st, end, keep) {
  const pts = end === 0 ? st.points : [...st.points].reverse();
  let k = 0;
  while (k < pts.length - 2 && !keep(pts[k][0])) k++;
  if (!k) return;
  const kept = pts.slice(k);
  st.points = end === 0 ? kept : kept.reverse();
}

/** Form für einen Buchstaben je nach Vorgänger im Wort. */
export function formFor(ch, prevCh) {
  if (!prevCh || !isCursiveChar(prevCh)) return 's';
  return TOP_EXIT.has(prevCh) ? 'o' : 'n';
}
