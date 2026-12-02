// Abschnitt 3: Einstellungen, automatisch aus SETTINGS_SCHEMA erzeugt.
import { t, numberLocale } from './i18n.js';
import { SETTINGS_SCHEMA, PRESETS, matchingPreset } from './settings.js';
import { state, on, setSetting, resetSettings, applyPreset, saveCustomPreset, deleteCustomPreset } from './store.js';
import { toast } from './ui-toast.js';

const fmtNum = (v) => Number(v).toLocaleString(numberLocale, { maximumFractionDigits: 2 });

const sameValues = (values, settings) => Object.entries(values).every(([k, v]) => settings[k] === v);

function initPresets() {
  const box = document.querySelector('#presets');
  const hint = document.querySelector('#preset-hint');
  const form = document.querySelector('#preset-save');
  const nameInput = document.querySelector('#preset-name');
  let entries = [];

  function chip(p, custom) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab' + (custom ? ' custom' : '');
    b.title = custom ? t('Eigenes Preset') : t(p.hint);
    b.append(custom ? p.label : t(p.label));
    b.addEventListener('click', () => applyPreset(p.values));
    if (custom) {
      const del = document.createElement('span');
      del.className = 'tab-del';
      del.textContent = '×';
      del.title = t('„{name}“ löschen', { name: p.label });
      del.setAttribute('role', 'button');
      del.setAttribute('aria-label', t('Preset {name} löschen', { name: p.label }));
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        if (confirm(t('Preset „{name}“ löschen?', { name: p.label }))) deleteCustomPreset(p.id);
      });
      b.append(del);
    }
    return b;
  }

  function render() {
    entries = [
      ...PRESETS.map((p) => ({ p, custom: false })),
      ...state.customPresets.map((p) => ({ p, custom: true })),
    ].map((e) => ({ ...e, el: chip(e.p, e.custom) }));
    box.replaceChildren(...entries.map((e) => e.el));
    sync();
  }

  function sync() {
    const builtIn = matchingPreset(state.settings);
    let activeEntry = null;
    for (const e of entries) {
      const on = e.custom ? sameValues(e.p.values, state.settings) : e.p.id === builtIn;
      e.el.classList.toggle('active', on);
      e.el.setAttribute('aria-pressed', on);
      if (on && !activeEntry) activeEntry = e;
    }
    hint.textContent = !activeEntry
      ? t('Eigene Einstellungen (kein Preset aktiv). Mit Namen speichern, um sie wiederzuverwenden.')
      : activeEntry.custom ? t('Eigenes Preset „{name}“ (nur auf diesem Gerät gespeichert).', { name: activeEntry.p.label }) : t(activeEntry.p.hint);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const label = nameInput.value.trim();
    if (!label) { nameInput.focus(); return; }
    if (PRESETS.some((p) => [p.label, t(p.label)].some((l) => l.toLowerCase() === label.toLowerCase()))) {
      toast(t('Diesen Namen hat schon ein fertiges Preset'), { error: true });
      return;
    }
    const exists = state.customPresets.some((p) => p.label.toLowerCase() === label.toLowerCase());
    if (exists && !confirm(t('„{name}“ gibt es schon. Mit den aktuellen Einstellungen überschreiben?', { name: label }))) return;
    saveCustomPreset(label);
    nameInput.value = '';
    toast(exists ? t('„{name}“ aktualisiert', { name: label }) : t('Preset „{name}“ gespeichert', { name: label }));
  });

  render();
  on('presets', render);
  on('settings', sync);
}

export function initSettings(container) {
  initPresets();
  const groups = [...new Set(SETTINGS_SCHEMA.map((f) => f.group))];
  const refreshers = [];

  for (const group of groups) {
    const section = document.createElement('fieldset');
    section.className = 'settings-group';
    section.innerHTML = `<legend>${t(group)}</legend>`;
    for (const field of SETTINGS_SCHEMA.filter((f) => f.group === group)) {
      const { el, refresh } = buildField(field);
      section.append(el);
      refreshers.push(refresh);
    }
    container.append(section);
  }

  document.querySelector('#btn-reset-settings').addEventListener('click', () => {
    if (confirm(t('Alle Einstellungen auf Standard zurücksetzen?'))) resetSettings();
  });
  on('settings', () => refreshers.forEach((r) => r()));
}

function buildField(f) {
  const id = `set-${f.key}`;
  const row = document.createElement('div');
  row.className = `field field-${f.type}`;

  if (f.type === 'range') {
    row.innerHTML = `<label for="${id}"><span>${t(f.label)}</span><output id="${id}-out"></output></label>
      <input type="range" id="${id}" min="${f.min}" max="${f.max}" step="${f.step}">`;
    const input = row.querySelector('input');
    const out = row.querySelector('output');
    const show = (v) => (out.textContent = f.format ? t(f.format(v)) : `${fmtNum(v)}${f.unit ? ' ' + f.unit : ''}`);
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
    row.innerHTML = `<label for="${id}"><span>${t(f.label)}</span></label><select id="${id}"></select>`;
    const sel = row.querySelector('select');
    for (const [value, label] of Object.entries(f.options)) sel.add(new Option(t(label), value));
    sel.addEventListener('change', () => setSetting(f.key, sel.value));
    const refresh = () => (sel.value = state.settings[f.key]);
    refresh();
    return { el: row, refresh };
  }

  if (f.type === 'color') {
    row.innerHTML = `<label><span>${t(f.label)}</span><output></output></label><div class="swatches"></div>`;
    const out = row.querySelector('output');
    const box = row.querySelector('.swatches');
    const buttons = f.swatches.map(([color, name]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.setProperty('--c', color);
      b.title = t(name);
      b.setAttribute('aria-label', t(name));
      b.dataset.color = color;
      b.addEventListener('click', () => setSetting(f.key, color));
      return b;
    });
    const custom = document.createElement('input');
    custom.type = 'color';
    custom.className = 'swatch-custom';
    custom.title = t('Eigene Farbe');
    custom.setAttribute('aria-label', t('Eigene Farbe'));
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
