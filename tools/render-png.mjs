#!/usr/bin/env node
// Rendert einen Text mit deiner Handschrift als PNG – mit genau demselben Generator wie die App
// (js/renderer.js), lokal im Headless-Browser. Für die Verbesserungs-Schleife (Blindtest-Bilder).
//
// Aufruf (im Repository-Ordner):
//   node tools/render-png.mjs --data meine-handschrift.json --text tools/beispieltext.txt --out bild.png
//
// Optionen:
//   --data FILE        Export aus der App (Einstellungen → Sicherung → Exportieren), Pflicht
//   --text FILE        Textdatei (UTF-8); Zeilenumbrüche werden genau übernommen. Alternativ --string "…"
//   --out FILE         Ziel-PNG (Standard: bild.png)
//   --width PX         Breite des Bildes (Standard 1570)
//   --pen N            Stiftdicke 0.15–1.5 (Standard 0.24 = wie im Original gemessen)
//   --flow N           „Strichstärke variieren“ 0–5 (Standard 4)
//   --drift N          „Schräge Zeilen“ 0–5 (Standard 4)
//   --line-ratio N     Zeilenabstand als Anteil der längsten Zeile (Standard 0.049 = wie Original)
//   --line-spacing MM  fester Zeilenabstand in mm (statt --line-ratio)
//   --seed N           Zufalls-Seed (anderes Schriftbild bei gleichem Text)
//   --set key=value    beliebige weitere Einstellung, mehrfach möglich (z. B. --set messiness=3)
//   --ink #RRGGBB      Schriftfarbe (Standard #111111)
//
// Benötigt: Node.js ≥ 18 und Playwright mit Chromium:
//   npm install --no-save playwright && npx playwright install chromium
//
// Wichtig: Deine Handschrift-Datei NICHT ins (öffentliche) Repository committen –
// meine-handschrift*.json steht in .gitignore.

import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- Argumente
const args = process.argv.slice(2);
const opt = { out: 'bild.png', width: 1570, pen: 0.24, flow: 4, drift: 4, lineRatio: 0.049, ink: '#111111', set: {} };
for (let i = 0; i < args.length; i++) {
  const a = args[i], v = () => args[++i];
  if (a === '--data') opt.data = v();
  else if (a === '--text') opt.textFile = v();
  else if (a === '--string') opt.text = v();
  else if (a === '--out') opt.out = v();
  else if (a === '--width') opt.width = Number(v());
  else if (a === '--pen') opt.pen = Number(v());
  else if (a === '--flow') opt.flow = Number(v());
  else if (a === '--drift') opt.drift = Number(v());
  else if (a === '--line-ratio') opt.lineRatio = Number(v());
  else if (a === '--line-spacing') opt.lineSpacing = Number(v());
  else if (a === '--seed') opt.set.seed = Number(v());
  else if (a === '--ink') opt.ink = v();
  else if (a === '--set') { const [k, ...rest] = v().split('='); const val = rest.join('='); opt.set[k] = isNaN(Number(val)) ? val : Number(val); }
  else if (a === '-h' || a === '--help') { console.log(await readFile(fileURLToPath(import.meta.url), 'utf8').then((s) => s.split('\n').slice(1, 25).join('\n'))); process.exit(0); }
  else { console.error(`Unbekannte Option: ${a}`); process.exit(1); }
}
if (!opt.data) { console.error('Fehlt: --data meine-handschrift.json (Export aus der App)'); process.exit(1); }
if (opt.textFile) opt.text = (await readFile(opt.textFile, 'utf8')).replace(/\r/g, '').replace(/\n+$/, '');
if (!opt.text) { console.error('Fehlt: --text DATEI oder --string "…"'); process.exit(1); }

const data = JSON.parse(await readFile(opt.data, 'utf8'));
if (!data.glyphs) { console.error('Die Datei enthält keine Handschrift (Feld „glyphs“ fehlt). Bitte aus der App exportieren.'); process.exit(1); }

// ---------------------------------------------------------------- Mini-Webserver für die App-Dateien
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const file = join(ROOT, path === '/' ? 'index.html' : path);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

// ---------------------------------------------------------------- Rendern im Browser
let chromium;
try {
  try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(import.meta.url)('playwright')); }
} catch {
  console.error('Playwright fehlt: npm install --no-save playwright && npx playwright install chromium');
  server.close(); process.exit(1);
}
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/');
  await page.evaluate((d) => {
    localStorage.clear();
    localStorage.setItem('hs.glyphs.v1', JSON.stringify(d.glyphs));
    localStorage.setItem('hs.settings.v1', JSON.stringify(d.settings ?? {}));
  }, data);
  await page.reload();
  await page.waitForTimeout(300);

  const result = await page.evaluate(async (o) => {
    const R = await import('/js/renderer.js');
    const { state } = await import('/js/store.js');
    // Gespeicherte Einstellungen + Bild-Einstellungen; breite Seite, damit nur die Zeilenumbrüche
    // aus dem Text gelten (kein automatischer Umbruch)
    const baseSet = {
      ...state.settings, inkFlow: o.flow, penScale: o.pen, lineDrift: o.drift,
      paper: 'blank', paperColor: '#ffffff', inkColor: o.ink, marginLeft: 10, marginRight: 5, ...o.set,
    };
    const K = 12; // px pro mm beim Zeichnen; danach auf die Zielbreite skaliert
    const longestLine = (doc) => {
      const by = new Map();
      for (const it of doc.pages[0].items) if (it.type === 'glyph') {
        const k = Math.round(it.y / 20);
        const e = by.get(k) ?? [Infinity, -Infinity];
        by.set(k, [Math.min(e[0], it.x), Math.max(e[1], it.x + it.adv * it.em * it.scale)]);
      }
      return Math.max(...[...by.values()].map(([a, b]) => b - a));
    };
    let lineSpacing = o.lineSpacing;
    if (!lineSpacing) {
      const probe = R.layoutDocument(o.text, state.glyphs, { ...baseSet, lineSpacing: 20 });
      lineSpacing = +(longestLine(probe) * o.lineRatio).toFixed(2);
    }
    const set = { ...baseSet, lineSpacing };
    const doc = R.layoutDocument(o.text, state.glyphs, set);
    const canvas = R.renderPageToCanvas(doc, 0, state.glyphs, set, K);
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const st of R.pageStrokeList(doc.pages[0], state.glyphs, K)) for (const [x, y] of st.points) {
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
    }
    // Ränder wie im Original-Screenshot: links 5 %, rechts 1,2 % der Breite, oben/unten ~3 %
    const OUT = o.width, scale = OUT / ((r - l) / (1 - 0.05 - 0.012));
    const ml = (0.05 * OUT) / scale, mt = ((64 / 1930) * OUT) / scale, mb = ((55 / 1930) * OUT) / scale;
    const sh = b - t + mt + mb;
    const out = document.createElement('canvas');
    out.width = OUT; out.height = Math.round(sh * scale);
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, l - ml, t - mt, OUT / scale, sh, 0, 0, out.width, out.height);
    return { url: out.toDataURL('image/png'), w: out.width, h: out.height, lineSpacing, pages: doc.pages.length, missing: doc.missing };
  }, opt);

  await writeFile(opt.out, Buffer.from(result.url.split(',')[1], 'base64'));
  console.log(`${opt.out}: ${result.w} × ${result.h} px, Zeilenabstand ${result.lineSpacing} mm` +
    (result.pages > 1 ? `, ACHTUNG: ${result.pages} Seiten (nur Seite 1 gerendert)` : '') +
    (result.missing.length ? `, fehlende Zeichen (Ersatzschrift): ${result.missing.join(' ')}` : ''));
  if (errors.length) console.error('Fehler im Generator:', errors.join(' | '));
} finally {
  await browser.close();
  server.close();
}
