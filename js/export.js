// Export: PDF (Samsung-Notes-kompatibel), Samsung-Notes-Datei, PNG, Handschrift als JSON.
import { t } from './i18n.js';
import { renderPageToCanvas } from './renderer.js';
import { buildSdocx, zipStore } from './sdocx.js';
import { buildCompatiblePdf, canvasesToPdf } from './pdf-writer.js';
import { SHEET, drawTemplate, drawCursiveTemplate, CURSIVE_PAGES } from './scan-template.js';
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

/** Alle Seiten als PNG (300 dpi). Mehrere Seiten: Android einzeln, Handy übers Teilen-Menü, sonst als ZIP. */
export async function exportPng(doc, glyphs, settings, onProgress) {
  const files = [];
  for (let i = 0; i < doc.pages.length; i++) {
    const canvas = renderPageToCanvas(doc, i, glyphs, settings, 300 / 25.4);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    files.push(new File([blob], `handschrift-seite-${i + 1}.png`, { type: 'image/png' }));
    onProgress?.((i + 1) / doc.pages.length);
    await new Promise((r) => setTimeout(r));
  }
  if (files.length === 1) return saveBlob(files[0], files[0].name);
  if (window.AndroidBridge?.saveFile) {
    for (const f of files) await saveBlob(f, f.name);
    return;
  }
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  const entries = await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) })));
  const zip = zipStore(entries).result();
  await saveBlob(new Blob([zip], { type: 'application/zip' }), 'handschrift-seiten.zip');
}

/** Samsung Notes: echte Stiftstriche, in Samsung Notes einzeln radierbar. */
export async function exportSamsungNotes(doc, glyphs, settings) {
  const result = await buildSdocx(doc, glyphs, settings);
  if (!result.strokeCount) throw new Error(t('Keine gezeichneten Buchstaben im Text'));
  await saveBlob(new Blob([result.bytes], { type: 'application/octet-stream' }), 'Handschrift.sdocx');
  return result;
}

/** Samsung Notes zum Einfügen: ohne Linien, zum Kopieren (Lasso) in eine vorhandene Notiz. */
export async function exportSamsungInsert(doc, glyphs, settings) {
  const result = await buildSdocx(doc, glyphs, settings, { insert: true });
  if (!result.strokeCount) throw new Error(t('Keine gezeichneten Buchstaben im Text'));
  await saveBlob(new Blob([result.bytes], { type: 'application/octet-stream' }), 'Handschrift-zum-Einfuegen.sdocx');
  return result;
}

/**
 * Android-App: Handschrift als radierbare Striche in die Zwischenablage legen
 * (gleiches Verfahren wie Samsung Notes beim Kopieren: Vorschaubild + .sdocx-Pfad).
 */
export async function copyForSamsung(doc, glyphs, settings) {
  const sd = await buildSdocx(doc, glyphs, settings, { insert: true });
  if (!sd.strokeCount) throw new Error(t('Keine gezeichneten Buchstaben im Text'));
  const canvas = renderPageToCanvas(doc, 0, glyphs, settings, 3);
  const jpg = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
  const [sdB64, jpgB64] = await Promise.all([blobToBase64(new Blob([sd.bytes])), blobToBase64(jpg)]);
  window.AndroidBridge.copyStrokes(sdB64, jpgB64);
  return sd;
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

/** Schreibschrift-Vorlage (2 Seiten) als PDF. */
export async function exportCursiveTemplate() {
  const k = 12;
  const pages = [];
  for (let p = 1; p <= CURSIVE_PAGES; p++) {
    const c = document.createElement('canvas');
    c.width = Math.round(SHEET.w * k);
    c.height = Math.round(SHEET.h * k);
    drawCursiveTemplate(c.getContext('2d'), k, p);
    pages.push(c);
  }
  const bytes = await canvasesToPdf(pages, SHEET.w, SHEET.h);
  await saveBlob(new Blob([bytes], { type: 'application/pdf' }), 'Schreibschrift-Vorlage.pdf');
}

export function exportHandwriting(glyphs, settings, presets = []) {
  const data = { app: 'handschrift-generator', version: 1, glyphs, settings, presets };
  return saveBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), 'meine-handschrift.json');
}
