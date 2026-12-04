// Einstiegspunkt: verdrahtet die Abschnitte und die Vorschau.
import { t, lang } from './i18n.js';
import { state, on, setText, setSetting, clearGlyphs, importGlyphs } from './store.js';
import { initLetters, selectChar } from './ui-letters.js';
import { initProfiles } from './ui-profiles.js';
import { initUpdates } from './updates.js';
import { initSettings } from './ui-settings.js';
import { layoutDocument, renderPageToCanvas } from './renderer.js';
import { exportPdf, exportPng, exportHandwriting, exportSamsungNotes, exportSamsungInsert, exportNotability, copyForSamsung } from './export.js';
import { INK_SWATCHES } from './settings.js';
import { toast } from './ui-toast.js';
import { initPwa } from './pwa.js';
import { initScan } from './ui-scan.js';
import { translateDom } from './i18n.js';
import { initNav, goTo } from './nav.js';
import { initAppSettings } from './ui-app-settings.js';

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
  $('#page-info').textContent = t('Seite {page} von {pages}', { page: page + 1, pages: doc.pages.length });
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
      b.title = t('„{ch}“ jetzt zeichnen', { ch });
      b.addEventListener('click', () => {
        goTo('font');
        selectChar(ch);
      });
      return b;
    })
  );
  if (missing.length > 40) list.append(` … +${missing.length - 40}`);
}

function initText() {
  const ta = $('#text');
  ta.value = state.text;
  const count = () => ($('#char-count').textContent = t('{n} Zeichen', { n: ta.value.length }));
  count();
  ta.addEventListener('input', () => { setText(ta.value); count(); });
  $('#btn-sample').addEventListener('click', () => { ta.value = lang === 'de' ? SAMPLE_TEXT : t('BEISPIELTEXT'); setText(ta.value); count(); });
  $('#btn-clear-text').addEventListener('click', () => { ta.value = ''; setText(''); count(); ta.focus(); });
}

function initPreview() {
  $('#btn-page-prev').addEventListener('click', () => { page--; render(); });
  $('#btn-page-next').addEventListener('click', () => { page++; render(); });
  $('#btn-shuffle').addEventListener('click', () => setSetting('seed', (state.settings.seed + 1) % 1e9));
  $('#btn-png').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const label = btn.textContent;
    render();
    btn.disabled = true;
    try {
      await exportPng(doc, state.glyphs, state.settings, (p) => (btn.textContent = t('PNG … {p} %', { p: Math.round(p * 100) })));
    } catch (err) {
      toast(err.message, { error: true });
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });
  $('#btn-pdf').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    render();
    if (doc.missing.length && Object.keys(state.glyphs).length) {
      const ok = confirm(t('Diese Zeichen sind noch nicht gezeichnet: {chars}\n\nSie erscheinen in einer Ersatz-Handschrift. Trotzdem exportieren?', { chars: doc.missing.join(' ') }));
      if (!ok) return;
    }
    btn.disabled = true;
    try {
      const r = await exportPdf(doc, state.glyphs, state.settings, (p) => (btn.textContent = t('PDF … {p} %', { p: Math.round(p * 100) })));
      toast(r.samsung ? t('PDF erstellt (mit Samsung-Notes-Daten)') : t('PDF erstellt'));
    } catch (err) {
      toast(err.message, { error: true });
    } finally {
      btn.disabled = false;
      btn.textContent = t('PDF');
    }
  });
  $('#btn-sdocx').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    render();
    if (doc.missing.length) {
      const ok = confirm(t('Diese Zeichen sind noch nicht gezeichnet: {chars}\n\nSie erscheinen in einer Ersatz-Handschrift. Trotzdem exportieren?', { chars: doc.missing.join(' ') }));
      if (!ok) return;
    }
    btn.disabled = true;
    try {
      const r = await exportSamsungNotes(doc, state.glyphs, state.settings);
      toast(t('Samsung-Notes-Datei erstellt ({n} Striche)', { n: r.strokeCount }));
    } catch (err) {
      toast(err.message, { error: true });
    } finally {
      btn.disabled = false;
    }
  });
  // Android-App: Striche direkt in die Zwischenablage (Samsung Notes → Einfügen, radierbar)
  if (typeof window.AndroidBridge?.copyStrokes === 'function') {
    const copyBtn = $('#btn-clipcopy');
    copyBtn.hidden = false;
    copyBtn.addEventListener('click', async () => {
      render();
      if (doc.missing.length) {
        const ok = confirm(t('Diese Zeichen sind noch nicht gezeichnet: {chars}\n\nSie erscheinen in einer Ersatz-Handschrift. Trotzdem exportieren?', { chars: doc.missing.join(' ') }));
        if (!ok) return;
      }
      copyBtn.disabled = true;
      try {
        await copyForSamsung(doc, state.glyphs, state.settings);
      } catch (err) {
        toast(err.message, { error: true });
      } finally {
        copyBtn.disabled = false;
      }
    });
  }
  $('#btn-sdocx-insert').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    render();
    if (doc.missing.length) {
      const ok = confirm(t('Diese Zeichen sind noch nicht gezeichnet: {chars}\n\nSie erscheinen in einer Ersatz-Handschrift. Trotzdem exportieren?', { chars: doc.missing.join(' ') }));
      if (!ok) return;
    }
    btn.disabled = true;
    try {
      const r = await exportSamsungInsert(doc, state.glyphs, state.settings);
      toast(t('Samsung-Notes-Datei erstellt ({n} Striche)', { n: r.strokeCount }));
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
      const ok = confirm(t('Diese Zeichen sind noch nicht gezeichnet: {chars}\n\nSie erscheinen in einer Ersatz-Handschrift. Trotzdem exportieren?', { chars: doc.missing.join(' ') }));
      if (!ok) return;
    }
    btn.disabled = true;
    try {
      const r = await exportNotability(doc, state.glyphs, state.settings);
      toast(t('Notability-Notiz erstellt ({n} Striche)', { n: r.strokeCount }));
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
    b.title = t(name);
    b.setAttribute('aria-label', t(name));
    b.dataset.color = color;
    b.addEventListener('click', () => setSetting('inkColor', color));
    return b;
  });
  const custom = document.createElement('input');
  custom.type = 'color';
  custom.className = 'swatch-custom';
  custom.title = t('Eigene Farbe');
  custom.setAttribute('aria-label', t('Eigene Farbe'));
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
      toast(t('Handschrift geladen'));
    } catch (err) {
      toast(t('Import fehlgeschlagen: {msg}', { msg: err.message }), { error: true });
    }
  });
  $('#btn-wipe').addEventListener('click', () => {
    if (confirm(t('Wirklich alle gezeichneten Buchstaben löschen? Das kann nicht rückgängig gemacht werden.'))) {
      clearGlyphs();
      toast(t('Alle Buchstaben gelöscht'));
    }
  });
}

on('storage-error', () => toast(t('Speicher voll: Bitte Handschrift exportieren.'), { error: true }));
on('glyphs', () => scheduleRender());
on('settings', () => scheduleRender(40));
on('text', () => scheduleRender());

// Kein Zoomen per Pinch (iOS Safari ignoriert user-scalable=no)
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

translateDom();
initNav();
initLetters();
initProfiles();
initSettings($('#settings'));
initText();
initPreview();
initBackup();
initPwa();
initScan();
initAppSettings();
initUpdates();
render();
