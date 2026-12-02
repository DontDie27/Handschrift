// Untere Navigationsleiste: wechselt zwischen den Bereichen (#write, #font, #scan, #settings).
// Der Bereich steht in der Adresse, dadurch funktioniert auch die Zurück-Taste.
import { state, emit } from './store.js';

const VIEWS = ['write', 'font', 'scan', 'settings'];
const KEY = 'hs.view';

function initialView() {
  const h = location.hash.slice(1);
  if (VIEWS.includes(h)) return h;
  try {
    const saved = localStorage.getItem(KEY);
    if (VIEWS.includes(saved)) return saved;
  } catch {}
  // Neu hier: erst die eigene Schrift anlegen
  return Object.keys(state.glyphs).length < 10 ? 'font' : 'write';
}

function show(view) {
  for (const el of document.querySelectorAll('.view')) el.hidden = el.dataset.view !== view;
  for (const a of document.querySelectorAll('.bottom-nav [data-tab]')) {
    if (a.dataset.tab === view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  try { localStorage.setItem(KEY, view); } catch {}
  window.scrollTo({ top: 0, behavior: 'instant' });
  emit('view', view);
}

export function goTo(view) {
  if (location.hash.slice(1) !== view) history.pushState(null, '', `#${view}`);
  show(view);
}

export function initNav() {
  // Zurück/Vor-Taste und direkt eingegebene Adressen
  const fromUrl = () => {
    const h = location.hash.slice(1);
    if (VIEWS.includes(h)) show(h);
  };
  window.addEventListener('hashchange', fromUrl);
  window.addEventListener('popstate', fromUrl);
  // Leiste und Links innerhalb der App: sofort umschalten
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    const view = a?.getAttribute('href').slice(1);
    if (!VIEWS.includes(view)) return;
    e.preventDefault();
    goTo(view);
  });
  const v = initialView();
  if (location.hash.slice(1) !== v) history.replaceState(null, '', `#${v}`);
  show(v);
}
