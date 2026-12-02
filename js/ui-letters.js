// Abschnitt 1: Buchstaben zeichnen und verwalten.
import { t } from './i18n.js';
import { CHAR_GROUPS, ALL_CHARS, groupOf } from './alphabet.js';
import { state, on, addVariant, replaceVariant, removeVariant } from './store.js';
import { DrawingPad } from './drawing.js';
import { normalizeStrokes, denormalizeVariant, drawThumb } from './glyph.js';
import { toast } from './ui-toast.js';

const $ = (s) => document.querySelector(s);
const BRUSH_KEY = 'hs.brush.v1';
const PAD_SIZE_KEY = 'hs.padsize.v1';

let currentChar = 'a';
let activeGroup = 'lower';
let editingIndex = null;
let quickMode = false;
let brush = Number(localStorage.getItem(BRUSH_KEY)) || 9;
let pad;

export function initLetters() {
  pad = new DrawingPad($('#pad'), {
    getBrush: () => brush,
    getInk: () => state.settings.inkColor,
    onChange: updateButtons,
  });

  $('#btn-save').addEventListener('click', save);
  $('#btn-clear').addEventListener('click', cancelOrClear);
  $('#btn-undo').addEventListener('click', () => pad.undo());
  $('#btn-eraser').addEventListener('click', () => {
    pad.eraser = !pad.eraser;
    $('#btn-eraser').setAttribute('aria-pressed', pad.eraser);
  });
  $('#btn-prev').addEventListener('click', () => step(-1));
  $('#btn-next').addEventListener('click', () => step(1));
  $('#toggle-guide').addEventListener('change', (e) => {
    pad.showGuide = e.target.checked;
    pad.render();
  });
  $('#toggle-quick').addEventListener('change', (e) => {
    quickMode = e.target.checked;
    if (quickMode && state.glyphs[currentChar]?.length) jumpToNextMissing();
  });

  const brushInput = $('#brush');
  brushInput.value = brush;
  $('#brush-value').textContent = brush;
  brushInput.addEventListener('input', () => {
    brush = Number(brushInput.value);
    $('#brush-value').textContent = brush;
    localStorage.setItem(BRUSH_KEY, brush);
  });

  // Größe des Zeichenkastens (nur Anzeige, gespeichert wird größenunabhängig)
  const sizeInput = $('#pad-size');
  const applySize = (v) => {
    $('#section-letters').style.setProperty('--pad-size', `${v}px`);
    $('#pad-size-value').textContent = `${v} px`;
  };
  sizeInput.value = Number(localStorage.getItem(PAD_SIZE_KEY)) || 340;
  applySize(sizeInput.value);
  sizeInput.addEventListener('input', () => {
    applySize(sizeInput.value);
    localStorage.setItem(PAD_SIZE_KEY, sizeInput.value);
  });

  document.addEventListener('keydown', onKey);
  on('glyphs', () => { renderTabs(); renderGrid(); renderVariants(); renderProgress(); });
  on('settings', () => { pad.render(); renderVariants(); });

  renderTabs();
  selectChar(currentChar);
  renderProgress();
}

export function selectChar(ch) {
  currentChar = ch;
  editingIndex = null;
  activeGroup = groupOf(ch)?.id ?? activeGroup;
  pad.guideChar = ch;
  pad.clear();
  $('#current-char').textContent = ch;
  renderTabs();
  renderGrid();
  renderVariants();
  updateButtons();
}

function renderTabs() {
  const el = $('#group-tabs');
  el.replaceChildren(
    ...CHAR_GROUPS.map((g) => {
      const done = g.chars.filter((c) => state.glyphs[c]?.length).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab' + (g.id === activeGroup ? ' active' : '');
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', g.id === activeGroup);
      b.innerHTML = `<span>${t(g.label)}</span><small>${done}/${g.chars.length}</small>`;
      b.addEventListener('click', () => { activeGroup = g.id; renderTabs(); renderGrid(); });
      return b;
    })
  );
}

function renderGrid() {
  const group = CHAR_GROUPS.find((g) => g.id === activeGroup);
  $('#letter-grid').replaceChildren(
    ...group.chars.map((ch) => {
      const count = state.glyphs[ch]?.length ?? 0;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile' + (count ? ' done' : '') + (ch === currentChar ? ' current' : '');
      b.title = count ? t('{ch}: {n} Variante(n)', { ch, n: count }) : t('{ch}: noch nicht gezeichnet', { ch });
      b.textContent = ch;
      if (count > 1) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = count;
        b.append(badge);
      }
      b.addEventListener('click', () => selectChar(ch));
      return b;
    })
  );
}

function renderVariants() {
  const vars = state.glyphs[currentChar] ?? [];
  const wrap = $('#variants');
  $('#variants-title').textContent = vars.length
    ? t('Gespeicherte Varianten von „{ch}“ ({n})', { ch: currentChar, n: vars.length })
    : t('Noch keine Variante von „{ch}“, mehrere Varianten wirken natürlicher.', { ch: currentChar });
  wrap.replaceChildren(
    ...vars.map((v, i) => {
      const item = document.createElement('div');
      item.className = 'variant' + (i === editingIndex ? ' editing' : '');
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'variant-thumb';
      edit.title = t('Bearbeiten');
      const c = document.createElement('canvas');
      edit.append(c);
      edit.addEventListener('click', () => startEdit(i));
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'variant-del';
      del.title = t('Variante löschen');
      del.setAttribute('aria-label', t('Variante {n} löschen', { n: i + 1 }));
      del.textContent = '×';
      del.addEventListener('click', () => {
        if (editingIndex === i) { editingIndex = null; pad.clear(); }
        removeVariant(currentChar, i);
      });
      item.append(edit, del);
      requestAnimationFrame(() => drawThumb(c, v, state.settings.inkColor));
      return item;
    })
  );
}

function renderProgress() {
  const done = ALL_CHARS.filter((c) => state.glyphs[c]?.length).length;
  $('#progress-text').textContent = t('{n} von {total} Zeichen gezeichnet', { n: done, total: ALL_CHARS.length });
  $('#progress-bar').style.width = `${(done / ALL_CHARS.length) * 100}%`;
}

function startEdit(i) {
  editingIndex = i;
  pad.setStrokes(denormalizeVariant(state.glyphs[currentChar][i]));
  renderVariants();
  updateButtons();
}

function cancelOrClear() {
  editingIndex = null;
  pad.clear();
  renderVariants();
}

function updateButtons() {
  $('#btn-save').disabled = pad.isEmpty;
  $('#btn-undo').disabled = pad.isEmpty;
  $('#btn-save').textContent = t(editingIndex !== null ? 'Änderung speichern' : 'Speichern');
  $('#btn-clear').textContent = t(editingIndex !== null ? 'Abbrechen' : 'Löschen');
  const hint = $('#edit-hint');
  hint.hidden = editingIndex === null;
  if (editingIndex !== null) hint.textContent = t('Variante {n} wird bearbeitet', { n: editingIndex + 1 });
}

function save() {
  if (pad.isEmpty) return;
  const variant = normalizeStrokes(pad.strokes);
  if (editingIndex !== null) replaceVariant(currentChar, editingIndex, variant);
  else addVariant(currentChar, variant);
  toast(t('„{ch}“ gespeichert', { ch: currentChar }));
  editingIndex = null;
  pad.clear();
  if (quickMode) jumpToNextMissing();
  else renderVariants();
}

function step(dir) {
  const i = ALL_CHARS.indexOf(currentChar);
  selectChar(ALL_CHARS[(i + dir + ALL_CHARS.length) % ALL_CHARS.length]);
}

function jumpToNextMissing() {
  const start = ALL_CHARS.indexOf(currentChar);
  for (let k = 1; k <= ALL_CHARS.length; k++) {
    const ch = ALL_CHARS[(start + k) % ALL_CHARS.length];
    if (!state.glyphs[ch]?.length) return selectChar(ch);
  }
  toast(t('Alle Zeichen sind gezeichnet 🎉'));
  selectChar(currentChar);
}

function onKey(e) {
  const t = e.target;
  if (t.closest('input, textarea, select, [contenteditable]')) return;
  if ($('#view-font').hidden) return; // nur im Bereich „Meine Schrift“
  if (!$('#section-letters').contains(t) && t !== document.body) return;
  if (e.key === 'Enter') { e.preventDefault(); save(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); pad.undo(); }
  else if (e.key === 'Delete') cancelOrClear();
  else if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
}
