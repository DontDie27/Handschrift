// Gemeinsame Geometrie für Zeichenfläche und Seitenrenderer.
//
// Zeichenfläche: PAD.size × PAD.size Einheiten. Gespeichert wird normalisiert:
// x ab linkem Rand des Zeichens, y relativ zur Grundlinie (positiv = nach unten),
// beides geteilt durch PAD.size. 1.0 entspricht also der „Schriftgröße“ (em).

export const PAD = {
  size: 300,
  ascender: 0.2, // Oberlänge
  xheight: 0.44, // Mittellinie
  baseline: 0.68, // Grundlinie
  descender: 0.88, // Unterlänge
};

/** Tintenfarbe leicht aufgehellt (t = 0 … ~0.15), simuliert ungleichmäßige Tintendichte. */
export function tinted(hex, t) {
  if (!t) return hex;
  const h = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return '#' + c.map((v) => Math.round(v + (255 - v) * t).toString(16).padStart(2, '0')).join('');
}

export function pressureFactor(p) {
  return 0.7 + 0.6 * (p ?? 0.5);
}

/** Zeichnet einen Strich geglättet (Quadratkurven über Mittelpunkte). */
export function drawStroke(ctx, stroke, scale, ox = 0, oy = 0) {
  const pts = stroke.points;
  const w = stroke.width * scale;
  if (!pts.length) return;
  if (pts.length === 1) {
    const [x, y, p] = pts[0];
    ctx.beginPath();
    ctx.arc(ox + x * scale, oy + y * scale, (w * pressureFactor(p)) / 2, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
    return;
  }
  let [px, py] = pts[0];
  let mx = px, my = py;
  for (let i = 1; i < pts.length; i++) {
    const [x, y, p] = pts[i];
    const nx = (px + x) / 2, ny = (py + y) / 2;
    ctx.beginPath();
    ctx.moveTo(ox + mx * scale, oy + my * scale);
    ctx.quadraticCurveTo(ox + px * scale, oy + py * scale, ox + nx * scale, oy + ny * scale);
    ctx.lineWidth = w * pressureFactor(p);
    ctx.stroke();
    mx = nx; my = ny; px = x; py = y;
  }
  ctx.beginPath();
  ctx.moveTo(ox + mx * scale, oy + my * scale);
  ctx.lineTo(ox + px * scale, oy + py * scale);
  ctx.stroke();
}

/** Zeichenflächen-Striche → gespeicherte Variante. */
export function normalizeStrokes(strokes) {
  const S = PAD.size;
  let minX = Infinity, maxX = -Infinity;
  for (const s of strokes) {
    for (const [x] of s.points) {
      minX = Math.min(minX, x - s.width / 2);
      maxX = Math.max(maxX, x + s.width / 2);
    }
  }
  const r = (v) => Math.round(v * 10000) / 10000;
  return {
    adv: r((maxX - minX) / S),
    ox: r(minX / S), // ursprüngliche Lage im Kasten (zum Bearbeiten)
    strokes: strokes.map((s) => ({
      width: r(s.width / S),
      points: s.points.map(([x, y, p]) => [r((x - minX) / S), r((y - PAD.baseline * S) / S), r(p ?? 0.5)]),
    })),
  };
}

/** Gespeicherte Variante → Zeichenflächen-Striche (horizontal zentriert). */
export function denormalizeVariant(variant, padWidth = PAD.size) {
  const S = PAD.size;
  const ox = variant.cursive && variant.ox != null ? variant.ox * S : (padWidth - variant.adv * S) / 2;
  return variant.strokes.map((s) => ({
    width: s.width * S,
    points: s.points.map(([x, y, p]) => [x * S + ox, y * S + PAD.baseline * S, p]),
  }));
}

/** Kleine Vorschau einer Variante in ein Canvas zeichnen. */
export function drawThumb(canvas, variant, color) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 64;
  const h = canvas.clientHeight || w;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const em = Math.min(h, (w * 0.92) / Math.max(variant.adv, 0.01)); // breite Schreibschrift passt hinein
  const by = PAD.baseline * h;
  ctx.strokeStyle = 'rgba(127,127,127,.35)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(w, by); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const ox = (w - variant.adv * em) / 2;
  for (const s of variant.strokes) drawStroke(ctx, s, em, ox, by);
}
