// Einstiegspunkt: verdrahtet die Abschnitte und die Vorschau.
import { state, on, setText, setSetting, clearGlyphs, importGlyphs } from './store.js';
import { initLetters, selectChar } from './ui-letters.js';
import { initSettings } from './ui-settings.js';
import { layoutDocument, renderPageToCanvas } from './renderer.js';
import { exportPdf, exportPng, exportHandwriting, exportSamsungNotes, exportNotability } from './export.js';
import { INK_SWATCHES } from './settings.js';
import { toast } from './ui-toast.js';
import { initPwa } from './pwa.js';
import { initScan } from './ui-scan.js';

const $ = (s) => document.querySelector(s);
const SAMPLE_TEXT = `Liebe Grüße aus Hamburg!

Das hier ist ein Beispieltext. Zeichne erst ein paar Buchstaben, dann erscheint er in deiner eigenen Handschrift. Zeichen, die noch fehlen, werden mit einer Ersatzschrift gezeigt.`;

let doc = null;
let page = 0;
let renderTimer = null;

function scheduleRender(delay = 120) {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, delay);
}

function render() {
  doc = layoutDocument(state.text, state.glyphs, state.settings);
  page = Math.min(page, doc.pages.length - 1);
  const canvas = $('#preview');
  const k = Math.min(6, ((canvas.parentElement.clientWidth || 600) * (window.devicePixelRatio || 1)) / doc.format.w);
  renderPageToCanvas(doc, page, state.glyphs, state.settings, k, canvas);
  canvas.style.aspectRatio = `${doc.format.w} / ${doc.format.h}`;
  $('#page-info').textContent = `Seite ${page + 1} von ${doc.pages.length}`;
  $('#btn-page-prev').disabled = page === 0;
  $('#btn-page-next').disabled = page >= doc.pages.length - 1;
  renderMissing(doc.missing);
}

function renderMissing(missing) {
  const box = $('#missing');
  box.hidden = missing.length === 0;
  if (!missing.length) return;
  const list = $('#missing-list');
  list.replaceChildren(
    ...missing.slice(0, 40).map((ch) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = ch;
      b.title = `„${ch}“ jetzt zeichnen`;
      b.addEventListener('click', () => {
        selectChar(ch);
        $('#section-letters').scrollIntoView({ behavior: 'smooth' });
      });
      return b;
    })
  );
  if (missing.length > 40) list.append(` … +${missing.length - 40}`);
}

function initText() {
  const ta = $('#text');
  ta.value = state.text;
  const count = () => ($('#char-count').textContent = `${ta.value.length} Zeichen`);
  count();
  ta.addEventListener('input', () => { setText(ta.value); count(); });
  $('#btn-sample').addEventListener('click', () => { ta.value = SAMPLE_TEXT; setText(ta.value); count(); });
  $('#btn-clear-text').addEventListener('click', () => { ta.value = ''; setText(''); count(); ta.focus(); });
}

function initPreview() {
  $('#btn-page-prev').addEventListener('click', () => { page--; render(); });
  $('#btn-page-next').addEventListener('click', () => { page++; render(); });
  $('#btn-shuffle').addEventListener('click', () => setSetting('seed', (state.settings.seed + 1) % 1e9));
  $('#btn-png').addEventListener('click', () => {
    render();
    exportPng(doc, page, state.glyphs, state.settings);
  });
  $('#btn-pdf').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    render();
    if (doc.missing.length && Object.keys(state.glyphs).length) {
      const ok = confirm(`Diese Zeichen sind noch nicht gezeichnet: ${doc.missing.join(' ')}\n\nIn der PDF erscheinen sie in Ersatzschrift, in Samsung Notes fehlen sie. Trotzdem exportieren?`);
      if (!ok) return;
    }
    btn.disabled = true;
    try {
      const r = await exportPdf(doc, state.glyphs, state.settings, (p) => (btn.textContent = `PDF … ${Math.round(p * 100)} %`));
      toast(r.samsung ? 'PDF erstellt (mit Samsung-Notes-Daten)' : 'PDF erstellt');
    } catch (err) {
      toast(err.message, { error: true });
    } finally {
      btn.disabled = false;
      btn.textContent = 'PDF herunterladen';
    }
  });
  $('#btn-sdocx').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    render();
    if (doc.missing.length) {
      const ok = confirm(`Diese Zeichen sind noch nicht gezeichnet und fehlen in der Samsung-Notes-Datei: ${doc.missing.join(' ')}\n\nTrotzdem exportieren?`);
      if (!ok) return;
    }
    btn.disabled = true;
    try {
      const r = await exportSamsungNotes(doc, state.glyphs, state.settings);
      toast(`Samsung-Notes-Datei erstellt (${r.strokeCount} Striche)`);
    } catch (err) {
      toast(err.message, { error: true });
    } finally {
      btn.disabled = false;
    }
  });
  $('#btn-notability').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    render();
    if (doc.missing.length) {
      const ok = confirm(`Diese Zeichen sind noch nicht gezeichnet und fehlen in der Notability-Notiz: ${doc.missing.join(' ')}\n\nTrotzdem exportieren?`);
      if (!ok) return;
    }
    btn.disabled = true;
    try {
      const r = await exportNotability(doc, state.glyphs, state.settings);
      toast(`Notability-Notiz erstellt (${r.strokeCount} Striche)`);
    } catch (err) {
      toast(err.message, { error: true });
    } finally {
      btn.disabled = false;
    }
  });
  initExportSwatches();
  new ResizeObserver(() => scheduleRender(60)).observe($('#preview').parentElement);
}

function initExportSwatches() {
  const box = $('#export-swatches');
  const buttons = INK_SWATCHES.map(([color, name]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.setProperty('--c', color);
    b.title = name;
    b.setAttribute('aria-label', name);
    b.dataset.color = color;
    b.addEventListener('click', () => setSetting('inkColor', color));
    return b;
  });
  const custom = document.createElement('input');
  custom.type = 'color';
  custom.className = 'swatch-custom';
  custom.title = 'Eigene Farbe';
  custom.setAttribute('aria-label', 'Eigene Farbe');
  custom.addEventListener('input', () => setSetting('inkColor', custom.value));
  box.append(...buttons, custom);
  const sync = () => {
    custom.value = state.settings.inkColor;
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.color === state.settings.inkColor));
  };
  sync();
  on('settings', sync);
}

function initBackup() {
  $('#btn-export').addEventListener('click', () => exportHandwriting(state.glyphs, state.settings, state.customPresets));
  const file = $('#import-file');
  $('#btn-import').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try {
      importGlyphs(JSON.parse(await f.text()), { merge: true });
      toast('Handschrift geladen');
    } catch (err) {
      toast(`Import fehlgeschlagen: ${err.message}`, { error: true });
    }
  });
  $('#btn-wipe').addEventListener('click', () => {
    if (confirm('Wirklich alle gezeichneten Buchstaben löschen? Das kann nicht rückgängig gemacht werden.')) {
      clearGlyphs();
      toast('Alle Buchstaben gelöscht');
    }
  });
}

on('storage-error', () => toast('Speicher voll: Bitte Handschrift exportieren.', { error: true }));
on('glyphs', () => scheduleRender());
on('settings', () => scheduleRender(40));
on('text', () => scheduleRender());

initLetters();
initSettings($('#settings'));
initText();
initPreview();
initBackup();
initPwa();
initScan();
render();
