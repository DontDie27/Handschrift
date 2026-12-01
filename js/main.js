// Einstiegspunkt: verdrahtet die Abschnitte und die Vorschau.
import { state, on, setText, setSetting, clearGlyphs, importGlyphs } from './store.js';
import { initLetters, selectChar } from './ui-letters.js';
import { initSettings } from './ui-settings.js';
import { layoutDocument, renderPageToCanvas } from './renderer.js';
import { exportPdf, exportPng, exportHandwriting } from './export.js';
import { toast } from './ui-toast.js';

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
    btn.disabled = true;
    try {
      await exportPdf(doc, state.glyphs, state.settings, (p) => (btn.textContent = `PDF … ${Math.round(p * 100)} %`));
      toast('PDF erstellt');
    } catch (err) {
      toast(err.message, { error: true });
    } finally {
      btn.disabled = false;
      btn.textContent = 'PDF herunterladen';
    }
  });
  new ResizeObserver(() => scheduleRender(60)).observe($('#preview').parentElement);
}

function initBackup() {
  $('#btn-export').addEventListener('click', () => exportHandwriting(state.glyphs, state.settings));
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
render();
