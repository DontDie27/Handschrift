// Zentraler Zustand + Persistenz (localStorage) + einfacher Event-Bus.
// Module hören mit on('glyphs' | 'settings' | 'text', fn) auf Änderungen.
import { t } from './i18n.js';
import { DEFAULT_SETTINGS } from './settings.js';

const KEYS = { glyphs: 'hs.glyphs.v1', settings: 'hs.settings.v1', text: 'hs.text.v1', presets: 'hs.presets.v1', profiles: 'hs.profiles.v1' };
/** Speicherort der Buchstaben je Handschrift (Profil „default“ = bisheriger Speicherplatz). */
const glyphKey = (id) => (id === 'default' ? KEYS.glyphs : `hs.glyphs.${id}`);

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn('Speichern fehlgeschlagen', err);
    emit('storage-error', err);
    return false;
  }
}

const listeners = new Map();
export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => listeners.get(event).delete(fn);
}
export function emit(event, data) {
  listeners.get(event)?.forEach((fn) => fn(data));
}

const profiles = load(KEYS.profiles, null) ?? { active: 'default', list: [{ id: 'default', name: '' }] };
if (!profiles.list.some((p) => p.id === profiles.active)) profiles.active = profiles.list[0].id;

export const state = {
  /** Mehrere Handschriften: { active, list: [{ id, name }] } (name '' = Standardname) */
  profiles,
  /** { [zeichen]: Variante[] }  Variante = { adv, strokes: [{ width, points: [[x, y, druck]] }] } */
  glyphs: load(glyphKey(profiles.active), {}),
  settings: { ...DEFAULT_SETTINGS, ...load(KEYS.settings, {}) },
  text: load(KEYS.text, ''),
  /** Eigene Presets: [{ id, label, values }] (nur auf diesem Gerät) */
  customPresets: load(KEYS.presets, []),
};

// ---- Glyphen ----
function glyphsChanged() {
  persist(glyphKey(state.profiles.active), state.glyphs);
  emit('glyphs');
}

// ---- Mehrere Handschriften ----
function profilesChanged() {
  persist(KEYS.profiles, state.profiles);
  emit('profiles');
}
export function switchProfile(id) {
  if (id === state.profiles.active || !state.profiles.list.some((p) => p.id === id)) return;
  state.profiles.active = id;
  state.glyphs = load(glyphKey(id), {});
  profilesChanged();
  emit('glyphs');
}
export function createProfile(name) {
  const id = `p${Date.now().toString(36)}`;
  state.profiles.list.push({ id, name });
  persist(glyphKey(id), {});
  switchProfile(id);
  return id;
}
export function renameProfile(id, name) {
  const p = state.profiles.list.find((x) => x.id === id);
  if (!p) return;
  p.name = name;
  profilesChanged();
}
export function deleteProfile(id) {
  if (state.profiles.list.length < 2) return false;
  state.profiles.list = state.profiles.list.filter((p) => p.id !== id);
  try { localStorage.removeItem(glyphKey(id)); } catch {}
  if (state.profiles.active === id) {
    state.profiles.active = state.profiles.list[0].id;
    state.glyphs = load(glyphKey(state.profiles.active), {});
    emit('glyphs');
  }
  profilesChanged();
  return true;
}
export function addVariant(ch, variant) {
  (state.glyphs[ch] ||= []).push(variant);
  glyphsChanged();
}
export function replaceVariant(ch, index, variant) {
  state.glyphs[ch][index] = variant;
  glyphsChanged();
}
/** Mehrere Zeichen auf einmal ersetzen (Scan): Map<Zeichen, Variante[]> */
export function replaceAllVariants(byChar) {
  for (const [ch, variants] of byChar) state.glyphs[ch] = [...variants];
  glyphsChanged();
}
export function removeVariant(ch, index) {
  state.glyphs[ch].splice(index, 1);
  if (!state.glyphs[ch].length) delete state.glyphs[ch];
  glyphsChanged();
}
export function clearGlyphs() {
  state.glyphs = {};
  glyphsChanged();
}
export function importGlyphs(data, { merge = true } = {}) {
  const incoming = data.glyphs ?? data;
  if (typeof incoming !== 'object' || Array.isArray(incoming)) throw new Error(t('Ungültige Datei'));
  if (!merge) state.glyphs = {};
  for (const [ch, variants] of Object.entries(incoming)) {
    if (!Array.isArray(variants)) continue;
    const ok = variants.filter((v) => v && Array.isArray(v.strokes) && typeof v.adv === 'number');
    if (ok.length) (state.glyphs[ch] ||= []).push(...ok);
  }
  if (Array.isArray(data.presets)) {
    for (const p of data.presets) {
      if (!p || typeof p.label !== 'string' || typeof p.values !== 'object') continue;
      const existing = state.customPresets.find((x) => x.label === p.label);
      if (existing) existing.values = p.values;
      else state.customPresets.push({ id: p.id || `c${Math.random().toString(36).slice(2)}`, label: p.label, values: p.values });
    }
    presetsChanged();
  }
  if (data.settings && typeof data.settings === 'object') {
    state.settings = { ...state.settings, ...data.settings };
    persist(KEYS.settings, state.settings);
    emit('settings');
  }
  glyphsChanged();
}

// ---- Einstellungen ----
export function setSetting(key, value) {
  state.settings[key] = value;
  persist(KEYS.settings, state.settings);
  emit('settings', key);
}
export function applyPreset(values) {
  state.settings = { ...state.settings, ...values };
  persist(KEYS.settings, state.settings);
  emit('settings');
}
export function resetSettings() {
  state.settings = { ...DEFAULT_SETTINGS, seed: state.settings.seed };
  persist(KEYS.settings, state.settings);
  emit('settings');
}

// ---- Eigene Presets ----
function presetsChanged() {
  persist(KEYS.presets, state.customPresets);
  emit('presets');
}
/** Speichert die aktuellen Einstellungen unter einem Namen (gleicher Name = überschreiben). */
export function saveCustomPreset(label) {
  const { seed, ...values } = state.settings;
  const existing = state.customPresets.find((p) => p.label.toLowerCase() === label.toLowerCase());
  if (existing) existing.values = values;
  else state.customPresets.push({ id: `c${Date.now().toString(36)}`, label, values });
  presetsChanged();
}
export function deleteCustomPreset(id) {
  state.customPresets = state.customPresets.filter((p) => p.id !== id);
  presetsChanged();
}

// ---- Text ----
export function setText(text) {
  state.text = text;
  persist(KEYS.text, text);
  emit('text');
}
