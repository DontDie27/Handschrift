// Vorlagenblatt zum Einscannen der Handschrift (A4, alle Maße in mm).
//
//  ■                                         ■   Ecken-Markierungen (gefüllte Quadrate):
//     Titel                                       darüber wird ein Foto entzerrt
//     ┌──┐┌──┐┌──┐ …  10 × 10 Kästchen            Kästchen: oben Beschriftung, darunter ein
//     │a ││b ││c │                                 quadratisches Schreibfeld mit Hilfslinien
//  ■                                         ■    wie in der Zeichenfläche der App (PAD).
//
// Alles außer den Markierungen ist hellgrau, damit die Erkennung es von Tinte unterscheidet.
import { t } from './i18n.js';
import { ALL_CHARS } from './alphabet.js';
import { PAD, drawStroke } from './glyph.js';
import { CURSIVE_CHARS, FORMS, FORM_LABEL, FORM_GUIDE, PAD_W, guideStrokes, joinFor } from './cursive.js';

export const SHEET = {
  w: 210, h: 297,
  marker: { size: 8, centers: [[12, 12], [198, 12], [12, 285], [198, 285]] },
  cols: 10, rows: 10,
  gridX: 15, gridY: 36,
  cellW: 18, labelH: 5, box: 18, // Schreibfeld 18 × 18 mm
  get cellH() { return this.labelH + this.box; },
};

export const SHEET_CHARS = ALL_CHARS.slice(0, SHEET.cols * SHEET.rows);

/** Schreibfeld des i-ten Zeichens: linke obere Ecke in mm. */
export function boxOrigin(i) {
  const c = i % SHEET.cols, r = Math.floor(i / SHEET.cols);
  return [SHEET.gridX + c * SHEET.cellW, SHEET.gridY + r * SHEET.cellH + SHEET.labelH];
}

/** Zeichnet die Vorlage in ein Canvas (k = Pixel pro mm). */
export function drawTemplate(ctx, k) {
  const S = SHEET;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, S.w * k, S.h * k);
  ctx.fillStyle = '#000';
  for (const [cx, cy] of S.marker.centers) {
    ctx.fillRect((cx - S.marker.size / 2) * k, (cy - S.marker.size / 2) * k, S.marker.size * k, S.marker.size * k);
  }
  const gray = '#b4b4b4';
  ctx.fillStyle = gray;
  ctx.font = `${4.2 * k}px system-ui, sans-serif`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(t('Handschrift-Vorlage'), 22 * k, 16 * k);
  ctx.font = `${2.8 * k}px system-ui, sans-serif`;
  ctx.fillText(t('Jedes Zeichen mit dunklem Stift in sein Feld schreiben. Fuß auf die durchgezogene Linie.'), 22 * k, 22 * k);
  ctx.fillText(t('Dann fotografieren oder als Bild/PDF speichern und in der App unter „Scannen“ hochladen.'), 22 * k, 26.5 * k);
  ctx.fillText(t('Die schwarzen Ecken nicht abdecken. Leere Felder werden übersprungen.'), 22 * k, 31 * k);

  SHEET_CHARS.forEach((ch, i) => {
    const [x, y] = boxOrigin(i);
    const b = S.box;
    ctx.fillStyle = gray;
    ctx.font = `${3.4 * k}px Georgia, serif`;
    ctx.fillText(ch, (x + 0.8) * k, (y - 1.1) * k);
    ctx.strokeStyle = gray;
    ctx.lineWidth = Math.max(1, 0.2 * k);
    ctx.setLineDash([]);
    ctx.strokeRect(x * k, y * k, b * k, b * k);
    ctx.beginPath();
    ctx.moveTo(x * k, (y + b * PAD.baseline) * k);
    ctx.lineTo((x + b) * k, (y + b * PAD.baseline) * k);
    ctx.stroke();
    ctx.setLineDash([0.8 * k, 0.8 * k]);
    ctx.lineWidth = Math.max(1, 0.12 * k);
    for (const f of [PAD.ascender, PAD.xheight, PAD.descender]) {
      ctx.beginPath();
      ctx.moveTo(x * k, (y + b * f) * k);
      ctx.lineTo((x + b) * k, (y + b * f) * k);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  });
}

// ------------------------------------------------------------ Schreibschrift-Vorlage (2 Seiten)
//
// 30 Kleinbuchstaben × 3 Formen = 90 breite Felder (5 Spalten × 11 Zeilen pro Seite).
// Jedes Feld zeigt blass die Hilfsbuchstaben („u_u“, „o_o“, „_u“) und die Anschlusspunkte.
// Kleine Quadrate unten in der Mitte kennzeichnen die Seite (1 Quadrat = Seite 1, 2 = Seite 2).

export const CURSIVE_SHEET = {
  cols: 5, rows: 11,
  boxH: 16, get boxW() { return this.boxH * (PAD_W / PAD.size); },
  labelH: 4.5, gridY: 36,
  get cellW() { return this.boxW + 1.3; },
  get cellH() { return this.labelH + this.boxH; },
  get gridX() { return (SHEET.w - this.cols * this.cellW + 1.3) / 2; },
  codeSquares: [[95, 279], [105, 279]],
  codePaper: [125, 279],
  codeSize: 4,
};

const CURSIVE_ALL = CURSIVE_CHARS.flatMap((ch) => FORMS.map((form) => ({ ch, form })));
export const CURSIVE_PAGES = Math.ceil(CURSIVE_ALL.length / (CURSIVE_SHEET.cols * CURSIVE_SHEET.rows));

/** Felder einer Seite (1-basiert) mit Lage des Schreibfelds in mm. */
export function cursiveCells(pageNo) {
  const C = CURSIVE_SHEET, per = C.cols * C.rows;
  return CURSIVE_ALL.slice((pageNo - 1) * per, pageNo * per).map((c, i) => ({
    ...c,
    x: C.gridX + (i % C.cols) * C.cellW,
    y: C.gridY + Math.floor(i / C.cols) * C.cellH + C.labelH,
  }));
}

export function drawCursiveTemplate(ctx, k, pageNo) {
  const C = CURSIVE_SHEET;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, SHEET.w * k, SHEET.h * k);
  ctx.fillStyle = '#000';
  for (const [cx, cy] of SHEET.marker.centers) {
    ctx.fillRect((cx - SHEET.marker.size / 2) * k, (cy - SHEET.marker.size / 2) * k, SHEET.marker.size * k, SHEET.marker.size * k);
  }
  C.codeSquares.slice(0, pageNo).forEach(([cx, cy]) => ctx.fillRect((cx - C.codeSize / 2) * k, (cy - C.codeSize / 2) * k, C.codeSize * k, C.codeSize * k));
  const gray = '#b4b4b4';
  ctx.fillStyle = gray;
  ctx.font = `${4.2 * k}px system-ui, sans-serif`;
  ctx.fillText(`${t('Schreibschrift-Vorlage')} ${pageNo}/${CURSIVE_PAGES}`, 22 * k, 16 * k);
  ctx.font = `${2.8 * k}px system-ui, sans-serif`;
  ctx.fillText(t('Jeden Buchstaben zwischen die blassen Hilfsbuchstaben schreiben: am linken Punkt beginnen, am rechten enden.'), 22 * k, 22 * k);
  ctx.fillText(t('Dann fotografieren oder als Bild/PDF speichern und in der App unter „Scannen“ hochladen.'), 22 * k, 26.5 * k);
  ctx.fillText(t('Die schwarzen Ecken und Quadrate nicht abdecken. Leere Felder werden übersprungen.'), 22 * k, 31 * k);

  const sx = C.boxW / PAD_W, sy = C.boxH / PAD.size;
  for (const { ch, form, x, y } of cursiveCells(pageNo)) {
    ctx.fillStyle = gray;
    ctx.font = `${3 * k}px Georgia, serif`;
    ctx.fillText(`${ch}  ·  ${t(FORM_LABEL[form])}  (${FORM_GUIDE[form].replace('_', ch)})`, (x + 0.6) * k, (y - 1) * k);
    ctx.strokeStyle = gray;
    ctx.lineWidth = Math.max(1, 0.18 * k);
    ctx.setLineDash([]);
    ctx.strokeRect(x * k, y * k, C.boxW * k, C.boxH * k);
    ctx.beginPath();
    ctx.moveTo(x * k, (y + C.boxH * PAD.baseline) * k);
    ctx.lineTo((x + C.boxW) * k, (y + C.boxH * PAD.baseline) * k);
    ctx.stroke();
    ctx.setLineDash([0.7 * k, 0.7 * k]);
    ctx.lineWidth = Math.max(1, 0.1 * k);
    for (const f of [PAD.ascender, PAD.xheight, PAD.descender]) {
      ctx.beginPath();
      ctx.moveTo(x * k, (y + C.boxH * f) * k);
      ctx.lineTo((x + C.boxW) * k, (y + C.boxH * f) * k);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Hilfsbuchstaben und Anschlusspunkte (blass, werden beim Scannen ignoriert)
    ctx.save();
    ctx.translate(x * k, y * k);
    ctx.scale(sx * k, sy * k);
    ctx.strokeStyle = '#c4c4c4';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const pts of guideStrokes(form, ch)) drawStroke(ctx, { width: 6, points: pts.map(([px, py]) => [px, py, 0.5]) }, 1);
    ctx.fillStyle = '#c4c4c4';
    const jj = joinFor(form, ch);
    for (const p of [jj.left, jj.right]) {
      if (!p) continue;
      ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}
