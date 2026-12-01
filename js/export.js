// Export: PDF (jsPDF, wird erst bei Bedarf geladen), PNG, Handschrift als JSON.
import { renderPageToCanvas } from './renderer.js';
import { buildSdocx } from './sdocx.js';

// Lokal mitgeliefert (vendor/), damit es auch offline funktioniert.
const JSPDF_URL = new URL('../vendor/jspdf.umd.min.js', import.meta.url).href;
let jsPdfPromise = null;

function loadJsPdf() {
  if (window.jspdf) return Promise.resolve(window.jspdf);
  jsPdfPromise ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = JSPDF_URL;
    script.onload = () => resolve(window.jspdf);
    script.onerror = () => {
      jsPdfPromise = null;
      reject(new Error('PDF-Bibliothek konnte nicht geladen werden .'));
    };
    document.head.append(script);
  });
  return jsPdfPromise;
}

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
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function exportPdf(doc, glyphs, settings, onProgress) {
  const { jsPDF } = await loadJsPdf();
  const { w, h } = doc.format;
  const pdf = new jsPDF({ unit: 'mm', format: [w, h], orientation: w > h ? 'l' : 'p', compress: true });
  const k = 8; // ≈ 200 dpi
  const canvas = document.createElement('canvas');
  for (let i = 0; i < doc.pages.length; i++) {
    if (i > 0) pdf.addPage([w, h], w > h ? 'l' : 'p');
    renderPageToCanvas(doc, i, glyphs, settings, k, canvas);
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, w, h);
    onProgress?.((i + 1) / doc.pages.length);
    await new Promise((r) => setTimeout(r)); // UI atmen lassen
  }
  await saveBlob(pdf.output('blob'), 'handschrift.pdf');
}

export async function exportPng(doc, pageIndex, glyphs, settings) {
  const canvas = renderPageToCanvas(doc, pageIndex, glyphs, settings, 300 / 25.4);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  await saveBlob(blob, `handschrift-seite-${pageIndex + 1}.png`);
}

/** Samsung Notes: echte Stiftstriche, in Samsung Notes einzeln radierbar. */
export async function exportSamsungNotes(doc, glyphs, settings) {
  const result = await buildSdocx(doc, glyphs, settings);
  if (!result.strokeCount) throw new Error('Keine gezeichneten Buchstaben im Text');
  await saveBlob(new Blob([result.bytes], { type: 'application/octet-stream' }), 'Handschrift.sdocx');
  return result;
}

export function exportHandwriting(glyphs, settings) {
  const data = { app: 'handschrift-generator', version: 1, glyphs, settings };
  return saveBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), 'meine-handschrift.json');
}
