// Text → Seiten. Zwei Schritte:
//  1. layoutDocument(): berechnet in Millimetern, wo welches Zeichen landet.
//  2. paintPage(): malt eine Seite in beliebiger Auflösung (Vorschau, PNG, PDF).
// Durch die Trennung lassen sich später z. B. Vektor-PDF oder SVG-Export ergänzen.
import { PAGE_FORMATS } from './settings.js';
import { mulberry32, centered } from './random.js';
import { drawStroke, tinted } from './glyph.js';
import { measureHandwriting, normalizeGlyph } from './naturalize.js';
import { isCursiveChar, formFor, key as cursiveKey, CLUSTERS, wordKey, isWordKey, pairKey } from './cursive.js';
import { prepareVariant, fallbackGlyph, typicalPenWidth } from './glyph-prep.js';
import { exitType, entryType, liftsAfter, gapFactor, ovalEntry, ligature } from './ligature.js';
import { inkProfile, kernOffset, chooseVariant, collisionShift, PRINT_JOIN_PAIRS } from './spacing.js';

/** Ersatzzeichen aus der Systemschrift (Schlüssel „__fb:<Zeichen>“), vom Layout befüllt. */
const synthGlyphs = new Map();
/** Variante eines platzierten Zeichens, fürs Schreiben aufbereitet. */
export function variantFor(glyphs, it) {
  if (it.char.startsWith('__fb:')) return synthGlyphs.get(it.char);
  return prepareVariant(glyphs[it.char]?.[it.variant], it.char);
}

export const FALLBACK_FONT = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
const FALLBACK_SCALE = 0.5; // Schriftgröße der Ersatzschrift relativ zu em

const measureCtx = document.createElement('canvas').getContext('2d');
const fallbackCache = new Map();
function fallbackAdvance(ch) {
  if (!fallbackCache.has(ch)) {
    measureCtx.font = `100px ${FALLBACK_FONT}`;
    fallbackCache.set(ch, (measureCtx.measureText(ch).width / 100) * FALLBACK_SCALE);
  }
  return fallbackCache.get(ch);
}

/**
 * Aus selbst geschriebenen Wörtern lernen, wie eng du im Fluss schreibst: Wort einmal aus
 * Einzelbuchstaben setzen und mit dem echten Wort vergleichen. Die Größe wird vorher angeglichen
 * (Wörter schreibt man oft größer als einzelne Buchstaben).
 * @returns {{ gap: number, ratio: number }} gap = Korrektur je Verbindung (em),
 *          ratio = echte / zusammengesetzte Breite (< 1: Buchstaben im Wort schmaler)
 */
const learnCache = new WeakMap();
const NONE = { gap: 0, ratio: 1 };
export function learnedGap(glyphs, s) {
  const cursive = s.script === 'cursive';
  const has = (c) => (cursive ? isCursiveChar(c) && (glyphs[cursiveKey(c, 'n')]?.length || glyphs[cursiveKey(c, 's')]?.length) : glyphs[c]?.length);
  const words = Object.keys(glyphs).filter(isWordKey).map((k) => k.slice(5))
    .filter((w) => w.length >= 2 && Array.from(w).every(has));
  if (!words.length) return NONE;
  const sig = `${s.script}|${words.join(',')}|${s.letterSpacing}|${s.normalize}|${Object.values(glyphs).reduce((n, v) => n + v.length, 0)}`;
  const hit = learnCache.get(glyphs);
  if (hit?.busy) return NONE;
  if (hit && hit.sig === sig) return hit.val;
  learnCache.set(glyphs, { busy: true });
  const extent = (strokes, scale) => {
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const st of strokes) for (const [x, y] of st.points) {
      const w = st.width / 2;
      l = Math.min(l, x - w); r = Math.max(r, x + w); t = Math.min(t, y); b = Math.max(b, y);
    }
    return { w: (r - l) / scale, h: (b - t) / scale };
  };
  const gaps = [], ratios = [];
  for (const w of words) {
    const doc = layoutDocument(w, glyphs, {
      ...s, __plain: true, letterSize: 10, messiness: 0, shapeJitter: 0, baselineWave: 0, lineDrift: 0,
      marginJitter: 0, marginLeft: 10, marginRight: 10, pageFormat: 'a4', variation: 0, mistakes: 0, normalize: s.normalize,
    });
    const n = doc.pages[0].items.filter((i) => i.type === 'glyph').length;
    if (n < 2) continue;
    const made = extent(pageStrokeList(doc.pages[0], glyphs, 1), 10); // in em (Schriftgröße 10 mm, 1 px/mm)
    for (const v of glyphs[wordKey(w)]) {
      const real = extent(v.strokes, 1);
      const size = real.h > 0.05 && made.h > 0.05 ? real.h / made.h : 1; // Größe angleichen
      const rw = real.w / Math.max(0.6, Math.min(1.6, size));
      gaps.push((rw - made.w) / (n - 1));
      ratios.push(rw / made.w);
    }
  }
  const med = (a) => { const v = [...a].sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : 0; };
  const val = gaps.length ? { gap: Math.max(-0.06, Math.min(0.12, med(gaps))), ratio: med(ratios) || 1 } : NONE;
  learnCache.set(glyphs, { sig, val });
  return val;
}

/**
 * @returns {{ format, pages: { items: Item[] }[], missing: string[] }}
 * Item = { type: 'glyph'|'fallback', char, variant?, adv, x, y, rot, scale, em,
 *          ns, dy (Angleichung), xs, shear (Formvariation) }   (x/y in mm, y = Grundlinie)
 */
export function layoutDocument(text, glyphs, s) {
  const rnd = mulberry32(s.seed);
  const n = () => centered(rnd);
  const format = PAGE_FORMATS[s.pageFormat] ?? PAGE_FORMATS.a4;
  const em = s.letterSize;
  const mess = s.messiness;
  const maxX = format.w - s.marginRight;
  const lineSpacing = Math.max(s.lineSpacing, 3);

  const pages = [];
  const missing = new Set();
  const lastVariant = {};
  const metrics = measureHandwriting(glyphs);
  const strength = s.normalize ?? 0;
  const shapeJ = s.shapeJitter ?? 0;
  const wave = s.baselineWave ?? 0;
  let page = null;
  let lineIdx = 0, x = 0, y = 0, lineStartX = 0, slope = 0, atLineStart = true;
  let marginDrift = 0, wavePhase = 0, wavePeriod = 80, wavePhase2 = 0, wavePeriod2 = 25;
  // Samsung-Notes-Linien: Schrift mittig zwischen die Linien setzen statt auf die untere Linie
  let lineLift = 0;
  if (s.paper === 'samsung-lined') {
    const m0 = measureHandwriting(glyphs);
    const xh = m0.xHeight > 0 ? m0.xHeight : 0.24, asc = m0.ascender > 0 ? m0.ascender : 0.48;
    lineLift = (lineSpacing - ((xh + asc) / 2) * em) / 2;
    lineLift = Math.max(0, Math.min(lineLift, lineSpacing - asc * em - 0.4, lineSpacing * 0.4));
  }

  function newPage() {
    page = { items: [] };
    pages.push(page);
    lineIdx = 0;
  }
  function newLine() {
    if (!page || s.marginTop + lineIdx * lineSpacing > format.h - s.marginBottom) newPage();
    y = s.marginTop + lineIdx * lineSpacing - lineLift;
    lineIdx++;
    // Rand driftet langsam statt von Zeile zu Zeile zu springen
    marginDrift = Math.max(-1, Math.min(1, marginDrift * 0.7 + n() * 0.5));
    lineStartX = s.marginLeft + marginDrift * s.marginJitter;
    x = lineStartX;
    // Zeile driftet leicht schräg: Betrag ~ lineDrift × (0,1°…0,3°), Richtung zufällig
    slope = (rnd() < 0.5 ? -1 : 1) * s.lineDrift * 0.0017 * (1 + rnd() * 2);
    wavePhase = rnd() * Math.PI * 2;
    wavePeriod = 60 + rnd() * 70; // mm
    wavePhase2 = rnd() * Math.PI * 2;
    wavePeriod2 = 18 + rnd() * 16; // mm
    atLineStart = true;
  }
  const penW = typicalPenWidth(glyphs);
  const learned = !s.__plain ? learnedGap(glyphs, s) : NONE;
  const squeeze = s.script !== 'cursive' && learned.ratio < 1 ? Math.max(0.9, 1 - (1 - learned.ratio) * 0.4) : 1;
  // Organisches Rauschen: sanfte, je Buchstabe andere Verformung (keine exakten Klone)
  // Organisches Rauschen: zwei Frequenzen (fein + großflächig), je Vorkommen anders. So sieht auch
  // eine wiederverwendete Variante nie exakt gleich aus. Dazu leicht unterschiedliche Strichenden.
  const wobble = () => ({
    a: shapeJ * 0.0035 * (0.6 + rnd()), f: 9 + rnd() * 8, p1: rnd() * 6.3, p2: rnd() * 6.3,
    a2: shapeJ * 0.004 * (0.5 + rnd()), f2: 3 + rnd() * 3, p3: rnd() * 6.3, p4: rnd() * 6.3,
    ts: rnd(), te: rnd(),
  });
  function pick(ch, opts = {}) {
    const vars = glyphs[ch];
    if (!vars?.length) {
      missing.add(ch);
      // Ersatz aus einer Schreibschrift-Systemschrift als echte Striche (auch für Samsung/Notability)
      const fb = fallbackGlyph(ch, penW);
      if (fb && fb.strokes.length) {
        const key = `__fb:${ch}`;
        synthGlyphs.set(key, fb);
        const xs = 1 + n() * shapeJ * 0.03;
        return { type: 'glyph', char: key, variant: 0, adv: fb.adv * xs, ns: 1, dy: 0, xs, shear: n() * shapeJ * 0.02, ys: 1 + n() * shapeJ * 0.02, wob: wobble(), pv: fb };
      }
      return { type: 'fallback', char: ch, adv: fallbackAdvance(ch) };
    }
    // Zuletzt benutzte Varianten sperren, unähnliche bevorzugen
    const idx = chooseVariant(vars, (lastVariant[ch] ||= []), s.variation, rnd, !!opts.double);
    const v = prepareVariant(vars[idx], ch);
    const { ns, dy } = normalizeGlyph(ch, idx, metrics, strength);
    // Breite leicht variieren; Einzelbuchstaben (nicht ganze Wörter) im Fluss etwas schmaler
    const xs = (1 + n() * shapeJ * 0.03) * (v.cursive || isWordKey(ch) ? 1 : squeeze);
    const shear = n() * shapeJ * (v.cursive ? 0.015 : 0.035); // Neigung leicht variieren
    const ys = 1 + n() * shapeJ * 0.02; // Höhe leicht variieren
    const wob = wobble();
    // Wenige Varianten (< 4): jedes Vorkommen etwas stärker verformen, wirkt wie zusätzliche Varianten
    if (vars.length < 4) { wob.a *= 1.35; wob.a2 *= 1.5; }
    const g = { type: 'glyph', char: ch, variant: idx, adv: v.adv * ns * xs, ns, dy, xs, shear, ys, wob, pv: v };
    if (opts.double) {
      // Zweiter von zwei gleichen Buchstaben („nn“, „ee“): zusätzlich sichtbar anders geformt
      const sg = rnd() < 0.5 ? -1 : 1;
      g.ys *= 0.93 + rnd() * 0.04; g.xs *= 1.04 + rnd() * 0.04; g.adv *= 1.04;
      g.shear += sg * (0.035 + rnd() * 0.02);
      g.dRot = -sg * 0.02;
      g.wob.a *= 1.4; g.wob.a2 *= 1.6; g.wob.ts = (g.wob.ts + 0.5) % 1; g.wob.te = (g.wob.te + 0.5) % 1;
    }
    if (v.entry && v.exit) {
      g.cursive = true;
      g.entryX = v.entry.pt[0] * ns * xs;
      g.exitX = v.exit.pt[0] * ns * xs;
      g.v = v;
    }
    return g;
  }

  // Schreibschrift: Form je nach Vorgänger (Wortanfang / Anschluss oben / normal), sonst Druckschrift
  const cursiveOn = s.script === 'cursive';
  const useUnits = !s.__plain; // beim Lernen der Abstände nur Einzelbuchstaben
  // Gezeichnete Buchstabenpaare (längste zuerst): Schreibschrift „cur:ch:n“, Druckschrift „pair:ch“
  const unitKey = (u) => (cursiveOn ? cursiveKey(u, 'n') : pairKey(u));
  const clusters = useUnits ? CLUSTERS.filter((c) => glyphs[unitKey(c)]?.length).sort((a, b) => b.length - a.length) : [];
  function splitUnits(chars) {
    const out = [];
    for (let i = 0; i < chars.length;) {
      let u = null;
      if (isCursiveChar(chars[i])) u = clusters.find((c) => chars.slice(i, i + c.length).join('') === c) ?? null;
      out.push(u ?? chars[i]);
      i += u ? u.length : 1;
    }
    return out;
  }
  function pickInWord(ch, prevCh, opts) {
    if (cursiveOn && isCursiveChar(ch)) {
      const form = formFor(ch, prevCh);
      for (const f of form === 'n' ? ['n'] : [form, 'n']) {
        const k = cursiveKey(ch, f);
        if (glyphs[k]?.length) { const g = pick(k, opts); g.shown = ch; return g; }
      }
    }
    return pick(ch, opts);
  }
  function wordItems(word) {
    // Ganzes Wort selbst gezeichnet? Dann 1:1 übernehmen (Satzzeichen am Rand einzeln)
    if (useUnits) {
      const m = word.match(/^([^\p{L}]*)(\p{L}+)([^\p{L}]*)$/u);
      if (m && glyphs[wordKey(m[2])]?.length) {
        const w = pick(wordKey(m[2]));
        w.shown = m[2];
        const items = [...Array.from(m[1]).map((c) => pick(c)), w, ...Array.from(m[3]).map((c) => pick(c))];
        for (const g of items) { g.joinPrev = false; g.lift = false; delete g.v; }
        return items;
      }
    }
    const units = splitUnits(Array.from(word));
    const items = units.map((u, i) => {
      if (u.length > 1) { const g = pick(unitKey(u)); g.shown = u; return g; }
      return pickInWord(u, units[i - 1]?.slice(-1), { double: u === units[i - 1] });
    });
    // Druckschrift: typische Endungen (-en, -er, -ie, -el, -em) flacher und verschliffener
    const last = items[items.length - 1];
    const ending = units.slice(-2).join('').slice(-2);
    if (!cursiveOn && units.length >= 3 && last?.type === 'glyph' && !last.cursive && ['en', 'er', 'ie', 'el', 'em'].includes(ending)) {
      last.ys *= 0.92; last.xs *= 1.05; last.adv *= 1.05;
    }
    items.forEach((g, i) => {
      const prev = items[i - 1];
      const prevCh = units[i - 1]?.slice(-1), firstCh = units[i][0];
      // Druckschrift: Silben weich verbinden (nur wenn Strichende und -anfang nah beieinander liegen)
      g.pjoin = i > 0 && printJoin > 0 && g.type === 'glyph' && prev.type === 'glyph' && !g.cursive && !prev.cursive
        && /^\p{Ll}$/u.test(prevCh ?? '') && /^\p{Ll}$/u.test(firstCh)
        && (printJoin >= 2 || PRINT_JOIN_PAIRS.has(prevCh + firstCh));
      const both = i > 0 && !!g.cursive && !!prev.cursive;
      // Stift absetzen nach s, x, z (Großbuchstaben sind ohnehin nicht verbunden)
      g.lift = both && liftsAfter(prevCh);
      g.joinPrev = both && !g.lift;
      g.joinX = g.entryX;
      if (g.joinPrev) {
        const ex = exitType(prevCh), en = entryType(firstCh);
        g.exitT = ex; g.entryT = en;
        g.gapF = gapFactor(ex, en);
        // Oval-Einstieg: Anlauf wird durch die Verbindung ersetzt, Abstand zur linken Oval-Kante
        const ov = en === 'oval' ? ovalEntry(g.v) : null;
        if (ov) { g.cut = ov.cut; g.joinX = ov.left * g.ns * g.xs; }
      } else if (g.lift) {
        g.gapF = 0.7;
      }
      delete g.v;
    });
    return items;
  }
  // Kompaktes Kerning in Schreibschrift: kleiner Anschlussabstand, leicht variierend;
  // aus selbst geschriebenen Wörtern gelernt (Abstand zwischen den Buchstaben wie in echt)
  const joinGap = Math.max(0.05, 0.008 * em + s.letterSpacing * 0.3 + (cursiveOn ? learned.gap : 0) * em);
  let lastExit = 0;

  // Druckschrift: Abstand nach der Tinte (Tintenprofil) statt nach der Box
  const printJoin = s.printJoin ?? 1;
  // Abstand der Tinte: im Buchstabenkörper ein echter Zwischenraum, darüber/darunter darf es enger
  // werden. Der gelernte Wert (aus deinen Wörtern) ist in em und passt so zu jeder Schriftgröße.
  // Druckschrift: Schreibst du im Wort enger, werden die Buchstaben etwas schmaler (nicht die
  // Abstände kleiner – sonst verschmelzen „in“, „lt“); schreibst du weiter, wächst der Abstand.
  // Grundwert etwa eine Strichbreite (so eng schreibt man im Fluss, ohne dass Buchstaben verschmelzen)
  const gapBody = Math.max(penW * 0.9 * em, s.letterSpacing + penW * 0.9 * em + (!cursiveOn && learned.ratio >= 1 ? Math.max(0, learned.gap) * em : 0));
  const gapOuter = Math.max(0.012 * em, gapBody * 0.4);
  const profOf = (g) => (g.prof ||= g.pv ? inkProfile(g.pv, g) : null);
  /** Anfang des Buchstabens g hinter prev (mm), null = nach Box. */
  function kernAfter(prev, prevX, prevE, g, gE) {
    if (!prev || prev.type !== 'glyph' || g.type !== 'glyph') return null;
    const a = profOf(prev), b = profOf(g);
    if (!a || !b) return null;
    // Abstand je Buchstabenpaar leicht unterschiedlich (wie beim echten Schreiben)
    const vary = 1 + n() * 0.35 * Math.min(1, (mess + shapeJ) / 4);
    const off = kernOffset(a, prevE, b, gE, gapBody * vary, prev.adv, g.adv, gapOuter * vary);
    return off == null ? null : prevX + off;
  }
  function width(items) {
    let right = 0, cursor = 0, exit = 0, prevLeft = 0;
    items.forEach((g, i) => {
      const left = g.joinPrev || g.lift ? exit + joinGap * g.gapF - g.joinX * em
        : i ? kernAfter(items[i - 1], prevLeft, em, g, em) ?? cursor + s.letterSpacing : 0;
      if (g.cursive) exit = left + g.exitX * em;
      cursor = left + g.adv * em;
      prevLeft = left;
      right = Math.max(right, cursor);
    });
    return right;
  }
  // Schreibbewegung innerhalb eines Worts: Grundlinie wandert, Neigung und Größe je Wort leicht anders
  let prevInWord = null, wDy = 0, wShear = 0, wScale = 1;
  let wTrack = 1;
  function startWord() {
    prevInWord = null;
    wDy = 0;
    // Buchstabenrhythmus je Wort ±12 % (mal enger, mal lockerer geschrieben)
    wTrack = 1 + n() * 0.2;
    wShear = n() * Math.min(0.035, 0.03 * (0.5 + mess * 0.25));
    wScale = 1 + n() * Math.min(0.04, 0.025 * (0.5 + mess * 0.25));
  }
  function place(g) {
    // Zufallswerte je Buchstabe gedeckelt: höchstens ±4 % Größe, ±1,5° Drehung
    const scale = (1 + n() * Math.min(mess * 0.01, 0.04)) * wScale;
    const join = g.joinPrev && !atLineStart;
    const close = (join || g.lift) && !atLineStart;
    const kern = !close && !atLineStart && prevInWord ? kernAfter(prevInWord, prevInWord.x, prevInWord.em * prevInWord.scale, g, em * scale) : null;
    const gx = close ? lastExit + joinGap * g.gapF * (1 + n() * shapeJ * 0.25) - g.joinX * em * scale
      : (kern ?? x) + n() * mess * 0.08;
    // Grundlinie: sanfte, gedeckelte Kurve statt harter Einzelsprünge
    wDy = Math.max(-0.035 * em, Math.min(0.035 * em, wDy * 0.7 + n() * em * 0.008 * (0.6 + mess * 0.2)));
    const item = {
      ...g,
      // Einheitliche Stiftbreite: Varianten, die mit dickerem/dünnerem Stift gezeichnet wurden,
      // werden zu 85 % an die typische Breite angeglichen (echte Schrift = ein Stift)
      penW: penW * (s.penScale ?? 1),
      // Tintendichte je Buchstabe leicht unterschiedlich (0 = volle Farbe)
      tint: Math.max(0, 0.04 + n() * 0.09 * Math.min(1, (s.inkFlow ?? 3) / 3)),
      joinPrev: join,
      pjoin: !!g.pjoin && !atLineStart,
      cut: join ? g.cut : 0,
      em,
      scale,
      shear: (g.shear ?? 0) + wShear,
      x: gx,
      y: y + (x - lineStartX) * slope + n() * em * Math.min(0.006 * mess, 0.025) + wDy
        + (Math.sin(((x - lineStartX) / wavePeriod) * Math.PI * 2 + wavePhase) * 0.7
          + Math.sin(((x - lineStartX) / wavePeriod2) * Math.PI * 2 + wavePhase2) * 0.3) * wave * Math.max(0.12, em * 0.012),
      rot: n() * Math.min(mess * 0.01, 0.045) + (g.dRot ?? 0),
    };
    // Echte Kollisionsprüfung an den fertigen Strichen: Abstand zum vorigen Buchstaben auf den
    // Zielwert bringen – zu eng wird auseinandergeschoben, zu weit (Lücke im Wort) zusammengezogen
    let mm = null;
    if (!close && !atLineStart && prevInWord?.pv && g.pv && g.type === 'glyph' && prevInWord.type === 'glyph') {
      prevInWord.mm ||= itemStrokes(prevInWord, prevInWord.pv, 1);
      mm = itemStrokes(item, g.pv, 1);
      const vary = (1 + n() * 0.3 * Math.min(1, (mess + shapeJ) / 4)) * wTrack;
      const es = em * scale;
      // Satzzeichen nie unter/in den vorigen Buchstaben schieben: überall voller Abstand
      const punct = /^[.,;:!?…]$/.test(g.char);
      let need = collisionShift(prevInWord.mm, mm, es * 0.03, gapBody * vary, (punct ? gapBody * 1.3 : gapOuter) * vary, item.y - 0.27 * es, item.y + 0.03 * es);
      if (punct) {
        // Satzzeichen komplett rechts vom vorigen Buchstaben (nicht unter dessen Bogen)
        const ext = (sts, f) => f(...sts.flatMap((st) => st.points.map((pt) => pt[0] + (f === Math.max ? 1 : -1) * st.width / 2)));
        need = Math.max(need ?? -Infinity, ext(prevInWord.mm, Math.max) - ext(mm, Math.min) + gapBody * 0.6);
      }
      if (need != null) {
        const shift = Math.max(-0.22 * es, Math.min(0.5 * es, need));
        item.x += shift;
        for (const st of mm) for (const p of st.points) p[0] += shift;
      }
    }
    delete item.pv; delete item.prof;
    page.items.push(item);
    prevInWord = { ...item, pv: g.pv, prof: g.prof, mm };
    if (g.cursive) lastExit = item.x + g.exitX * em * scale;
    x = item.x + g.adv * em * scale + s.letterSpacing + n() * shapeJ * 0.08;
    atLineStart = false;
  }

  const slipRate = useUnits ? [0, 0.015, 0.03, 0.06][s.mistakes ?? 0] ?? 0 : 0;
  /** Durchstreichen (ein bis zwei leicht schräge, unruhige Striche über die x-Höhe). */
  function strike(x0, x1) {
    const yb = page.items[page.items.length - 1]?.y ?? y;
    const passes = rnd() < 0.4 ? 2 : 1;
    for (let p = 0; p < passes; p++) {
      const pts = [];
      const a = x0 - 0.06 * em, b = x1 + 0.05 * em, n0 = 9;
      const ym = yb - (0.12 + (p ? 0.05 : 0) + n() * 0.02) * em, tilt = n() * 0.04 * em;
      for (let i = 0; i <= n0; i++) {
        const t0 = i / n0;
        const px = p % 2 ? b + (a - b) * t0 : a + (b - a) * t0;
        pts.push([px, ym + (t0 - 0.5) * tilt + n() * 0.012 * em]);
      }
      page.items.push({ type: 'strike', pts, w: penW * em * 1.05 });
    }
  }

  newLine();
  const paragraphs = text.replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  paragraphs.forEach((para, pi) => {
    if (pi > 0) newLine();
    let pendingSpace = 0;
    for (const word of para.split(' ')) {
      if (!word) { if (!atLineStart) pendingSpace += s.wordSpacing; continue; }
      const items = wordItems(word);
      // Verschreiber: Wortanfang schreiben, durchstreichen, Wort neu schreiben
      let slip = null;
      const core = word.replace(/[^\p{L}]/gu, '');
      if (slipRate && core.length >= 4 && rnd() < slipRate) {
        const k = 2 + Math.floor(rnd() * Math.min(core.length - 2, 4));
        slip = wordItems(core.slice(0, k));
      }
      const w = width(items) + (slip ? width(slip) + s.wordSpacing : 0);
      // Wortabstand ±12 % gestreut (kein starrer Satzrhythmus)
      const gap = atLineStart ? 0 : (pendingSpace + s.wordSpacing) * (1 + n() * 0.3);
      if (!atLineStart && x + gap + w > maxX) newLine();
      else x += gap;
      pendingSpace = 0;
      if (slip) {
        startWord();
        const x0 = x;
        for (const g of slip) place(g);
        strike(x0, x - s.letterSpacing);
        x += s.wordSpacing;
      }
      const tooLong = width(items) > maxX - s.marginLeft - 1;
      startWord();
      for (const g of items) {
        // Nur ein Wort, das länger als eine ganze Zeile ist, zeichenweise umbrechen
        if (tooLong && !atLineStart && x + g.adv * em > maxX) newLine();
        place(g);
      }
    }
  });

  for (const pg of pages) pg.flow = s.inkFlow ?? 3;
  return { format, pages, missing: [...missing] };
}

function paintPaper(ctx, s, format, k) {
  ctx.fillStyle = s.paperColor || '#ffffff';
  ctx.fillRect(0, 0, format.w * k, format.h * k);
  const line = (x1, y1, x2, y2) => {
    ctx.beginPath(); ctx.moveTo(x1 * k, y1 * k); ctx.lineTo(x2 * k, y2 * k); ctx.stroke();
  };
  ctx.lineWidth = Math.max(1, 0.18 * k);
  if (s.paper === 'lined' || s.paper === 'lined-margin') {
    ctx.strokeStyle = '#b8cbe3';
    const ls = Math.max(s.lineSpacing, 3);
    const first = s.marginTop - Math.floor((s.marginTop - 8) / ls) * ls;
    for (let y = first; y < format.h - 4; y += ls) line(0, y, format.w, y);
    if (s.paper === 'lined-margin') {
      ctx.strokeStyle = '#e8a0a0';
      const mx = Math.max(s.marginLeft - 4, 8);
      line(mx, 0, mx, format.h);
    }
  } else if (s.paper === 'samsung-lined') {
    // Linien wie die Samsung-Notes-Vorlage: erste Linie 5,95 mm, Abstand 9,45 mm (A4-Breite)
    ctx.strokeStyle = '#c8c8c8';
    const ls = 9.45 * (format.w / 210);
    for (let y = 5.95 * (format.w / 210); y < format.h; y += ls) line(0, y, format.w, y);
  } else if (s.paper === 'grid') {
    ctx.strokeStyle = '#cfdbea';
    ctx.lineWidth = Math.max(1, 0.12 * k);
    for (let x = 5; x < format.w; x += 5) line(x, 0, x, format.h);
    for (let y = 5; y < format.h; y += 5) line(0, y, format.w, y);
  } else if (s.paper === 'dots') {
    ctx.fillStyle = '#b5c3d6';
    const r = Math.max(0.8, 0.25 * k);
    for (let x = 5; x < format.w; x += 5)
      for (let y = 5; y < format.h; y += 5) { ctx.beginPath(); ctx.arc(x * k, y * k, r, 0, 7); ctx.fill(); }
  }
}

/** Malt eine Seite. k = Pixel pro Millimeter. */
/**
 * Striche eines platzierten Zeichens in Pixeln (k = Pixel pro mm).
 * Wird von der Seitendarstellung UND vom Samsung-Notes-Export genutzt,
 * damit beide exakt gleich aussehen.
 */
export function itemStrokes(it, variant, k) {
  const em = it.em * k;
  const half = (it.adv * em) / 2;
  const ns = it.ns ?? 1, dy = it.dy ?? 0, xs = it.xs ?? 1, shear = it.shear ?? 0, ys = it.ys ?? 1;
  const w = it.wob;
  const cos = Math.cos(it.rot), sin = Math.sin(it.rot);
  const ox = it.x * k + half, oy = it.y * k;
  return variant.strokes.map((st, si) => {
    let pts = st.points;
    // Druckschrift: Strichanfang/-ende je Vorkommen etwas kürzer (bis 7 % der Punkte)
    if (w?.ts != null && !it.cursive && pts.length >= 10) {
      const f = (v) => (v * (si + 1) * 7.13) % 1;
      const a = Math.floor(f(w.ts) * 0.07 * pts.length), b = Math.floor(f(w.te) * 0.07 * pts.length);
      pts = pts.slice(a, pts.length - b);
    }
    return {
    width: (it.penW ? it.penW * 0.85 + st.width * 0.15 : st.width) * em * it.scale,
    tint: it.tint,
    points: pts.map(([x0, y0, p]) => {
      // organische Verformung (stetig, daher bleiben Verbindungen glatt)
      let x = w ? x0 + w.a * Math.sin(w.f * y0 + w.p1) : x0;
      let y = w ? y0 + w.a * 0.7 * Math.sin(w.f * x0 + w.p2) : y0;
      if (w?.a2) { x += w.a2 * Math.sin(w.f2 * y0 + w.p3); y += w.a2 * 0.6 * Math.sin(w.f2 * x0 + w.p4); }
      const y1 = y * ns * ys + dy;
      const x1 = x * ns * xs - shear * y1;
      const lx = (x1 * em - half) * it.scale;
      const ly = y1 * em * it.scale;
      return [ox + lx * cos - ly * sin, oy + lx * sin + ly * cos, p];
    }),
    };
  });
}

/** Orientiert einen Strich so, dass `end` (0 = Anfang, 1 = Ende) am Anfang liegt. */
const startAt = (st, end) => (end === 0 ? { ...st, points: [...st.points] } : { ...st, points: [...st.points].reverse() });

/**
 * Alle Striche einer Seite in Pixeln (k = Pixel pro mm), Schreibschrift verbunden:
 * Ende eines Buchstabens + Bogen + Anfang des nächsten = ein durchgehender Strich.
 * Genutzt von Vorschau, PDF, Samsung Notes und Notability.
 */
export function pageStrokeList(page, glyphs, k) {
  const out = [];
  let open = null; // Strich, der am Ende des letzten Schreibschrift-Buchstabens offen ist
  const flush = () => { if (open) out.push(open); open = null; };
  let lastPrint = null; // letzter Strich des vorigen Druckschrift-Buchstabens (für Silben-Verbindungen)
  for (const it of page.items) {
    if (it.type === 'strike') {
      lastPrint = null;
      flush();
      out.push({ width: it.w * k, points: it.pts.map(([x, y]) => [x * k, y * k, 0.6]) });
      continue;
    }
    if (it.type !== 'glyph') continue;
    const variant = variantFor(glyphs, it);
    if (!variant) continue;
    const strokes = itemStrokes(it, variant, k);
    if (!it.cursive || !variant.entry || !variant.exit) {
      flush();
      let rest = strokes, joinedIdx = -1;
      if (it.pjoin && lastPrint && strokes.length) {
        const a = out[lastPrint.idx], b = strokes[0];
        const p = a.points[a.points.length - 1], q = b.points[0];
        const emPx = it.em * k * it.scale, pa = lastPrint.it, baseA = pa.y * k, baseB = it.y * k;
        const inBody = (pt, base) => pt[1] > base - 0.34 * emPx && pt[1] < base + 0.06 * emPx;
        const ok = Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.5 * emPx && q[0] > p[0] - 0.05 * emPx
          && p[0] > (pa.x + 0.45 * pa.adv * pa.em * pa.scale) * k && q[0] < (it.x + 0.5 * it.adv * it.em * it.scale) * k
          && inBody(p, baseA) && inBody(q, baseB);
        if (ok) {
          out[lastPrint.idx] = { width: (a.width + b.width) / 2, points: [...a.points, ...ligature(a, b, { emPx, step: Math.max(0.5, 0.12 * k) }), ...b.points] };
          rest = strokes.slice(1);
          joinedIdx = lastPrint.idx;
        }
      }
      out.push(...rest);
      lastPrint = strokes.length ? { idx: rest.length ? out.length - 1 : joinedIdx, it } : null;
      continue;
    }
    lastPrint = null;
    const { entry, exit } = variant;
    let cur = startAt(strokes[entry.s], entry.end);
    if (it.joinPrev && open) {
      if (it.cut) cur.points = cur.points.slice(it.cut); // Oval: Anlauf ersetzen, Start am Umkehrpunkt
      const link = ligature(open, cur, { exitT: it.exitT, entryT: it.entryT, cusp: !!it.cut, emPx: it.em * k * it.scale, step: Math.max(0.5, 0.12 * k) });
      cur = { width: (open.width + cur.width) / 2, points: [...open.points, ...link, ...cur.points] };
      open = null;
    } else flush();
    strokes.forEach((st, i) => { if (i !== entry.s && i !== exit.s) out.push(st); });
    if (exit.s === entry.s) {
      open = cur; // gleicher Strich: Ende liegt bereits hinten
    } else {
      out.push(cur);
      open = startAt(strokes[exit.s], exit.end === 1 ? 0 : 1);
    }
  }
  flush();
  return out.map((st) => shapeStroke(st, page.flow ?? 3));
}

/**
 * Glätten (Chaikin, Endpunkte bleiben) und Strichstärke simulieren: Abstriche (nach unten)
 * kräftiger, Aufstriche feiner – gemischt mit dem aufgezeichneten Stiftdruck.
 */
function shapeStroke(st, flow) {
  let pts = st.points;
  if (pts.length >= 4) {
    const sm = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      sm.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25, a[2] ?? 0.5], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75, b[2] ?? 0.5]);
    }
    sm.push(pts[pts.length - 1]);
    pts = sm;
  }
  const amt = Math.max(0, Math.min(1, flow / 5));
  if (amt > 0 && pts.length >= 3) {
    const raw = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return 0.5 + 0.42 * ((b[1] - a[1]) / d); // nach unten (+y) = kräftiger
    });
    pts = pts.map((p, i) => {
      let sum = 0, n = 0;
      for (let j = Math.max(0, i - 3); j <= Math.min(raw.length - 1, i + 3); j++) { sum += raw[j]; n++; }
      return [p[0], p[1], (p[2] ?? 0.5) * (1 - amt) + (sum / n) * amt];
    });
    // Strichenden auslaufen lassen, an Ecken/Richtungswechseln etwas mehr Druck,
    // dazu je Strich ein leicht anderer Grunddruck (aus der Lage abgeleitet, also stabil)
    const N = pts.length;
    const seed = Math.abs(Math.sin(pts[0][0] * 12.9898 + pts[0][1] * 78.233) * 43758.5453) % 1;
    const base = (seed - 0.5) * 0.12 * amt;
    const ramp = Math.max(2, Math.min(6, Math.round(N * 0.12)));
    pts = pts.map((p, i) => {
      let q = p[2] + base;
      const fromEnd = Math.min(i, N - 1 - i);
      if (fromEnd < ramp) q *= 1 - 0.4 * amt * (1 - fromEnd / ramp);
      if (i > 1 && i < N - 2) {
        const a = pts[i - 2], b = p, c = pts[i + 2];
        const v1 = [b[0] - a[0], b[1] - a[1]], v2 = [c[0] - b[0], c[1] - b[1]];
        const l = (Math.hypot(...v1) * Math.hypot(...v2)) || 1;
        const turn = 1 - (v1[0] * v2[0] + v1[1] * v2[1]) / l; // 0 = gerade, 2 = Umkehr
        q += Math.min(0.12, turn * 0.08) * amt;
      }
      return [p[0], p[1], Math.max(0, Math.min(1, q))];
    });
  }
  return { ...st, points: pts };
}

/** Malt eine Seite. k = Pixel pro Millimeter. */
export function paintPage(ctx, doc, pageIndex, glyphs, s, k) {
  const { format } = doc;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  paintPaper(ctx, s, format, k);
  const page = doc.pages[pageIndex];
  if (!page) return;
  ctx.strokeStyle = s.inkColor;
  ctx.fillStyle = s.inkColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.textBaseline = 'alphabetic';
  for (const st of pageStrokeList(page, glyphs, k)) {
    ctx.strokeStyle = ctx.fillStyle = tinted(s.inkColor, st.tint);
    drawStroke(ctx, st, 1);
  }
  ctx.strokeStyle = ctx.fillStyle = s.inkColor;
  for (const it of page.items) {
    if (it.type === 'glyph') continue;
    const emPx = it.em * k;
    const half = (it.adv * emPx) / 2;
    ctx.save();
    ctx.translate(it.x * k + half, it.y * k);
    ctx.rotate(it.rot);
    ctx.scale(it.scale, it.scale);
    ctx.translate(-half, 0);
    ctx.font = `${emPx * FALLBACK_SCALE}px ${FALLBACK_FONT}`;
    ctx.fillText(it.char, 0, 0);
    ctx.restore();
  }
}

export function renderPageToCanvas(doc, pageIndex, glyphs, s, k, canvas = document.createElement('canvas')) {
  canvas.width = Math.round(doc.format.w * k);
  canvas.height = Math.round(doc.format.h * k);
  paintPage(canvas.getContext('2d'), doc, pageIndex, glyphs, s, k);
  return canvas;
}
