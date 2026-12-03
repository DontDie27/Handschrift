// Bereich „Einstellungen“: Sprache, Darstellung, Version, Updates.
import { t, lang, LANGUAGES, setLanguage } from './i18n.js';
import { APP_VERSION } from './version.js';
import { state, on } from './store.js';
import { ALL_CHARS } from './alphabet.js';
import { toast } from './ui-toast.js';
import { layoutDocument, renderPageToCanvas } from './renderer.js';
import { buildSdocx } from './sdocx.js';

const $ = (s) => document.querySelector(s);

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

export function initAppSettings() {
  const langSel = $('#app-lang');
  for (const [code, name] of Object.entries(LANGUAGES)) langSel.add(new Option(name, code));
  langSel.value = lang;
  langSel.addEventListener('change', () => setLanguage(langSel.value));

  const themeSel = $('#app-theme');
  let theme = 'system';
  try { theme = localStorage.getItem('hs.theme') || 'system'; } catch {}
  themeSel.value = theme;
  themeSel.addEventListener('change', () => {
    try { localStorage.setItem('hs.theme', themeSel.value); } catch {}
    applyTheme(themeSel.value);
  });

  // Test (nur Android-App): Was legt Samsung Notes beim Kopieren in die Zwischenablage?
  $('#btn-cliptest').addEventListener('click', () => {
    if (typeof window.AndroidBridge?.inspectClipboard === 'function') window.AndroidBridge.inspectClipboard();
    else toast(t(window.AndroidBridge
      ? 'Diese Android-App ist zu alt. Bitte die neueste APK installieren (Version unten unter „Über die App“).'
      : 'Funktioniert nur in der Android-App (APK), nicht auf der Webseite.'), { error: true });
  });

  // Test 2: eigene Striche so in die Zwischenablage legen, wie Samsung Notes es selbst tut
  const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
  for (const [id, variant] of [['#btn-clipcopy-a', 1], ['#btn-clipcopy-b', 2]]) {
    $(id).addEventListener('click', async () => {
      if (typeof window.AndroidBridge?.copyStrokesTest !== 'function') {
        toast(t(window.AndroidBridge
          ? 'Diese Android-App ist zu alt. Bitte die neueste APK installieren (Version unten unter „Über die App“).'
          : 'Funktioniert nur in der Android-App (APK), nicht auf der Webseite.'), { error: true });
        return;
      }
      try {
        const doc = layoutDocument(state.text, state.glyphs, state.settings);
        const sd = await buildSdocx(doc, state.glyphs, state.settings, { insert: true });
        if (!sd.strokeCount) { toast(t('Keine gezeichneten Buchstaben im Text'), { error: true }); return; }
        const canvas = renderPageToCanvas(doc, 0, state.glyphs, state.settings, 3);
        const jpg = new Uint8Array(await (await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85))).arrayBuffer());
        window.AndroidBridge.copyStrokesTest(b64(sd.bytes), b64(jpg), variant);
      } catch (err) {
        toast(err.message, { error: true });
      }
    });
  }

  $('#app-version').textContent = APP_VERSION;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  $('#app-platform').textContent = t(window.AndroidBridge ? 'Android-App' : standalone ? 'Installierte Web-App' : 'Im Browser');
  const count = () => ($('#app-glyph-count').textContent = t('{n} von {total}', {
    n: ALL_CHARS.filter((c) => state.glyphs[c]?.length).length, total: ALL_CHARS.length,
  }));
  count();
  on('glyphs', count);

  $('#btn-check-update').addEventListener('click', async () => {
    if (window.AndroidBridge) { toast(t('Updates werden in der Android-App über eine neue APK installiert.')); return; }
    if (!navigator.onLine) { toast(t('Ohne Internetverbindung kann nicht nach Updates gesucht werden.'), { error: true }); return; }
    const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => null);
    if (!reg) { location.reload(); return; }
    await reg.update().catch(() => {});
    if (reg.installing || reg.waiting) toast(t('Neue Version wird geladen …'));
    else toast(t('Die App ist auf dem neuesten Stand.'));
  });
}
