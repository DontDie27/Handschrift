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
import { PAD } from './glyph.js';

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
