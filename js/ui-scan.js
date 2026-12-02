// Bereich „Handschrift scannen“: Vorlage herunterladen, ausgefüllte Vorlage hochladen,
// erkannte Zeichen prüfen und übernehmen.
import { t } from './i18n.js';
import { scanFile } from './scan.js';
import { scanText } from './text-scan.js';
import { exportScanTemplate, exportCursiveTemplate } from './export.js';
import { isCursiveKey, parseKey, FORM_LABEL } from './cursive.js';
import { state, addVariant, replaceAllVariants } from './store.js';
import { drawThumb } from './glyph.js';
import { toast } from './ui-toast.js';

const $ = (s) => document.querySelector(s);
let result = null;

export function initScan() {

  const curBtn = $('#btn-scan-template-cursive');
  curBtn.addEventListener('click', async () => {
    curBtn.disabled = true;
    try { await exportCursiveTemplate(); } catch (err) { toast(err.message, { error: true }); }
    curBtn.disabled = false;
  });
  const tplBtn = $('#btn-scan-template');
  tplBtn.addEventListener('click', async () => {
    tplBtn.disabled = true;
    try { await exportScanTemplate(); } catch (err) { toast(err.message, { error: true }); }
    tplBtn.disabled = false;
  });
  const input = $('#scan-file');
  $('#btn-scan-upload').addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (file) await runScan(file);
  });
  // Text-Scan
  const tInput = $('#textscan-file');
  let tFile = null;
  $('#btn-textscan-file').addEventListener('click', () => tInput.click());
  tInput.addEventListener('change', () => {
    tFile = tInput.files[0] ?? tFile;
    tInput.value = '';
    $('#textscan-filename').textContent = tFile ? tFile.name : '';
  });
  $('#btn-textscan').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const transcript = $('#textscan-transcript').value;
    if (!tFile) { toast(t('Bitte zuerst ein Foto, Bild oder PDF wählen'), { error: true }); return; }
    if (!transcript.trim()) { toast(t('Bitte abtippen, was im Bild steht'), { error: true }); $('#textscan-transcript').focus(); return; }
    const status = $('#scan-status');
    btn.disabled = true;
    $('#scan-result').hidden = true;
    status.textContent = t('Wird erkannt …');
    try {
      const r = await scanText(tFile, transcript, (p) => (status.textContent = t('Wird erkannt … {p} %', { p: Math.round(p * 100) })));
      const st = r.stats;
      if (!r.found.length) {
        status.textContent = t('Keine Buchstaben sicher zuordnen können ({lines} Zeilen gefunden). Stimmt der abgetippte Text genau mit dem Bild überein?', { lines: st.lines });
        return;
      }
      result = r;
      status.textContent = t('{matched} von {chars} Buchstaben zugeordnet ({wm} von {w} Wörtern), {d} verschiedene Zeichen. ', { matched: st.matched, chars: st.chars, wm: st.wordsMatched, w: st.words, d: st.distinct })
        + (st.wordsMatched < st.words ? t('Unsichere Wörter (z. B. zusammenhängende Buchstaben) wurden ausgelassen. ') : '')
        + t('Bitte prüfen und übernehmen.');
      showResult();
    } catch (err) {
      console.error(err);
      status.textContent = t('Fehler: {msg}', { msg: err.message });
    } finally {
      btn.disabled = false;
    }
  });

  $('#btn-scan-apply').addEventListener('click', apply);
  $('#btn-scan-cancel').addEventListener('click', () => { result = null; $('#scan-result').hidden = true; });
}

async function runScan(file) {
  const status = $('#scan-status');
  const btn = $('#btn-scan-upload');
  btn.disabled = true;
  status.textContent = t('Wird erkannt …');
  $('#scan-result').hidden = true;
  try {
    const r = await scanFile(file, (p) => (status.textContent = t('Wird erkannt … {p} %', { p: Math.round(p * 100) })));
    if (!r.found.length) {
      status.textContent = r.problems.length
        ? t('{problems}. Bitte darauf achten, dass alle vier schwarzen Ecken vollständig und gut sichtbar sind.', { problems: r.problems.join('. ') })
        : t('Keine Zeichen gefunden. Wurde mit einem dunklen Stift geschrieben?');
      return;
    }
    result = r;
    status.textContent = t('{n} Zeichen erkannt{extra}. Bitte prüfen und übernehmen.', { n: r.found.length, extra: r.problems.length ? ` (${r.problems.join(', ')})` : '' });
    showResult();
  } catch (err) {
    console.error(err);
    status.textContent = t('Datei konnte nicht gelesen werden: {msg}', { msg: err.message });
  } finally {
    btn.disabled = false;
  }
}

function showResult() {
  const grid = $('#scan-grid');
  grid.replaceChildren(...result.found.map((f, i) => {
    const label = document.createElement('label');
    label.className = 'scan-item';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = true;
    cb.dataset.index = i;
    const c = document.createElement('canvas');
    const ch = document.createElement('span');
    if (isCursiveKey(f.char)) {
      const { ch: c, form } = parseKey(f.char);
      ch.textContent = `${c} · ${t(FORM_LABEL[form])}`;
      label.classList.add('wide');
    } else ch.textContent = f.char;
    label.append(cb, c, ch);
    requestAnimationFrame(() => drawThumb(c, f.variant, state.settings.inkColor));
    return label;
  }));
  $('#scan-result').hidden = false;
  $('#scan-result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function apply() {
  if (!result) return;
  const replace = $('#scan-replace').checked;
  const chosen = [...document.querySelectorAll('#scan-grid input:checked')].map((cb) => result.found[+cb.dataset.index]);
  if (!chosen.length) { toast(t('Keine Zeichen ausgewählt'), { error: true }); return; }
  if (replace) {
    const byChar = new Map();
    for (const f of chosen) byChar.set(f.char, [...(byChar.get(f.char) ?? []), f.variant]);
    replaceAllVariants(byChar);
  } else {
    for (const f of chosen) addVariant(f.char, f.variant);
  }
  toast(t('{n} Zeichen übernommen', { n: chosen.length }));
  result = null;
  $('#scan-result').hidden = true;
  $('#scan-status').textContent = t('Übernommen. Für mehr Abwechslung einfach eine zweite ausgefüllte Vorlage scannen.');
}
