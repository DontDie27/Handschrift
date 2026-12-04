// Export als Notability-Notiz (.note) mit echten, einzeln radierbaren Stiftstrichen.
//
// Aufbau (analysiert an einer echten Notiz aus Notability 16.8.1 auf dem iPad):
//   <Name>/Session.plist    Apple „Keyed Archive“ (binäre Plist). Die Handschrift liegt im
//                            InkedSpatialHash: alle Striche als kubische Bézier-Kurven
//                            (Anker, Kontrollpunkt, Kontrollpunkt, Anker …) plus Breite,
//                            Breitenverlauf je Anker, Druck, Neigung, Farbe, Stil, UUID.
//   <Name>/metadata.plist   Name, Datum, UUID der Notiz
//   <Name>/thumb12x.png     Vorschaubild für die Notizliste
//   <Name>/Recordings/library.plist, leere Ordner Assets/ Images/ PDFs/ HandwritingIndex/
//
// Notability ordnet die Seiten untereinander an: Breite 574 Einheiten, US-Letter-Seiten.

import { SESSION_TEMPLATE, METADATA_TEMPLATE } from './notability-template.js';
import { pageStrokeList, renderPageToCanvas } from './renderer.js';
import { zipStore } from './sdocx.js';
import { tinted } from './glyph.js';

const DOC_WIDTH = 574;
const PAGE_HEIGHT = (DOC_WIDTH * 11) / 8.5; // US Letter, wie in der Vorlage
const APPLE_EPOCH = Date.UTC(2001, 0, 1) / 1000;

// ------------------------------------------------------------ binäre Plist (bplist00)

class UID { constructor(v) { this.v = v; } }
class Real { constructor(v) { this.v = v; } }

/** Getaggtes JSON der Vorlage → Werte für den Plist-Schreiber. */
function untag(v) {
  if (Array.isArray(v)) return v.map(untag);
  if (v && typeof v === 'object') {
    if ('u' in v && Object.keys(v).length === 1) return new UID(v.u);
    if ('r' in v && Object.keys(v).length === 1) return new Real(v.r);
    if ('d' in v && Object.keys(v).length === 1) return Uint8Array.from(atob(v.d), (c) => c.charCodeAt(0));
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = untag(x);
    return o;
  }
  return v;
}

function encodeBplist(root) {
  const objects = []; // fertig kodierte Objekte (Byte-Arrays)
  const cache = new Map(); // Strings deduplizieren

  const intBytes = (n) => {
    if (n < 0 || n > 0xffffffff) {
      const b = new Uint8Array(9); b[0] = 0x13;
      new DataView(b.buffer).setBigInt64(1, BigInt(n)); return b;
    }
    if (n <= 0xff) return Uint8Array.of(0x10, n);
    if (n <= 0xffff) return Uint8Array.of(0x11, n >> 8, n & 0xff);
    const b = new Uint8Array(5); b[0] = 0x12; new DataView(b.buffer).setUint32(1, n); return b;
  };
  const header = (type, len) => {
    if (len < 15) return Uint8Array.of((type << 4) | len);
    const i = intBytes(len); const b = new Uint8Array(1 + i.length);
    b[0] = (type << 4) | 0xf; b.set(i, 1); return b;
  };
  const concat = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  };

  // Objekte zuerst nur reservieren, Referenzen auflösen, dann kodieren (Referenzgröße steht erst am Ende fest)
  const pending = [];
  function add(value) {
    if (typeof value === 'string' && cache.has(value)) return cache.get(value);
    const idx = pending.length;
    pending.push(null);
    if (typeof value === 'string') cache.set(value, idx);
    if (Array.isArray(value)) pending[idx] = { kind: 'array', refs: value.map(add) };
    else if (value instanceof Uint8Array || value instanceof UID || value instanceof Real ||
             typeof value !== 'object' || value === null) pending[idx] = { kind: 'scalar', value };
    else {
      const keys = Object.keys(value);
      const kr = keys.map(add);
      const vr = keys.map((k) => add(value[k]));
      pending[idx] = { kind: 'dict', kr, vr };
    }
    return idx;
  }
  add(root);
  const refSize = pending.length < 256 ? 1 : pending.length < 65536 ? 2 : 4;
  const ref = (r) => {
    const b = new Uint8Array(refSize);
    for (let i = refSize - 1; i >= 0; i--) { b[i] = r & 0xff; r >>>= 8; }
    return b;
  };

  for (const p of pending) {
    if (p.kind === 'array') { objects.push(concat(header(0xa, p.refs.length), ...p.refs.map(ref))); continue; }
    if (p.kind === 'dict') { objects.push(concat(header(0xd, p.kr.length), ...p.kr.map(ref), ...p.vr.map(ref))); continue; }
    const v = p.value;
    if (v === false) objects.push(Uint8Array.of(0x08));
    else if (v === true) objects.push(Uint8Array.of(0x09));
    else if (v instanceof UID) {
      const n = v.v;
      objects.push(n <= 0xff ? Uint8Array.of(0x80, n) : n <= 0xffff ? Uint8Array.of(0x81, n >> 8, n & 0xff)
        : Uint8Array.of(0x83, n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff));
    } else if (v instanceof Real || (typeof v === 'number' && !Number.isInteger(v))) {
      const b = new Uint8Array(9); b[0] = 0x23;
      new DataView(b.buffer).setFloat64(1, v instanceof Real ? v.v : v); objects.push(b);
    } else if (typeof v === 'number') objects.push(intBytes(v));
    else if (v instanceof Uint8Array) objects.push(concat(header(0x4, v.length), v));
    else if (typeof v === 'string') {
      if (/^[\x00-\x7f]*$/.test(v)) objects.push(concat(header(0x5, v.length), Uint8Array.from(v, (c) => c.charCodeAt(0))));
      else {
        const b = new Uint8Array(v.length * 2);
        for (let i = 0; i < v.length; i++) { const c = v.charCodeAt(i); b[2 * i] = c >> 8; b[2 * i + 1] = c & 0xff; }
        objects.push(concat(header(0x6, v.length), b));
      }
    } else throw new Error('Plist: unbekannter Wert');
  }

  const magic = Uint8Array.from('bplist00', (c) => c.charCodeAt(0));
  const offsets = [];
  let pos = magic.length;
  for (const o of objects) { offsets.push(pos); pos += o.length; }
  const offSize = pos < 256 ? 1 : pos < 65536 ? 2 : 4;
  const table = new Uint8Array(offsets.length * offSize);
  offsets.forEach((o, i) => { for (let j = offSize - 1; j >= 0; j--) { table[i * offSize + j] = o & 0xff; o >>>= 8; } });
  const trailer = new Uint8Array(32);
  const tv = new DataView(trailer.buffer);
  trailer[6] = offSize; trailer[7] = refSize;
  tv.setBigUint64(8, BigInt(objects.length));
  tv.setBigUint64(16, 0n);
  tv.setBigUint64(24, BigInt(pos));
  return concat(magic, ...objects, table, trailer);
}

function archive(template, objects) {
  return encodeBplist({
    $version: template.version,
    $archiver: template.archiver,
    $top: untag(template.top),
    $objects: objects,
  });
}

// ------------------------------------------------------------ Striche → Bézier

const f32 = (arr) => new Uint8Array(new Float32Array(arr).buffer);
const i32 = (arr) => new Uint8Array(new Int32Array(arr).buffer);

/** Polylinie → kubische Bézier-Kurve (Catmull-Rom), Format wie Notability: A, C, C, A, C, C, A … */
function toBezier(pts) {
  if (pts.length === 1) pts = [pts[0], [pts[0][0] + 0.2, pts[0][1] + 0.2, pts[0][2]]];
  const out = [pts[0][0], pts[0][1]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    out.push(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6);
    out.push(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6);
    out.push(p2[0], p2[1]);
  }
  return { coords: out, anchors: pts };
}

/** Punkte ausdünnen: Notability glättet selbst, zu viele Anker machen die Datei groß. */
function simplify(pts, minDist) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const l = out[out.length - 1];
    if (Math.hypot(pts[i][0] - l[0], pts[i][1] - l[1]) >= minDist) out.push(pts[i]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function randomUUIDBytes() {
  return crypto.getRandomValues(new Uint8Array(16));
}

function inkHash(doc, glyphs, settings) {
  const k = Math.min(DOC_WIDTH / doc.format.w, PAGE_HEIGHT / doc.format.h);
  const offsetX = (DOC_WIDTH - doc.format.w * k) / 2;
  const hex = settings.inkColor.replace('#', '');
  const rgba = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), 255];

  const points = [], numPoints = [], widths = [], colors = [], styles = [], uuids = [];
  const fracWidths = [], forces = [], altitudes = [], azimuths = [];
  let anchorsTotal = 0, pointsTotal = 0, curves = 0;

  doc.pages.forEach((page, pi) => {
    const oy = pi * PAGE_HEIGHT;
    {
      for (const st of pageStrokeList(page, glyphs, k)) {
        const pts = simplify(st.points.map(([x, y, p]) => [x + offsetX, y + oy, p ?? 0.5]), 0.6);
        const { coords, anchors } = toBezier(pts);
        points.push(...coords);
        numPoints.push(coords.length / 2);
        widths.push(Math.max(0.6, st.width));
        if (st.tint) {
          const h = tinted(settings.inkColor, st.tint).replace('#', '');
          colors.push(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 255);
        } else colors.push(...rgba);
        styles.push(3); // wie in der Vorlage (Stift)
        uuids.push(...randomUUIDBytes());
        for (const [, , p] of anchors) {
          fracWidths.push(0.75 + 0.5 * p);
          forces.push(1);
          altitudes.push(Math.PI / 2);
          azimuths.push(1, 0);
        }
        anchorsTotal += anchors.length;
        pointsTotal += coords.length / 2;
        curves++;
      }
    }
  });

  return {
    fields: {
      curvespoints: f32(points),
      curvesnumpoints: i32(numPoints),
      curveswidth: f32(widths),
      curvescolors: Uint8Array.from(colors),
      curvesstyles: Uint8Array.from(styles),
      curveUUIDs: Uint8Array.from(uuids),
      curvesfractionalwidths: f32(fracWidths),
      curvesforces: f32(forces),
      curvesaltitudeangles: f32(altitudes),
      curvesazimuthunitvector: f32(azimuths),
    },
    anchorsTotal, pointsTotal, curves,
  };
}

// ------------------------------------------------------------ Öffentliche API

export async function buildNotability(doc, glyphs, settings, name = 'Handschrift') {
  const now = Date.now() / 1000 - APPLE_EPOCH;
  const ink = inkHash(doc, glyphs, settings);

  // Session.plist
  const S = untag(SESSION_TEMPLATE.objects);
  Object.assign(S[11], ink.fields);
  S[14] = ink.anchorsTotal; // numfractionalwidths
  S[15] = ink.curves; // numcurves
  S[16] = ink.pointsTotal; // numpoints
  S[93] = name;
  S[94]['NS.time'] = new Real(now);
  const session = archive(SESSION_TEMPLATE, S);

  // metadata.plist
  const M = untag(METADATA_TEMPLATE.objects);
  for (const o of M) if (o && typeof o === 'object' && 'NS.time' in o) o['NS.time'] = new Real(now);
  M[16] = name; M[18] = name;
  M[21] = crypto.randomUUID ? crypto.randomUUID().toUpperCase() : '00000000-0000-4000-8000-' + Date.now().toString(16).padStart(12, '0');
  const metadata = archive(METADATA_TEMPLATE, M);

  // Vorschaubild (576 × 756 wie in Notability)
  const page = renderPageToCanvas(doc, 0, glyphs, settings, 4);
  const thumb = document.createElement('canvas');
  thumb.width = 576; thumb.height = 756;
  const tc = thumb.getContext('2d');
  tc.fillStyle = '#fff'; tc.fillRect(0, 0, 576, 756);
  const s = Math.min(576 / page.width, 756 / page.height);
  tc.drawImage(page, (576 - page.width * s) / 2, 0, page.width * s, page.height * s);
  const png = new Uint8Array(await (await new Promise((r) => thumb.toBlob(r, 'image/png'))).arrayBuffer());

  const library = new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>application version</key>
	<string>7050</string>
	<key>library-format-version</key>
	<string>1.0</string>
	<key>recordings</key>
	<dict/>
</dict>
</plist>
`);
  const empty = new Uint8Array(0);
  const dir = `${name}/`;
  const zip = zipStore([
    { name: `${dir}Assets/`, data: empty },
    { name: `${dir}Session.plist`, data: session },
    { name: `${dir}thumb12x.png`, data: png },
    { name: `${dir}Recordings/`, data: empty },
    { name: `${dir}Recordings/library.plist`, data: library },
    { name: `${dir}metadata.plist`, data: metadata },
    { name: `${dir}Images/`, data: empty },
    { name: `${dir}PDFs/`, data: empty },
    { name: `${dir}HandwritingIndex/`, data: empty },
    { name: dir, data: empty },
  ]);
  return { bytes: zip.result(), strokeCount: ink.curves };
}
