// PDF-Erzeugung ohne Fremdbibliothek, kompatibel mit Samsung Notes.
//
// Aufbau wie die „Mit Notes kompatible PDF“ von Samsung Notes:
//  - Jede Seite ist ein JPEG-Bild. So sieht die PDF in jeder App gleich aus.
//  - Im Katalog steckt unter /PieceInfo/SPenSDK_PAGE_LIST/Private die komplette
//    Samsung-Notes-Notiz (.sdocx, zlib-komprimiert als /Bin0). Samsung Notes packt sie
//    beim Öffnen aus und zeigt die Handschrift als einzeln radierbare Striche.
//    Andere PDF-Programme ignorieren diesen privaten Block (PDF-Standard: Page-Piece-Dictionary).

import { renderPageToCanvas } from './renderer.js';
import { buildSdocx } from './sdocx.js';

const enc = new TextEncoder();
const PX_PER_MM = 8; // ≈ 200 dpi
const PT_PER_MM = 72 / 25.4;

async function deflate(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function canvasJpeg(canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  return new Uint8Array(await blob.arrayBuffer());
}

/** Minimaler PDF-Schreiber: Objekte sammeln, Querverweistabelle am Ende. */
class PdfBuilder {
  constructor() {
    this.chunks = [];
    this.length = 0;
    this.offsets = [];
    this.write('%PDF-1.7\n%\xa1\xb3\xc5\xd7\n', true);
  }
  write(data, latin1 = false) {
    const bytes = typeof data === 'string'
      ? (latin1 ? Uint8Array.from(data, (c) => c.charCodeAt(0)) : enc.encode(data))
      : data;
    this.chunks.push(bytes);
    this.length += bytes.length;
  }
  reserve() {
    this.offsets.push(null);
    return this.offsets.length; // Objektnummer
  }
  object(num, dict, stream) {
    this.offsets[num - 1] = this.length;
    if (stream) {
      this.write(`${num} 0 obj\n<<${dict}/Length ${stream.length}>>\nstream\n`);
      this.write(stream);
      this.write('\nendstream\nendobj\n');
    } else {
      this.write(`${num} 0 obj\n<<${dict}>>\nendobj\n`);
    }
  }
  finish(rootNum, infoNum) {
    const xref = this.length;
    let s = `xref\n0 ${this.offsets.length + 1}\n0000000000 65535 f \n`;
    for (const o of this.offsets) s += `${String(o).padStart(10, '0')} 00000 n \n`;
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    s += `trailer\n<</Size ${this.offsets.length + 1}/Root ${rootNum} 0 R/Info ${infoNum} 0 R/ID[<${id}><${id}>]>>\nstartxref\n${xref}\n%%EOF\n`;
    this.write(s);
    const out = new Uint8Array(this.length);
    let o = 0;
    for (const c of this.chunks) { out.set(c, o); o += c.length; }
    return out;
  }
}

function pdfDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Einfache PDF aus Canvas-Seiten (z. B. die Scan-Vorlage). */
export async function canvasesToPdf(canvases, wMm, hMm) {
  const pdf = new PdfBuilder();
  const catalog = pdf.reserve();
  const pagesObj = pdf.reserve();
  const info = pdf.reserve();
  const wPt = +(wMm * PT_PER_MM).toFixed(2), hPt = +(hMm * PT_PER_MM).toFixed(2);
  const kids = [];
  for (const canvas of canvases) {
    const img = pdf.reserve();
    pdf.object(img, `/Type/XObject/Subtype/Image/Width ${canvas.width}/Height ${canvas.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, await canvasJpeg(canvas));
    const content = pdf.reserve();
    pdf.object(content, '', enc.encode(`q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im1 Do\nQ\n`));
    const page = pdf.reserve();
    pdf.object(page, `/Type/Page/Parent ${pagesObj} 0 R/MediaBox[0 0 ${wPt} ${hPt}]/Resources<</XObject<</Im1 ${img} 0 R>>>>/Contents ${content} 0 R`);
    kids.push(`${page} 0 R`);
  }
  pdf.object(pagesObj, `/Type/Pages/Count ${kids.length}/Kids[${kids.join(' ')}]`);
  pdf.object(catalog, `/Type/Catalog/Pages ${pagesObj} 0 R`);
  pdf.object(info, `/Creator(Handschrift-Generator)/Title(Handschrift-Vorlage)/CreationDate(${pdfDate()})`);
  return pdf.finish(catalog, info);
}

/**
 * @returns {Promise<{ bytes: Uint8Array, strokeCount: number, samsung: boolean }>}
 */
export async function buildCompatiblePdf(doc, glyphs, settings, onProgress) {
  const pdf = new PdfBuilder();
  const catalog = pdf.reserve();
  const pagesObj = pdf.reserve();
  const info = pdf.reserve();

  // Samsung-Notes-Notiz einbetten (falls gezeichnete Striche vorhanden)
  const sd = await buildSdocx(doc, glyphs, settings, { tall: false });
  let pieceInfo = '';
  if (sd.strokeCount > 0) {
    const packed = await deflate(sd.bytes);
    const bin = pdf.reserve();
    pdf.object(bin, packed ? '/Filter/FlateDecode' : '', packed ?? sd.bytes);
    pieceInfo = `/PieceInfo<</SPenSDK_PAGE_LIST<</LastModified(D:)/Private<</Bin0 ${bin} 0 R/Count(1)/Length(${sd.bytes.length})>>>>>>`;
  }

  const { w, h } = doc.format;
  const wPt = +(w * PT_PER_MM).toFixed(2);
  const hPt = +(h * PT_PER_MM).toFixed(2);
  const canvas = document.createElement('canvas');
  const kids = [];
  for (let i = 0; i < doc.pages.length; i++) {
    renderPageToCanvas(doc, i, glyphs, settings, PX_PER_MM, canvas);
    const jpeg = await canvasJpeg(canvas);
    const img = pdf.reserve();
    pdf.object(img, `/Type/XObject/Subtype/Image/Width ${canvas.width}/Height ${canvas.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, jpeg);
    const content = pdf.reserve();
    pdf.object(content, '', enc.encode(`q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im1 Do\nQ\n`));
    const page = pdf.reserve();
    pdf.object(page, `/Type/Page/Parent ${pagesObj} 0 R/MediaBox[0 0 ${wPt} ${hPt}]/Resources<</XObject<</Im1 ${img} 0 R>>>>/Contents ${content} 0 R/Rotate 0`);
    kids.push(`${page} 0 R`);
    onProgress?.((i + 1) / doc.pages.length);
    await new Promise((r) => setTimeout(r));
  }

  pdf.object(pagesObj, `/Type/Pages/Count ${kids.length}/Kids[${kids.join(' ')}]`);
  pdf.object(catalog, `/Type/Catalog/Pages ${pagesObj} 0 R${pieceInfo}`);
  pdf.object(info, `/Creator(Handschrift-Generator)/Producer(Handschrift-Generator)/CreationDate(${pdfDate()})`);
  return { bytes: pdf.finish(catalog, info), strokeCount: sd.strokeCount, samsung: sd.strokeCount > 0 };
}
