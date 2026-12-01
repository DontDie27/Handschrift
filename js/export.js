// Export: PDF (jsPDF, wird erst bei Bedarf geladen), PNG, Handschrift als JSON.
import { renderPageToCanvas } from './renderer.js';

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

function download(href, filename) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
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
  pdf.save('handschrift.pdf');
}

export function exportPng(doc, pageIndex, glyphs, settings) {
  const canvas = renderPageToCanvas(doc, pageIndex, glyphs, settings, 300 / 25.4);
  canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    download(url, `handschrift-seite-${pageIndex + 1}.png`);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'image/png');
}

export function exportHandwriting(glyphs, settings) {
  const data = { app: 'handschrift-generator', version: 1, glyphs, settings };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  download(url, 'meine-handschrift.json');
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
