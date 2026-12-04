// Bereich „Einstellungen“: Sprache, Darstellung, Version, Updates.
import { t, lang, LANGUAGES, setLanguage } from './i18n.js';
import { APP_VERSION } from './version.js';
import { state, on } from './store.js';
import { ALL_CHARS } from './alphabet.js';
import { toast } from './ui-toast.js';
import { checkNow } from './updates.js';

const $ = (s) => document.querySelector(s);

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

function applyDesign(d) {
  if (d && d !== 'glass') document.documentElement.dataset.design = d;
  else delete document.documentElement.dataset.design;
  syncThemeColor();
}

/** Farbe der Browser-/Statusleiste an das Design anpassen. */
function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  requestAnimationFrame(() => {
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if (bg) meta.setAttribute('content', bg);
  });
}

export function initAppSettings() {
  const langSel = $('#app-lang');
  for (const [code, name] of Object.entries(LANGUAGES)) langSel.add(new Option(name, code));
  langSel.value = lang;
  langSel.addEventListener('change', () => setLanguage(langSel.value));

  // Design (Glassmorphism, Flat, Neumorphism …): sofort anwenden, Statusleistenfarbe anpassen
  const designSel = $('#app-design');
  let design = 'glass';
  try { design = localStorage.getItem('hs.design') || 'glass'; } catch {}
  designSel.value = design;
  applyDesign(design);
  designSel.addEventListener('change', () => {
    try { localStorage.setItem('hs.design', designSel.value); } catch {}
    applyDesign(designSel.value);
  });

  const themeSel = $('#app-theme');
  let theme = 'system';
  try { theme = localStorage.getItem('hs.theme') || 'system'; } catch {}
  themeSel.value = theme;
  themeSel.addEventListener('change', () => {
    try { localStorage.setItem('hs.theme', themeSel.value); } catch {}
    applyTheme(themeSel.value);
    syncThemeColor();
  });

  $('#app-version').textContent = APP_VERSION;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  $('#app-platform').textContent = t(window.AndroidBridge ? 'Android-App' : standalone ? 'Installierte Web-App' : 'Im Browser');
  const count = () => ($('#app-glyph-count').textContent = t('{n} von {total}', {
    n: ALL_CHARS.filter((c) => state.glyphs[c]?.length).length, total: ALL_CHARS.length,
  }));
  count();
  on('glyphs', count);

  $('#btn-check-update').addEventListener('click', async () => {
    if (typeof window.AndroidBridge?.installUpdate === 'function') { checkNow(); return; }
    if (window.AndroidBridge) { toast(t('Bitte einmal die neueste APK installieren.')); return; }
    if (!navigator.onLine) { toast(t('Ohne Internetverbindung kann nicht nach Updates gesucht werden.'), { error: true }); return; }
    const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => null);
    if (!reg) { location.reload(); return; }
    await reg.update().catch(() => {});
    if (reg.installing || reg.waiting) toast(t('Neue Version wird geladen …'));
    else toast(t('Die App ist auf dem neuesten Stand.'));
  });
}
