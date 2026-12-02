// Bereich „Meine Schrift“: Buchstaben zeichnen und verwalten (Druckschrift und Schreibschrift).
import { t } from './i18n.js';
import { CHAR_GROUPS, ALL_CHARS, groupOf } from './alphabet.js';
import { state, on, addVariant, replaceVariant, removeVariant } from './store.js';
import { DrawingPad } from './drawing.js';
import { normalizeStrokes, denormalizeVariant, drawThumb, PAD } from './glyph.js';
import { CURSIVE_CHARS, FORMS, FORM_LABEL, FORM_GUIDE, CURSIVE_ASPECT, PAD_W, key as cursiveKey, drawCursiveGuides, finalizeCursive } from './cursive.js';
import { toast } from './ui-toast.js';

const $ = (s) => document.querySelector(s);
const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
const BRUSH_KEY = 'hs.brush.v1';
const PAD_SIZE_KEY = 'hs.padsize.v1';
const MODE_KEY = 'hs.fontmode';

let mode = store.get(MODE_KEY, 'print') === 'cursive' ? 'cursive' : 'print';
let currentChar = 'a';
let currentForm = 'n';
let activeGroup = 'lower';
let editingIndex = null;
let quickMode = false;
let brush = Number(store.get(BRUSH_KEY, 9)) || 9;
let pad;

/** Speicherplatz des aktuellen Zeichens: „a“ oder „cur:a:n“. */
const slot = () => (mode === 'cursive' ? cursiveKey(currentChar, currentForm) : currentChar);
const chars = () => (mode === 'cursive' ? CURSIVE_CHARS : ALL_CHARS);
const slotLabel = () => (mode === 'cursive' ? `${currentChar} · ${t(FORM_LABEL[currentForm])}` : currentChar);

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
    if (quickMode && state.glyphs[slot()]?.length) jumpToNextMissing();
  });
  for (const b of document.querySelectorAll('#font-mode [data-mode]')) {
    b.addEventListener('click', () => setMode(b.dataset.mode));
  }

  const brushInput = $('#brush');
  brushInput.value = brush;
  $('#brush-value').textContent = brush;
  brushInput.addEventListener('input', () => {
    brush = Number(brushInput.value);
    $('#brush-value').textContent = brush;
    store.set(BRUSH_KEY, brush);
  });

  // Größe des Zeichenkastens (nur Anzeige, gespeichert wird größenunabhängig)
  const sizeInput = $('#pad-size');
  const applySize = (v) => {
    $('#section-letters').style.setProperty('--pad-size', `${v}px`);
    $('#pad-size-value').textContent = `${v} px`;
  };
  sizeInput.value = Number(store.get(PAD_SIZE_KEY, 340)) || 340;
  applySize(sizeInput.value);
  sizeInput.addEventListener('input', () => {
    applySize(sizeInput.value);
    store.set(PAD_SIZE_KEY, sizeInput.value);
  });

  document.addEventListener('keydown', onKey);
  on('glyphs', () => { renderTabs(); renderGrid(); renderForms(); renderVariants(); renderProgress(); });
  on('settings', () => { pad.render(); renderVariants(); });

  setMode(mode, true);
}

function setMode(m, initial = false) {
  mode = m;
  store.set(MODE_KEY, m);
  for (const b of document.querySelectorAll('#font-mode [data-mode]')) {
    b.classList.toggle('active', b.dataset.mode === m);
    b.setAttribute('aria-pressed', b.dataset.mode === m);
  }
  $('#section-letters').classList.toggle('cursive-mode', m === 'cursive');
  $('#group-tabs').hidden = m === 'cursive';
  $('#form-tabs').hidden = m !== 'cursive';
  $('#cursive-hint').hidden = m !== 'cursive';
  $('#print-hint').hidden = m === 'cursive';
  if (m === 'cursive') {
    pad.setMode(CURSIVE_ASPECT, (ctx, colors) => drawCursiveGuides(ctx, currentForm, colors, currentChar));
    if (!CURSIVE_CHARS.includes(currentChar)) currentChar = 'a';
  } else {
    pad.setMode(1, null);
  }
  if (!initial || m === 'cursive') selectChar(currentChar);
  else selectChar(currentChar);
  renderProgress();
}

export function selectChar(ch, form) {
  if (mode === 'cursive' && !CURSIVE_CHARS.includes(ch)) setMode('print');
  currentChar = ch;
  if (form) currentForm = form;
  editingIndex = null;
  activeGroup = groupOf(ch)?.id ?? activeGroup;
  pad.guideChar = ch;
  pad.clear();
  $('#current-char').textContent = slotLabel();
  renderTabs();
  renderGrid();
  renderForms();
  renderVariants();
  updateButtons();
}

function renderTabs() {
  if (mode === 'cursive') return;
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

/** Schreibschrift: Auswahl der Form mit Anzahl gezeichneter Varianten. */
function renderForms() {
  if (mode !== 'cursive') return;
  $('#form-tabs').replaceChildren(...FORMS.map((f) => {
    const n = state.glyphs[cursiveKey(currentChar, f)]?.length ?? 0;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab' + (f === currentForm ? ' active' : '');
    b.setAttribute('aria-pressed', f === currentForm);
    b.innerHTML = `<span>${t(FORM_LABEL[f])}</span><small>${FORM_GUIDE[f].replace('_', currentChar)} · ${n}</small>`;
    b.addEventListener('click', () => {
      currentForm = f;
      selectChar(currentChar);
      pad.render();
    });
    return b;
  }));
}

function renderGrid() {
  const list = mode === 'cursive' ? CURSIVE_CHARS : CHAR_GROUPS.find((g) => g.id === activeGroup).chars;
  $('#letter-grid').replaceChildren(
    ...list.map((ch) => {
      const b = document.createElement('button');
      b.type = 'button';
      if (mode === 'cursive') {
        const have = FORMS.map((f) => (state.glyphs[cursiveKey(ch, f)]?.length ?? 0) > 0);
        const done = have.filter(Boolean).length;
        b.className = 'tile' + (done === 3 ? ' done' : done ? ' partial' : '') + (ch === currentChar ? ' current' : '');
        b.title = FORMS.map((f, i) => `${t(FORM_LABEL[f])}: ${have[i] ? '✓' : '–'}`).join(' · ');
        b.textContent = ch;
        const dots = document.createElement('span');
        dots.className = 'form-dots';
        dots.setAttribute('aria-hidden', 'true');
        for (const h of have) {
          const d = document.createElement('i');
          if (h) d.className = 'on';
          dots.append(d);
        }
        b.append(dots);
      } else {
        const count = state.glyphs[ch]?.length ?? 0;
        b.className = 'tile' + (count ? ' done' : '') + (ch === currentChar ? ' current' : '');
        b.title = count ? t('{ch}: {n} Variante(n)', { ch, n: count }) : t('{ch}: noch nicht gezeichnet', { ch });
        b.textContent = ch;
        if (count > 1) {
          const badge = document.createElement('span');
          badge.className = 'badge';
          badge.textContent = count;
          b.append(badge);
        }
      }
      b.addEventListener('click', () => selectChar(ch));
      return b;
    })
  );
}

function renderVariants() {
  const vars = state.glyphs[slot()] ?? [];
  const wrap = $('#variants');
  $('#variants-title').textContent = vars.length
    ? t('Gespeicherte Varianten von „{ch}“ ({n})', { ch: slotLabel(), n: vars.length })
    : t('Noch keine Variante von „{ch}“, mehrere Varianten wirken natürlicher.', { ch: slotLabel() });
  wrap.replaceChildren(
    ...vars.map((v, i) => {
      const item = document.createElement('div');
      item.className = 'variant' + (i === editingIndex ? ' editing' : '') + (mode === 'cursive' ? ' wide' : '');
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
        removeVariant(slot(), i);
      });
      item.append(edit, del);
      requestAnimationFrame(() => drawThumb(c, v, state.settings.inkColor));
      return item;
    })
  );
}

function renderProgress() {
  if (mode === 'cursive') {
    const total = CURSIVE_CHARS.length * FORMS.length;
    const done = CURSIVE_CHARS.reduce((n, ch) => n + FORMS.filter((f) => state.glyphs[cursiveKey(ch, f)]?.length).length, 0);
    $('#progress-text').textContent = t('{n} von {total} Schreibschrift-Formen gezeichnet', { n: done, total });
    $('#progress-bar').style.width = `${(done / total) * 100}%`;
    return;
  }
  const done = ALL_CHARS.filter((c) => state.glyphs[c]?.length).length;
  $('#progress-text').textContent = t('{n} von {total} Zeichen gezeichnet', { n: done, total: ALL_CHARS.length });
  $('#progress-bar').style.width = `${(done / ALL_CHARS.length) * 100}%`;
}

function startEdit(i) {
  editingIndex = i;
  pad.setStrokes(denormalizeVariant(state.glyphs[slot()][i], mode === 'cursive' ? PAD_W : PAD.size));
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
  const variant = mode === 'cursive' ? finalizeCursive(pad.strokes, currentForm, currentChar) : normalizeStrokes(pad.strokes);
  if (!variant) { toast(t('Nichts zwischen den Hilfsbuchstaben gezeichnet'), { error: true }); return; }
  if (editingIndex !== null) replaceVariant(slot(), editingIndex, variant);
  else addVariant(slot(), variant);
  toast(t('„{ch}“ gespeichert', { ch: slotLabel() }));
  editingIndex = null;
  pad.clear();
  if (quickMode) jumpToNextMissing();
  else renderVariants();
}

function step(dir) {
  const list = chars();
  const i = list.indexOf(currentChar);
  selectChar(list[(i + dir + list.length) % list.length]);
}

/** Nächster fehlender Speicherplatz (Schreibschrift: Zeichen × Form). */
function jumpToNextMissing() {
  const slots = mode === 'cursive'
    ? CURSIVE_CHARS.flatMap((ch) => FORMS.map((f) => [ch, f]))
    : ALL_CHARS.map((ch) => [ch, null]);
  const start = slots.findIndex(([ch, f]) => ch === currentChar && (f === null || f === currentForm));
  for (let k = 1; k <= slots.length; k++) {
    const [ch, f] = slots[(start + k) % slots.length];
    const sk = f ? cursiveKey(ch, f) : ch;
    if (!state.glyphs[sk]?.length) {
      selectChar(ch, f || undefined);
      pad.render();
      return;
    }
  }
  toast(t('Alle Zeichen sind gezeichnet 🎉'));
  selectChar(currentChar);
}

function onKey(e) {
  const tg = e.target;
  if (tg.closest('input, textarea, select, [contenteditable]')) return;
  if ($('#view-font').hidden) return; // nur im Bereich „Meine Schrift“
  if (!$('#section-letters').contains(tg) && tg !== document.body) return;
  if (e.key === 'Enter') { e.preventDefault(); save(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); pad.undo(); }
  else if (e.key === 'Delete') cancelOrClear();
  else if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
}
