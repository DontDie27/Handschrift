// Text → Seiten. Zwei Schritte:
//  1. layoutDocument(): berechnet in Millimetern, wo welches Zeichen landet.
//  2. paintPage(): malt eine Seite in beliebiger Auflösung (Vorschau, PNG, PDF).
// Durch die Trennung lassen sich später z. B. Vektor-PDF oder SVG-Export ergänzen.
import { PAGE_FORMATS } from './settings.js';
import { mulberry32, centered } from './random.js';
import { drawStroke } from './glyph.js';
import { measureHandwriting, normalizeGlyph } from './naturalize.js';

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
  let marginDrift = 0, wavePhase = 0, wavePeriod = 80;

  function newPage() {
    page = { items: [] };
    pages.push(page);
    lineIdx = 0;
  }
  function newLine() {
    if (!page || s.marginTop + lineIdx * lineSpacing > format.h - s.marginBottom) newPage();
    y = s.marginTop + lineIdx * lineSpacing;
    lineIdx++;
    // Rand driftet langsam statt von Zeile zu Zeile zu springen
    marginDrift = Math.max(-1, Math.min(1, marginDrift * 0.7 + n() * 0.5));
    lineStartX = s.marginLeft + marginDrift * s.marginJitter;
    x = lineStartX;
    slope = n() * s.lineDrift * 0.006;
    wavePhase = rnd() * Math.PI * 2;
    wavePeriod = 60 + rnd() * 70; // mm
    atLineStart = true;
  }
  function pick(ch) {
    const vars = glyphs[ch];
    if (!vars?.length) {
      missing.add(ch);
      return { type: 'fallback', char: ch, adv: fallbackAdvance(ch) };
    }
    let idx = 0;
    if (vars.length > 1 && s.variation > 0 && rnd() < s.variation / 5) {
      idx = Math.floor(rnd() * vars.length);
      if (idx === lastVariant[ch] && rnd() < 0.7) idx = (idx + 1) % vars.length;
    }
    lastVariant[ch] = idx;
    const { ns, dy } = normalizeGlyph(ch, idx, metrics, strength);
    const xs = 1 + n() * shapeJ * 0.03; // Breite leicht variieren
    const shear = n() * shapeJ * 0.035; // Neigung leicht variieren
    return { type: 'glyph', char: ch, variant: idx, adv: vars[idx].adv * ns * xs, ns, dy, xs, shear };
  }
  function width(items) {
    return items.reduce((sum, g) => sum + g.adv * em + s.letterSpacing, 0) - s.letterSpacing;
  }
  function place(g) {
    const scale = 1 + n() * mess * 0.025;
    page.items.push({
      ...g,
      em,
      scale,
      x: x + n() * mess * 0.08,
      y: y + (x - lineStartX) * slope + n() * mess * 0.12
        + Math.sin(((x - lineStartX) / wavePeriod) * Math.PI * 2 + wavePhase) * wave * 0.12,
      rot: n() * mess * 0.02,
    });
    x += g.adv * em * scale + s.letterSpacing + n() * shapeJ * 0.08;
    atLineStart = false;
  }

  newLine();
  const paragraphs = text.replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  paragraphs.forEach((para, pi) => {
    if (pi > 0) newLine();
    let pendingSpace = 0;
    for (const word of para.split(' ')) {
      if (!word) { if (!atLineStart) pendingSpace += s.wordSpacing; continue; }
      const items = Array.from(word).map(pick);
      const w = width(items);
      const gap = atLineStart ? 0 : pendingSpace + s.wordSpacing;
      if (!atLineStart && x + gap + w > maxX) newLine();
      else x += gap;
      pendingSpace = 0;
      for (const g of items) {
        // Überlanges Wort: zeichenweise umbrechen
        if (!atLineStart && x + g.adv * em > maxX) newLine();
        place(g);
      }
    }
  });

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
  const ns = it.ns ?? 1, dy = it.dy ?? 0, xs = it.xs ?? 1, shear = it.shear ?? 0;
  const cos = Math.cos(it.rot), sin = Math.sin(it.rot);
  const ox = it.x * k + half, oy = it.y * k;
  return variant.strokes.map((st) => ({
    width: st.width * em * it.scale * ns,
    points: st.points.map(([x, y, p]) => {
      const y1 = y * ns + dy;
      const x1 = x * ns * xs - shear * y1;
      const lx = (x1 * em - half) * it.scale;
      const ly = y1 * em * it.scale;
      return [ox + lx * cos - ly * sin, oy + lx * sin + ly * cos, p];
    }),
  }));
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
  for (const it of page.items) {
    if (it.type === 'glyph') {
      const variant = glyphs[it.char]?.[it.variant];
      if (variant) for (const st of itemStrokes(it, variant, k)) drawStroke(ctx, st, 1);
      continue;
    }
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
