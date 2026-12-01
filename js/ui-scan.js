// Bereich „Handschrift scannen“: Vorlage herunterladen, ausgefüllte Vorlage hochladen,
// erkannte Zeichen prüfen und übernehmen.
import { scanFile } from './scan.js';
import { scanText } from './text-scan.js';
import { exportScanTemplate } from './export.js';
import { state, addVariant, replaceAllVariants } from './store.js';
import { drawThumb } from './glyph.js';
import { toast } from './ui-toast.js';

const $ = (s) => document.querySelector(s);
let result = null;

export function initScan() {
  // Aufgeklappt nur, solange noch kaum Buchstaben vorhanden sind
  if (Object.keys(state.glyphs).length >= 10) $('#scan-box').open = false;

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
    if (!tFile) { toast('Bitte zuerst ein Foto, Bild oder PDF wählen', { error: true }); return; }
    if (!transcript.trim()) { toast('Bitte abtippen, was im Bild steht', { error: true }); $('#textscan-transcript').focus(); return; }
    const status = $('#scan-status');
    btn.disabled = true;
    $('#scan-result').hidden = true;
    status.textContent = 'Wird erkannt …';
    try {
      const r = await scanText(tFile, transcript, (p) => (status.textContent = `Wird erkannt … ${Math.round(p * 100)} %`));
      const st = r.stats;
      if (!r.found.length) {
        status.textContent = `Keine Buchstaben sicher zuordnen können (${st.lines} Zeilen gefunden). Stimmt der abgetippte Text genau mit dem Bild überein?`;
        return;
      }
      result = r;
      status.textContent = `${st.matched} von ${st.chars} Buchstaben zugeordnet (${st.wordsMatched} von ${st.words} Wörtern), ${st.distinct} verschiedene Zeichen. `
        + (st.wordsMatched < st.words ? 'Unsichere Wörter (z. B. zusammenhängende Buchstaben) wurden ausgelassen. ' : '')
        + 'Bitte prüfen und übernehmen.';
      showResult();
    } catch (err) {
      console.error(err);
      status.textContent = `Fehler: ${err.message}`;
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
  status.textContent = 'Wird erkannt …';
  $('#scan-result').hidden = true;
  try {
    const r = await scanFile(file, (p) => (status.textContent = `Wird erkannt … ${Math.round(p * 100)} %`));
    if (!r.found.length) {
      status.textContent = r.problems.length
        ? `${r.problems.join('. ')}. Bitte darauf achten, dass alle vier schwarzen Ecken vollständig und gut sichtbar sind.`
        : 'Keine Zeichen gefunden. Wurde mit einem dunklen Stift geschrieben?';
      return;
    }
    result = r;
    status.textContent = `${r.found.length} Zeichen erkannt${r.problems.length ? ` (${r.problems.join(', ')})` : ''}. Bitte prüfen und übernehmen.`;
    showResult();
  } catch (err) {
    console.error(err);
    status.textContent = `Datei konnte nicht gelesen werden: ${err.message}`;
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
    ch.textContent = f.char;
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
  if (!chosen.length) { toast('Keine Zeichen ausgewählt', { error: true }); return; }
  if (replace) {
    const byChar = new Map();
    for (const f of chosen) byChar.set(f.char, [...(byChar.get(f.char) ?? []), f.variant]);
    replaceAllVariants(byChar);
  } else {
    for (const f of chosen) addVariant(f.char, f.variant);
  }
  toast(`${chosen.length} Zeichen übernommen`);
  result = null;
  $('#scan-result').hidden = true;
  $('#scan-status').textContent = 'Übernommen. Für mehr Abwechslung einfach eine zweite ausgefüllte Vorlage scannen.';
}
