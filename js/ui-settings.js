// Abschnitt 3: Einstellungen, automatisch aus SETTINGS_SCHEMA erzeugt.
import { SETTINGS_SCHEMA, PRESETS, matchingPreset } from './settings.js';
import { state, on, setSetting, resetSettings, applyPreset } from './store.js';

const fmtNum = (v) => Number(v).toLocaleString('de-DE', { maximumFractionDigits: 2 });

function initPresets() {
  const box = document.querySelector('#presets');
  const hint = document.querySelector('#preset-hint');
  const buttons = PRESETS.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab';
    b.textContent = p.label;
    b.title = p.hint;
    b.addEventListener('click', () => applyPreset(p.values));
    box.append(b);
    return [p, b];
  });
  const sync = () => {
    const active = matchingPreset(state.settings);
    for (const [p, b] of buttons) {
      b.classList.toggle('active', p.id === active);
      b.setAttribute('aria-pressed', p.id === active);
    }
    const p = PRESETS.find((x) => x.id === active);
    hint.textContent = p ? p.hint : 'Eigene Einstellungen (kein Preset aktiv).';
  };
  sync();
  on('settings', sync);
}

export function initSettings(container) {
  initPresets();
  const groups = [...new Set(SETTINGS_SCHEMA.map((f) => f.group))];
  const refreshers = [];

  for (const group of groups) {
    const section = document.createElement('fieldset');
    section.className = 'settings-group';
    section.innerHTML = `<legend>${group}</legend>`;
    for (const field of SETTINGS_SCHEMA.filter((f) => f.group === group)) {
      const { el, refresh } = buildField(field);
      section.append(el);
      refreshers.push(refresh);
    }
    container.append(section);
  }

  document.querySelector('#btn-reset-settings').addEventListener('click', () => {
    if (confirm('Alle Einstellungen auf Standard zurücksetzen?')) resetSettings();
  });
  on('settings', () => refreshers.forEach((r) => r()));
}

function buildField(f) {
  const id = `set-${f.key}`;
  const row = document.createElement('div');
  row.className = `field field-${f.type}`;

  if (f.type === 'range') {
    row.innerHTML = `<label for="${id}"><span>${f.label}</span><output id="${id}-out"></output></label>
      <input type="range" id="${id}" min="${f.min}" max="${f.max}" step="${f.step}">`;
    const input = row.querySelector('input');
    const out = row.querySelector('output');
    const show = (v) => (out.textContent = f.format ? f.format(v) : `${fmtNum(v)}${f.unit ? ' ' + f.unit : ''}`);
    input.addEventListener('input', () => {
      show(input.value);
      setSetting(f.key, Number(input.value));
    });
    const refresh = () => {
      input.value = state.settings[f.key];
      show(state.settings[f.key]);
    };
    refresh();
    return { el: row, refresh };
  }

  if (f.type === 'select') {
    row.innerHTML = `<label for="${id}"><span>${f.label}</span></label><select id="${id}"></select>`;
    const sel = row.querySelector('select');
    for (const [value, label] of Object.entries(f.options)) sel.add(new Option(label, value));
    sel.addEventListener('change', () => setSetting(f.key, sel.value));
    const refresh = () => (sel.value = state.settings[f.key]);
    refresh();
    return { el: row, refresh };
  }

  if (f.type === 'color') {
    row.innerHTML = `<label><span>${f.label}</span><output></output></label><div class="swatches"></div>`;
    const out = row.querySelector('output');
    const box = row.querySelector('.swatches');
    const buttons = f.swatches.map(([color, name]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.setProperty('--c', color);
      b.title = name;
      b.setAttribute('aria-label', name);
      b.dataset.color = color;
      b.addEventListener('click', () => setSetting(f.key, color));
      return b;
    });
    const custom = document.createElement('input');
    custom.type = 'color';
    custom.className = 'swatch-custom';
    custom.title = 'Eigene Farbe';
    custom.setAttribute('aria-label', 'Eigene Farbe');
    custom.addEventListener('input', () => setSetting(f.key, custom.value));
    box.append(...buttons, custom);
    const refresh = () => {
      const v = state.settings[f.key];
      out.textContent = v;
      custom.value = v;
      buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.color === v));
    };
    refresh();
    return { el: row, refresh };
  }
  throw new Error(`Unbekannter Feldtyp ${f.type}`);
}
