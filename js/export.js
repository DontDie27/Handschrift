// Export: PDF (Samsung-Notes-kompatibel), Samsung-Notes-Datei, PNG, Handschrift als JSON.
import { t } from './i18n.js';
import { renderPageToCanvas } from './renderer.js';
import { buildSdocx } from './sdocx.js';
import { buildCompatiblePdf, canvasesToPdf } from './pdf-writer.js';
import { SHEET, drawTemplate } from './scan-template.js';
import { buildNotability } from './notability.js';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Datei speichern: in der Android-App über die native Brücke, sonst als Browser-Download. */
async function saveBlob(blob, filename) {
  if (window.AndroidBridge?.saveFile) {
    window.AndroidBridge.saveFile(await blobToBase64(blob), filename, blob.type || 'application/octet-stream');
    return;
  }
  // Handy/Tablet: Teilen-Menü öffnen (z. B. direkt an Notability, GoodNotes, Dateien)
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // Nutzer hat abgebrochen
      // z. B. NotAllowedError, wenn das Erstellen zu lange gedauert hat: normal herunterladen
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** PDF, die überall normal aussieht und in Samsung Notes radierbare Handschrift enthält. */
export async function exportPdf(doc, glyphs, settings, onProgress) {
  const result = await buildCompatiblePdf(doc, glyphs, settings, onProgress);
  await saveBlob(new Blob([result.bytes], { type: 'application/pdf' }), 'Handschrift.pdf');
  return result;
}

export async function exportPng(doc, pageIndex, glyphs, settings) {
  const canvas = renderPageToCanvas(doc, pageIndex, glyphs, settings, 300 / 25.4);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  await saveBlob(blob, `handschrift-seite-${pageIndex + 1}.png`);
}

/** Samsung Notes: echte Stiftstriche, in Samsung Notes einzeln radierbar. */
export async function exportSamsungNotes(doc, glyphs, settings) {
  const result = await buildSdocx(doc, glyphs, settings);
  if (!result.strokeCount) throw new Error(t('Keine gezeichneten Buchstaben im Text'));
  await saveBlob(new Blob([result.bytes], { type: 'application/octet-stream' }), 'Handschrift.sdocx');
  return result;
}

/** Notability (iPad): echte Stiftstriche, in Notability einzeln radierbar. */
export async function exportNotability(doc, glyphs, settings) {
  const d = new Date();
  const name = `Handschrift ${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  const result = await buildNotability(doc, glyphs, settings, name);
  if (!result.strokeCount) throw new Error(t('Keine gezeichneten Buchstaben im Text'));
  await saveBlob(new Blob([result.bytes], { type: 'application/octet-stream' }), `${name}.note`);
  return result;
}

/** Leere Scan-Vorlage als PDF (zum Drucken oder Beschreiben in einer Notiz-App). */
export async function exportScanTemplate() {
  const k = 12; // ≈ 300 dpi
  const c = document.createElement('canvas');
  c.width = Math.round(SHEET.w * k);
  c.height = Math.round(SHEET.h * k);
  drawTemplate(c.getContext('2d'), k);
  const bytes = await canvasesToPdf([c], SHEET.w, SHEET.h);
  await saveBlob(new Blob([bytes], { type: 'application/pdf' }), 'Handschrift-Vorlage.pdf');
}

export function exportHandwriting(glyphs, settings, presets = []) {
  const data = { app: 'handschrift-generator', version: 1, glyphs, settings, presets };
  return saveBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), 'meine-handschrift.json');
}
