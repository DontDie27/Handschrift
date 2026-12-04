// Export als Samsung-Notes-Datei (.sdocx) mit echten, einzeln radierbaren Stiftstrichen.
//
// Format-Grundlage: öffentliche Reverse-Engineering-Dokumentation des .sdocx-Formats
// (github.com/twangodev/sdocx, docs/reverse-engineering/file-format.md, und
// github.com/bxff/samsung-notes-format, MIT). Die Notiz-Metadaten (note.note, end_tag.bin)
// stammen aus einer Beispieldatei des MIT-lizenzierten bxff-Projekts und werden nur in
// Seitenhöhe, Zeitstempeln und Prüfsumme angepasst. Seiten, Ebenen und Striche baut
// dieses Modul selbst und berechnet alle Prüfsummen (SHA-256) neu.
//
// Aufbau der Datei (ZIP, unkomprimiert):
//   pageIdInfo.dat, <uuid>.page …, media/mediaInfo.dat, note.note, end_tag.bin
//   + nach dem ZIP-Ende eine zweite Kopie von end_tag.bin

import { PAGE_FORMATS } from './settings.js';
import { pageStrokeList } from './renderer.js';
import { densify } from './vectorize.js';
import { tinted } from './glyph.js';

const NOTE_TEMPLATE_B64 =
  'BwMAAAQIAAAABICODACgDwAAAAABAAAA+sByA6tABgAOhDMFq0AGAKAFAADoDwAAAAAAACAAAACgDwAAVQEAAGkAAAAAAAAAAAACvwEEAAAAAKAPAAAkADIzZmExNmM4LWE0ODAtMTFmMC05MWIyLTkzYmFkMWQ2NzhmYS3BcgOrQAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEIAAAAGABsAAAABAAEMAAAAAAQAAAAAAAAAABMAAAABAAIAAAD/AAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAAAAJsAAAAHAD4AAAABBAQBAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWQAAAA4AAABUAGgAaQBzAEkAcwBUAGgAZQBUAGkAdABsAGUAAAAAAAEAAAAUAAYAAAAAAAAAAQAAAAAAAAAAAAAAAABwQQAAAAAAAHBBAAAAAAAAAAAAAAAAAAAADwAAAAIAAAAAAAEAAgAAbgEAAGkAAAAAAAAAAAACvwEEAAAAAKAPAAAkADIzZmExZGJjLWE0ODAtMTFmMC1iNTEyLWM3OTg5MWI5YzJhZZnBcgOrQAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEIAAAAGABsAAAABAAEMAAAAAAQAAAAAAAAAABMAAAABAAIAAAD/AAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAAAALQAAAAHAD4AAAABBAQBIAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcQAAAAAAAAACAAAAGAADAAAAAAAAAAAAAAABAAAAAACIQQAAAAAYAAEAAAAAAAAAAAAAAAEAAAAlJSX/AAAAAAEAAAAUAAMAAAAAAAAAAQAAAAAAAAAAAAAAAACAQQAAIEEAAIBBAAAgQQAAAAAAAAAAAAAAAg8AAAACAAAAAAABAAIAAAAAAAD/////AAAAAAAAAACGAAAAAgABAAAACQAxADgAOwAwADsAMQAwADAAOwAAAAAAMwBjAG8AbQAuAHMAYQBtAHMAdQBuAGcALgBhAG4AZAByAG8AaQBkAC4AcwBkAGsALgBwAGUAbgAuAHAAZQBuAC4AcAByAGUAbABvAGEAZAAuAEYAbwB1AG4AdABhAGkAbgBQAGUAbgAAAAAAngAAADMAYwBvAG0ALgBzAGEAbQBzAHUAbgBnAC4AYQBuAGQAcgBvAGkAZAAuAHMAZABrAC4AcABlAG4ALgBwAGUAbgAuAHAAcgBlAGwAbwBhAGQALgBGAG8AdQBuAHQAYQBpAG4AUABlAG4AMzMjQf9fM/8BAAAAAAAAAAAAHgAAAAEAAAAAAAAAAAAAAA8PY0PNzEw/AACAPwAAEAACAAAAAgAAAJHWp35n4kLhiafR7NWglCmDkfibnuy3jJN5CKjgEcf/';
const END_TAG_TEMPLATE_B64 =
  'kgCgDwAAAAAOhDMFq0AGAAAAAAAAAKAFAAAAgH5FAAD//////////wAAoA8AAPrAcgOrQAYAAAAAAAEAAAAAAAAAAAAAAAAA+sByA6tABgD6wHIDq0AGAAAAAAAAAAAAAAACAAAAAgAAAP//////////AAAAAAAAAAAAAAAARG9jdW1lbnQgZm9yIFMtUGVuIFNESw==';

const NOTE_WIDTH = 1440; // Samsung-Notes-Seitenbreite in Einheiten
const FORMAT_VERSION = 4000;
const PAGE_SIGNATURE = 'Page for SAMSUNG S-Pen SDK';
const PEN_ADVANCED_ID = 1; // Verweise in die Stift-Tabelle von note.note (Füller)
const PEN_NAME_ID = 0;
const DEFAULT_TILT = 0.6556125283241272;
const DEFAULT_ORIENTATION = -0.7169601321220398;

// ---------------------------------------------------------------- Hilfsmittel

class ByteWriter {
  constructor(size = 1024) {
    this.buf = new Uint8Array(size);
    this.view = new DataView(this.buf.buffer);
    this.pos = 0;
  }
  #ensure(n) {
    if (this.pos + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.pos + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf);
    this.buf = next;
    this.view = new DataView(next.buffer);
  }
  u8(v) { this.#ensure(1); this.view.setUint8(this.pos, v); this.pos += 1; return this; }
  u16(v) { this.#ensure(2); this.view.setUint16(this.pos, v, true); this.pos += 2; return this; }
  i16(v) { this.#ensure(2); this.view.setInt16(this.pos, v, true); this.pos += 2; return this; }
  u32(v) { this.#ensure(4); this.view.setUint32(this.pos, v >>> 0, true); this.pos += 4; return this; }
  i32(v) { this.#ensure(4); this.view.setInt32(this.pos, v, true); this.pos += 4; return this; }
  f32(v) { this.#ensure(4); this.view.setFloat32(this.pos, v, true); this.pos += 4; return this; }
  f64(v) { this.#ensure(8); this.view.setFloat64(this.pos, v, true); this.pos += 8; return this; }
  i64(v) { this.#ensure(8); this.view.setBigInt64(this.pos, BigInt(v), true); this.pos += 8; return this; }
  bytes(b) { this.#ensure(b.length); this.buf.set(b, this.pos); this.pos += b.length; return this; }
  utf16(s) { this.u16(s.length); for (let i = 0; i < s.length; i++) this.u16(s.charCodeAt(i)); return this; }
  ascii(s) { for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i)); return this; }
  patchU32(at, v) { this.view.setUint32(at, v >>> 0, true); }
  result() { return this.buf.slice(0, this.pos); }
}

const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const utf8 = (s) => new TextEncoder().encode(s);

async function sha256(...parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const all = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  return new Uint8Array(await crypto.subtle.digest('SHA-256', all));
}

/** Samsung-Notes-Identitäts-Hash: SHA256(UTF8(id + Dezimal-Zeitstempel)). */
const identityHash = (id, time) => sha256(utf8(id + String(time)));

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Vorzeichen + Betrag, Festkomma (Q10.5 für Koordinaten, Q3.12 für Druck). */
function signedMagnitude(delta, scale) {
  const mag = Math.min(0x7fff, Math.round(Math.abs(delta) * scale));
  return delta < 0 && mag > 0 ? 0x8000 | mag : mag;
}

function hexToBGRA(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, 0xff];
}

// ---------------------------------------------------------------- Geometrie

/**
 * Wandelt das Layout (mm) in Striche mit Seitenkoordinaten um
 * (gleiche Transformation wie die Seitendarstellung, siehe itemStrokes).
 */
function pageStrokes(page, glyphs, k) {
  return pageStrokeList(page, glyphs, k).filter((st) => st.points.length);
}

// ---------------------------------------------------------------- Strich-Objekt

async function strokeObject(stroke, { colorBGRA: baseColor, ink, penSize, time, pageW, pageH }) {
  const colorBGRA = stroke.tint ? hexToBGRA(tinted(ink, stroke.tint)) : baseColor;
  // Koordinaten auf 1/32 quantisieren, Deltas aus quantisierten Absolutwerten (kein Drift)
  // Dichte Stiftpunkte (≤ 1,5 Einheiten), sonst zeichnet Samsungs Füller gepunktete Linien
  let pts = densify(stroke.points, 1.5);
  if (pts.length === 1) pts = [pts[0], [pts[0][0] + 0.05, pts[0][1] + 0.05, pts[0][2]]];
  const n = pts.length;
  const q = pts.map(([x, y]) => [Math.round(x * 32), Math.round(y * 32)]);
  const pressures = pts.map(([, , p]) => 0.12 + 0.3 * p);
  const half = penSize / 2;
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const [x, y] of q) {
    l = Math.min(l, x / 32); r = Math.max(r, x / 32);
    t = Math.min(t, y / 32); b = Math.max(b, y / 32);
  }
  const id = uuid();

  // --- Basis-Frame (Typ 0, 121 Bytes)
  const base = new ByteWriter(128);
  base.u32(121).i16(0).u32(105)
    .u8(2).u16(0x01bf) // drehbar, auswählbar, verschiebbar, sichtbar, …
    .u8(4).u32(0x6000) // Zusatzfelder: Einfügezeit, Besitzer-Abmessungen
    .u32(FORMAT_VERSION)
    .u16(36).bytes(utf8(id))
    .i64(time)
    .f64(l - half).f64(t - half).f64(r + half).f64(b + half)
    .i32(0).u8(0)
    .i64(time).u32(pageW).u32(pageH);

  // --- Strich-Frame (Typ 1)
  const s = new ByteWriter(64 + n * 16);
  s.u32(0).i16(1).u32(0) // Größe und Offset werden nachgetragen
    .u8(2).u16(0x425) // komprimiert + Neigung + ms-Zeitstempel (wie Samsung Notes selbst)
    .u8(4).u32(0x258e) // Stil-Felder wie in echten Notizen
    .u16(n)
    .f64(q[0][0] / 32).f64(q[0][1] / 32);
  for (let i = 1; i < n; i++) {
    s.u16(signedMagnitude((q[i][0] - q[i - 1][0]) / 32, 32));
    s.u16(signedMagnitude((q[i][1] - q[i - 1][1]) / 32, 32));
  }
  // Druck: ebenfalls quantisiert akkumulieren
  s.f32(pressures[0]);
  let acc = Math.fround(pressures[0]);
  for (let i = 1; i < n; i++) {
    const word = signedMagnitude(pressures[i] - acc, 4096);
    acc += ((word & 0x8000 ? -1 : 1) * (word & 0x7fff)) / 4096;
    s.u16(word);
  }
  s.i32(0);
  for (let i = 1; i < n; i++) s.u16(6); // 6 ms zwischen Punkten
  s.f32(DEFAULT_TILT);
  for (let i = 1; i < n; i++) s.u16(0);
  s.f32(DEFAULT_ORIENTATION);
  for (let i = 1; i < n; i++) s.u16(0);
  s.u8(2).u8(0); // Eingabe: Stift
  const flexOffset = s.pos;
  s.i32(PEN_ADVANCED_ID)
    .bytes(colorBGRA)
    .f32(penSize)
    .i32(PEN_NAME_ID)
    .f32(penSize)
    .i32(1)
    .f32(2.6);
  s.patchU32(0, s.pos);
  s.view.setUint32(6, flexOffset, true);

  const payload = new Uint8Array(121 + s.pos);
  payload.set(base.result(), 0);
  payload.set(s.result(), 121);
  const hash = await identityHash(id, time);

  const rec = new ByteWriter(payload.length + 40);
  rec.u8(1).u16(0).u32(payload.length + 32).bytes(payload).bytes(hash);
  return { bytes: rec.result(), hash, bbox: [l - half, t - half, r + half, b + half] };
}

// ---------------------------------------------------------------- Seite

async function buildPage(strokes, opts) {
  const { pageW, pageH, time } = opts;
  const pageId = uuid();
  const layerId = uuid();
  const objects = [];
  for (const st of strokes) objects.push(await strokeObject(st, opts));

  let bl = Infinity, bt = Infinity, br = -Infinity, bb = -Infinity;
  for (const o of objects) {
    bl = Math.min(bl, o.bbox[0]); bt = Math.min(bt, o.bbox[1]);
    br = Math.max(br, o.bbox[2]); bb = Math.max(bb, o.bbox[3]);
  }
  if (!objects.length) { bl = bt = br = bb = 0; }

  const w = new ByteWriter(4096);
  // Kopf
  w.u32(0).u32(128) // layer_offset (nachgetragen), flexible Felder ab 128
    .u8(4).u32(0)
    // Inhaltsrechteck, Hintergrundmodus, -farbe, -breite (+ Vorlagentyp, Bit 9)
    .u8(4).u32(opts.templateType ? 0x271 : 0x71)
    .u32(0).u32(pageW).u32(pageH).u32(0).u32(0)
    .utf16(pageId)
    .i64(time)
    .u32(FORMAT_VERSION).u32(FORMAT_VERSION);
  w.f64(bl - 9).f64(bt - 9).f64(br + 9).f64(bb + 9)
    .u32(3)
    .bytes([0xfc, 0xfc, 0xfc, 0xff])
    .u32(pageW);
  // Vorlagentyp 1 = Samsung-eigene Linien (gemessen an einer echten Notiz).
  // Samsung Notes zeichnet die Linien dann selbst; sie sind nicht radierbar.
  if (opts.templateType) w.u32(opts.templateType);
  w.patchU32(0, w.pos);

  // Ebene
  w.u16(1).u16(0);
  const layerStart = w.pos;
  w.u32(98).u32(layerStart + 16)
    .u8(1).u8(0x02)
    .u8(1).u8(0x18)
    .u32(0)
    .utf16(layerId)
    .i64(time);
  w.u32(objects.length);
  for (const o of objects) w.bytes(o.bytes);
  const layerHash = await sha256(...objects.map((o) => o.hash), await identityHash(layerId, time));
  w.bytes(layerHash);
  const pageHash = await sha256(layerHash, await identityHash(pageId, time));
  w.bytes(pageHash);
  w.ascii(PAGE_SIGNATURE);

  return { id: pageId, hash: pageHash, bytes: w.result() };
}

// ---------------------------------------------------------------- ZIP

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(data) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipStore(entries, date = new Date()) {
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const out = new ByteWriter(entries.reduce((n, e) => n + e.data.length + 120, 256));
  const central = [];
  for (const { name, data } of entries) {
    const nameBytes = utf8(name);
    const crc = crc32(data);
    const offset = out.pos;
    out.u32(0x04034b50).u16(20).u16(0).u16(0).u16(dosTime).u16(dosDate)
      .u32(crc).u32(data.length).u32(data.length).u16(nameBytes.length).u16(0)
      .bytes(nameBytes).bytes(data);
    central.push({ nameBytes, crc, size: data.length, offset });
  }
  const cdStart = out.pos;
  for (const c of central) {
    out.u32(0x02014b50).u16(20).u16(20).u16(0).u16(0).u16(dosTime).u16(dosDate)
      .u32(c.crc).u32(c.size).u32(c.size).u16(c.nameBytes.length).u16(0).u16(0)
      .u16(0).u16(0).u32(0).u32(c.offset).bytes(c.nameBytes);
  }
  const cdSize = out.pos - cdStart;
  out.u32(0x06054b50).u16(0).u16(0).u16(central.length).u16(central.length)
    .u32(cdSize).u32(cdStart).u16(0);
  return out;
}

// ---------------------------------------------------------------- Öffentliche API

/**
 * Baut eine .sdocx-Datei aus dem Layout.
 * @returns {Promise<{ bytes: Uint8Array, strokeCount: number, skipped: string[] }>}
 */
/**
 * insert = true: Version „zum Einfügen“ in eine vorhandene Notiz – ohne eigene Linien,
 * Schrift oben an den Seitenanfang gerückt, Seite nur so hoch wie nötig. In Samsung Notes
 * öffnen, mit dem Lasso alles kopieren und in der eigenen Notiz einfügen.
 */
export async function buildSdocx(doc, glyphs, settings, { tall = true, insert = false } = {}) {
  const format = doc.format ?? PAGE_FORMATS.a4;
  const pageW = NOTE_WIDTH;
  const k = pageW / format.w; // Einheiten pro mm
  // Samsung Notes zeigt eine Notiz als EINE lange Seite (echte Notizen: 1440 × 4072 = 2 × A4).
  // Mehrere Seiten werden darum untereinander auf eine hohe Seite gesetzt. Bei Samsung-Linien
  // ist der Versatz ein Vielfaches des Linienabstands, damit auch Seite 2+ auf den Linien steht.
  const lined = settings.paper === 'samsung-lined';
  const ls = 9.45 * (format.w / 210);
  const pageStep = lined ? Math.round(format.h / ls) * ls : format.h; // mm
  let pageH = Math.round(((tall ? doc.pages.length - 1 : 0) * pageStep + format.h) * k);
  const time = Date.now() * 1000; // Mikrosekunden wie Samsung Notes
  const colorBGRA = hexToBGRA(settings.inkColor);

  // Stiftbreite: Mittelwert der Strichbreiten in Seiteneinheiten
  const templateType = settings.paper === 'samsung-lined' && !insert ? 1 : 0;
  const opts = { colorBGRA, ink: settings.inkColor, time, pageW, pageH, penSize: 3, templateType };
  // tall: alle Seiten untereinander auf einer hohen Seite (Samsung-Notes-Datei);
  // sonst eine Samsung-Seite je PDF-Seite (in der kompatiblen PDF eingebettet, wie bisher)
  const groups = tall ? [doc.pages] : doc.pages.map((pg) => [pg]);
  const pages = [];
  let strokeCount = 0;
  for (const group of groups) {
    const all = [];
    group.forEach((page, i) => {
      const oy = i * pageStep * k;
      for (const st of pageStrokes(page, glyphs, k)) {
        all.push(oy ? { ...st, points: st.points.map(([x, y, pr]) => [x, y + oy, pr]) } : st);
      }
    });
    if (insert && all.length) {
      // Schrift an den Seitenanfang rücken, Seite auf den Inhalt kürzen (mind. eine A4-Höhe)
      let minY = Infinity, maxY = -Infinity;
      for (const st of all) for (const [, y] of st.points) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
      const dy = 40 - minY;
      for (let j = 0; j < all.length; j++) all[j] = { ...all[j], points: all[j].points.map(([x, y, pr]) => [x, y + dy, pr]) };
      pageH = Math.max(Math.round(format.h * k), Math.ceil(maxY + dy + 80));
      opts.pageH = pageH;
    }
    strokeCount += all.length;
    const avgWidth = all.length ? all.reduce((a, s) => a + s.width, 0) / all.length : 3;
    opts.penSize = Math.max(1, Math.round(avgWidth * 1.15 * 10) / 10);
    pages.push(await buildPage(all, opts));
  }

  // note.note: Seitenhöhe + Zeitstempel setzen, Prüfsumme neu berechnen
  const note = fromB64(NOTE_TEMPLATE_B64);
  const nv = new DataView(note.buffer);
  nv.setBigInt64(24, BigInt(time), true); // erstellt
  nv.setBigInt64(32, BigInt(time), true); // geändert
  nv.setUint32(40, pageW, true);
  nv.setUint32(44, pageH, true);
  const noteHash = await sha256(note.subarray(0, note.length - 32));
  note.set(noteHash, note.length - 32);

  // pageIdInfo.dat
  const info = new ByteWriter(64 + pages.length * 110);
  info.bytes(noteHash).u16(pages.length);
  for (const p of pages) info.utf16(p.id).bytes(p.hash);

  // media/mediaInfo.dat: leer
  const media = new ByteWriter(16);
  media.u32(5304).u16(0).ascii('EOFX');

  // end_tag.bin
  const end = fromB64(END_TAG_TEMPLATE_B64);
  const ev = new DataView(end.buffer);
  ev.setBigInt64(8, BigInt(time), true);
  ev.setUint32(22, pageW, true);
  ev.setFloat32(26, pageH, true);
  ev.setBigInt64(46, BigInt(time), true);
  ev.setBigInt64(72, BigInt(time), true);
  ev.setBigInt64(80, BigInt(time), true);

  const zip = zipStore([
    { name: 'pageIdInfo.dat', data: info.result() },
    ...pages.map((p) => ({ name: `${p.id}.page`, data: p.bytes })),
    { name: 'media/mediaInfo.dat', data: media.result() },
    { name: 'note.note', data: note },
    { name: 'end_tag.bin', data: end },
  ]);
  zip.bytes(end); // zweite Kopie nach dem ZIP-Ende, wie Samsung Notes es schreibt

  const skipped = [...new Set(doc.pages.flatMap((p) => p.items.filter((i) => i.type === 'fallback').map((i) => i.char)))];
  return { bytes: zip.result(), strokeCount, skipped };
}
