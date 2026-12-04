// Bereich „Meine Schrift“: Zeichen zeichnen und verwalten.
// Modi: Druckschrift, Schreibschrift (3 Formen je Buchstabe), Paare (zusammenhängend gezeichnete
// Buchstabenpaare wie „sch“) und Wörter (ganze Wörter, werden 1:1 übernommen).
import { t } from './i18n.js';
import { CHAR_GROUPS, ALL_CHARS, groupOf } from './alphabet.js';
import { state, on, addVariant, replaceVariant, removeVariant } from './store.js';
import { DrawingPad } from './drawing.js';
import { normalizeStrokes, denormalizeVariant, drawThumb, PAD } from './glyph.js';
import {
  CURSIVE_CHARS, FORMS, FORM_LABEL, FORM_GUIDE, CURSIVE_ASPECT, PAD_W, key as cursiveKey, drawCursiveGuides, finalizeCursive,
  CLUSTERS, WORD_ASPECT, WORD_SUGGESTIONS, wordKey, isWordKey, PRINT_PAIR_ASPECT, pairKey,
} from './cursive.js';
import { toast } from './ui-toast.js';
import { outliers } from './spacing.js';

const $ = (s) => document.querySelector(s);
const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
const BRUSH_KEY = 'hs.brush.v1';
const PAD_SIZE_KEY = 'hs.padsize.v1';
const PAD_ALIGN_KEY = 'hs.padalign';
const MODE_KEY = 'hs.fontmode';

const MODES = ['print', 'cursive', 'pairs', 'words'];
const PAIR_STYLE_KEY = 'hs.pairstyle';
let pairStyle = store.get(PAIR_STYLE_KEY, 'cursive') === 'print' ? 'print' : 'cursive';
/** Speicherplatz eines Paars je nach Stil (Druckschrift „pair:ch“, Schreibschrift „cur:ch:n“). */
const pairSlot = (p) => (pairStyle === 'print' ? pairKey(p) : cursiveKey(p, 'n'));
let mode = MODES.includes(store.get(MODE_KEY, 'print')) ? store.get(MODE_KEY, 'print') : 'print';
let currentChar = 'a';
let currentForm = 'n';
let activeGroup = 'lower';
let editingIndex = null;
let quickMode = false;
let brush = Number(store.get(BRUSH_KEY, 9)) || 9;
let pad;

const wide = () => mode !== 'print';
/** Speicherplatz des aktuellen Zeichens: „a“, „cur:a:n“, „cur:sch:n“ oder „word:und“. */
const slot = () => (mode === 'cursive' ? cursiveKey(currentChar, currentForm)
  : mode === 'pairs' ? pairSlot(currentChar)
  : mode === 'words' ? wordKey(currentChar) : currentChar);
/** Gezeichnete Wörter (Profil) + Vorschläge. */
const wordList = () => [...new Set([
  ...Object.keys(state.glyphs).filter(isWordKey).map((k) => k.slice(5)),
  ...WORD_SUGGESTIONS,
])];
const chars = () => (mode === 'cursive' ? CURSIVE_CHARS : mode === 'pairs' ? CLUSTERS : mode === 'words' ? wordList() : ALL_CHARS);
const slotLabel = () => (mode === 'cursive' ? `${currentChar} · ${t(FORM_LABEL[currentForm])}` : currentChar);
const padWidth = () => PAD.size * (mode === 'words' ? WORD_ASPECT : mode === 'print' ? 1
  : mode === 'pairs' && pairStyle === 'print' ? PRINT_PAIR_ASPECT : CURSIVE_ASPECT);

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
  for (const b of document.querySelectorAll('#pair-style [data-style]')) {
    b.addEventListener('click', () => {
      pairStyle = b.dataset.style;
      store.set(PAIR_STYLE_KEY, pairStyle);
      setMode('pairs');
    });
  }
  // Stift & Kasten: beim Zeichnen automatisch zuklappen (kein versehentliches Verstellen)
  $('#pad').addEventListener('pointerdown', () => { $('#pad-options').open = false; });
  $('#word-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const w = $('#word-input').value.trim().replace(/\s+/g, '');
    if (!w) return;
    $('#word-input').value = '';
    selectChar(w);
  });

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

  // Position des Zeichenkastens: links, Mitte (Standard) oder rechts
  const applyAlign = (a) => {
    $('.draw-area').dataset.align = a;
    for (const b of document.querySelectorAll('#pad-align [data-align]')) {
      b.classList.toggle('active', b.dataset.align === a);
      b.setAttribute('aria-pressed', b.dataset.align === a);
    }
    pad.render?.();
  };
  applyAlign(['left', 'center', 'right'].includes(store.get(PAD_ALIGN_KEY, 'center')) ? store.get(PAD_ALIGN_KEY, 'center') : 'center');
  for (const b of document.querySelectorAll('#pad-align [data-align]')) {
    b.addEventListener('click', () => { store.set(PAD_ALIGN_KEY, b.dataset.align); applyAlign(b.dataset.align); });
  }

  document.addEventListener('keydown', onKey);
  on('glyphs', () => { editingIndex = null; renderTabs(); renderGrid(); renderForms(); renderVariants(); renderProgress(); updateButtons(); });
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
  const sec = $('#section-letters');
  sec.classList.toggle('cursive-mode', m === 'cursive' || (m === 'pairs' && pairStyle === 'cursive'));
  sec.classList.toggle('pair-print-mode', m === 'pairs' && pairStyle === 'print');
  $('#pair-style').hidden = m !== 'pairs';
  for (const b of document.querySelectorAll('#pair-style [data-style]')) {
    b.classList.toggle('active', b.dataset.style === pairStyle);
    b.setAttribute('aria-pressed', b.dataset.style === pairStyle);
  }
  sec.classList.toggle('words-mode', m === 'words');
  $('#group-tabs').hidden = m !== 'print';
  $('#form-tabs').hidden = m !== 'cursive';
  $('#word-form').hidden = m !== 'words';
  if (m === 'cursive') {
    pad.setMode(CURSIVE_ASPECT, (ctx, colors) => drawCursiveGuides(ctx, currentForm, colors, currentChar));
  } else if (m === 'pairs' && pairStyle === 'print') {
    pad.setMode(PRINT_PAIR_ASPECT, null);
  } else if (m === 'pairs') {
    pad.setMode(CURSIVE_ASPECT, (ctx, colors) => {
      // Hilfsbuchstaben wie bei „Normal“; Ausgang richtet sich nach dem letzten Buchstaben des Paars
      drawCursiveGuides(ctx, 'n', colors, currentChar.slice(-1));
      if (pad.showGuide) {
        ctx.save();
        ctx.fillStyle = colors.guide;
        ctx.globalAlpha = 0.28;
        ctx.font = `${((PAD.baseline - PAD.xheight) * PAD.size) / 0.5}px Georgia, "Times New Roman", serif`;
        ctx.textAlign = 'center';
        ctx.fillText(currentChar, PAD_W / 2, PAD.baseline * PAD.size);
        ctx.restore();
      }
    });
  } else {
    pad.setMode(m === 'words' ? WORD_ASPECT : 1, null);
  }
  if (!chars().includes(currentChar)) currentChar = chars()[0];
  selectChar(currentChar);
  renderProgress();
}

export function selectChar(ch, form) {
  if (mode !== 'print' && mode !== 'words' && !chars().includes(ch)) { mode = 'print'; setMode('print'); }
  currentChar = ch;
  if (form) currentForm = form;
  editingIndex = null;
  activeGroup = groupOf(ch)?.id ?? activeGroup;
  pad.guideChar = mode === 'cursive' || (mode === 'pairs' && pairStyle === 'cursive') ? '' : ch;
  pad.clear();
  $('#current-char').textContent = slotLabel();
  renderTabs();
  renderGrid();
  renderForms();
  renderVariants();
  updateButtons();
}

function renderTabs() {
  if (mode !== 'print') return;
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
  const list = mode === 'print' ? CHAR_GROUPS.find((g) => g.id === activeGroup).chars : chars();
  if (mode === 'words' && !list.includes(currentChar)) list.unshift(currentChar);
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
        const sk = mode === 'pairs' ? pairSlot(ch) : mode === 'words' ? wordKey(ch) : ch;
        const count = state.glyphs[sk]?.length ?? 0;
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
  const bad = outliers(vars);
  $('#variants-title').textContent = t('Varianten ({n})', { n: vars.length }) + (bad.size ? ` · ⚠ ${bad.size}` : '');
  wrap.replaceChildren(
    ...vars.map((v, i) => {
      const item = document.createElement('div');
      item.className = 'variant' + (i === editingIndex ? ' editing' : '') + (wide() ? ' wide' : '') + (bad.has(i) ? ' suspect' : '');
      if (bad.has(i)) item.title = t('Weicht stark ab und wird beim Schreiben nicht benutzt');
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
  if (mode === 'pairs' || mode === 'words') {
    const list = mode === 'pairs' ? CLUSTERS : wordList();
    const done = list.filter((c) => state.glyphs[mode === 'pairs' ? pairSlot(c) : wordKey(c)]?.length).length;
    $('#progress-text').textContent = `${done} / ${list.length}`;
    $('#progress-bar').style.width = `${(done / list.length) * 100}%`;
    return;
  }
  if (mode === 'cursive') {
    const total = CURSIVE_CHARS.length * FORMS.length;
    const done = CURSIVE_CHARS.reduce((n, ch) => n + FORMS.filter((f) => state.glyphs[cursiveKey(ch, f)]?.length).length, 0);
    $('#progress-text').textContent = `${done} / ${total}`;
    $('#progress-bar').style.width = `${(done / total) * 100}%`;
    return;
  }
  const done = ALL_CHARS.filter((c) => state.glyphs[c]?.length).length;
  $('#progress-text').textContent = `${done} / ${ALL_CHARS.length}`;
  $('#progress-bar').style.width = `${(done / ALL_CHARS.length) * 100}%`;
}

function startEdit(i) {
  editingIndex = i;
  pad.setStrokes(denormalizeVariant(state.glyphs[slot()][i], padWidth()));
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
  if (editingIndex !== null) hint.textContent = t('Variante {n}', { n: editingIndex + 1 });
}

function save() {
  if (pad.isEmpty) return;
  const variant = mode === 'cursive' ? finalizeCursive(pad.strokes, currentForm, currentChar)
    : mode === 'pairs' && pairStyle === 'cursive' ? finalizeCursive(pad.strokes, 'n', currentChar.slice(-1))
    : normalizeStrokes(pad.strokes);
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
    : chars().map((ch) => [ch, null]);
  const start = slots.findIndex(([ch, f]) => ch === currentChar && (f === null || f === currentForm));
  for (let k = 1; k <= slots.length; k++) {
    const [ch, f] = slots[(start + k) % slots.length];
    const sk = f ? cursiveKey(ch, f) : mode === 'pairs' ? pairSlot(ch) : mode === 'words' ? wordKey(ch) : ch;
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
