// Verbindungslogik der Schreibschrift (Ligaturen zwischen Buchstabe N und N+1).
// Die eingegebenen Buchstaben bleiben unverändert; berechnet werden nur
//  • Ausstiegs-/Einstiegstyp (Grundlinie, x-Höhe, Unterlängen-Schleife / oben, Oberlänge, Oval),
//  • der Abstand (Kerning) je nach Verbindungstyp,
//  • ob der Stift abgesetzt wird (nach Großbuchstaben, s, x, z),
//  • die Übergangskurve als kubische Bézierkurve mit tangentialem Anschluss (G1).

// ---------------------------------------------------------------- Kategorien
const TOP_EXITS = new Set(Array.from('borvwö'));
const LOOP_EXITS = new Set(Array.from('gjyz'));
const TOP_ENTRIES = new Set(Array.from('ijmnprsuvwxyü'));
const ASC_ENTRIES = new Set(Array.from('bfhklt'));
const OVAL_ENTRIES = new Set(Array.from('acdgoqäö'));
const PEN_LIFT = new Set(Array.from('sxzß'));

/** 'top' | 'loop' | 'base' */
export const exitType = (ch) => (TOP_EXITS.has(ch) ? 'top' : LOOP_EXITS.has(ch) ? 'loop' : 'base');
/** 'oval' | 'asc' | 'top' | 'base' */
export const entryType = (ch) => (OVAL_ENTRIES.has(ch) ? 'oval' : ASC_ENTRIES.has(ch) ? 'asc' : TOP_ENTRIES.has(ch) ? 'top' : 'base');
/** Nach diesem Zeichen wird der Stift abgesetzt (Großbuchstaben, s, x, z). */
export const liftsAfter = (ch) => !!ch && (PEN_LIFT.has(ch) || (ch !== ch.toLowerCase() && ch === ch.toUpperCase()));

/**
 * Abstandsfaktor relativ zum Grund-Anschlussabstand. Referenz ist Grundlinie → Oberlänge (e-l, a-l);
 * Verbindungen oben (o-n, w-o, v-e) und in Ovale sind ca. 25 % kompakter.
 */
export function gapFactor(exitT, entryT) {
  if (exitT === 'top' || entryT === 'oval') return 0.75;
  if (entryT === 'asc') return 1;
  return 0.9;
}

// ---------------------------------------------------------------- Oval-Einstieg
const ovalCache = new WeakMap();

/**
 * Für Buchstaben mit Oval (a, c, d, g, o, q): Umkehrpunkt oben rechts (ca. 1–2 Uhr) im Einstiegsstrich.
 * Der Anlauf davor wird beim Verbinden durch die Übergangskurve ersetzt, die dort weich umkehrt.
 * @returns {{ cut: number, pt: number[], left: number } | null}  cut = Anzahl Punkte des Anlaufs
 */
export function ovalEntry(v) {
  if (!v?.entry) return null;
  if (ovalCache.has(v)) return ovalCache.get(v);
  const { s, end } = v.entry;
  const pts = end === 0 ? v.strokes[s].points : [...v.strokes[s].points].reverse();
  let res = null;
  let best = 0;
  const limit = Math.floor(pts.length * 0.7);
  for (let i = 1; i < limit; i++) {
    if (pts[i][0] > pts[best][0]) best = i;
    // deutliche Bewegung nach links nach dem bisher rechtesten Punkt = Umkehr in das Oval
    else if (pts[best][0] - pts[i][0] > 0.025) break;
  }
  const c = pts[best];
  if (best > 1 && c[0] - pts[0][0] > 0.02 && c[1] < -0.1) {
    let left = Infinity;
    for (let i = best; i < pts.length; i++) left = Math.min(left, pts[i][0]);
    v.strokes.forEach((st, j) => { if (j !== s) for (const [x] of st.points) left = Math.min(left, x); });
    res = { cut: best, pt: c.slice(0, 2), left };
  }
  ovalCache.set(v, res);
  return res;
}

// ---------------------------------------------------------------- Übergangskurve
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
const norm = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l]; };

/** Richtung am Strichende, gemessen über eine Mindeststrecke (robust gegen Zittern). */
function tangentAt(points, atEnd, minDist) {
  const n = points.length;
  const p = atEnd ? points[n - 1] : points[0];
  for (let i = 1; i < n; i++) {
    const q = atEnd ? points[n - 1 - i] : points[i];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) >= minDist || i === n - 1) {
      return norm(atEnd ? sub(p, q) : sub(q, p));
    }
  }
  return [1, 0];
}

/**
 * Punkte der Verbindung von Strich `a` (Ende) zu Strich `b` (Anfang), ohne die Endpunkte selbst.
 * opts: { exitT, entryT, cusp (Oval-Umkehrpunkt), emPx (Pixel pro em), step (Punktabstand) }
 * Die Kontrollpunkte liegen exakt auf der Verlängerung der Richtungsvektoren (G1-stetig);
 * angepasst wird nur ihre Länge. Einzige gewollte Ecke: der Umkehrpunkt beim Oval-Einstieg.
 */
export function ligature(a, b, { exitT = 'base', entryT = 'base', cusp = false, emPx = 40, step = 1 } = {}) {
  const p = a.points[a.points.length - 1], q = b.points[0];
  const pq = sub(q, p);
  const d = len(pq);
  if (d < 1e-6) return [];
  const minDist = emPx * 0.03;
  const t1 = tangentAt(a.points, true, minDist);
  let t2 = tangentAt(b.points, false, minDist);
  if (cusp) {
    // Oval: von unten links (oder bei Top-Exit waagerecht) in die obere rechte Rundung, dort umkehren
    t2 = exitT === 'top' ? norm([1, 0.12]) : norm([0.6 * pq[0] / d + 0.4 * 0.3, 0.6 * pq[1] / d - 0.4 * 0.95]);
  }
  const dir = [pq[0] / d, pq[1] / d];
  let L1 = d * (exitT === 'loop' ? 0.5 : 0.38);
  let L2 = d * (entryT === 'asc' ? 0.45 : 0.38);
  // Tangente zeigt vom Ziel weg (z. B. verirrtes Strichende): kurz halten, damit keine Schlinge entsteht
  if (t1[0] * dir[0] + t1[1] * dir[1] < 0) L1 = d * 0.12;
  if (t2[0] * dir[0] + t2[1] * dir[1] < 0) L2 = d * 0.12;
  if (exitT === 'top') {
    // auf x-Höhe bleiben: höchstens leicht durchhängen, nie zur Grundlinie abfallen
    const floor = Math.max(p[1], q[1]) + emPx * 0.03; // y wächst nach unten
    if (t1[1] > 0) L1 = Math.max(d * 0.08, Math.min(L1, (floor - p[1]) / t1[1]));
    if (t2[1] < 0) L2 = Math.max(d * 0.08, Math.min(L2, (floor - q[1]) / -t2[1]));
  }
  const c1 = [p[0] + t1[0] * L1, p[1] + t1[1] * L1];
  const c2 = [q[0] - t2[0] * L2, q[1] - t2[1] * L2];
  const n = Math.max(2, Math.ceil((d + L1 * 0.3 + L2 * 0.3) / step));
  const out = [];
  for (let i = 1; i < n; i++) {
    const t = i / n, u = 1 - t;
    out.push([
      u * u * u * p[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * q[0],
      u * u * u * p[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * q[1],
      (p[2] ?? 0.5) * u + (q[2] ?? 0.5) * t,
    ]);
  }
  return out;
}
