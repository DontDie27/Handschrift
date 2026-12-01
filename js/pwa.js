// Installierbare Web-App (PWA): Offline-Betrieb, Installieren-Knopf, iOS-Hinweis, dauerhafter Speicher.
import { toast } from './ui-toast.js';

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function initPwa() {
  // In der Android-App (WebView) übernimmt die App selbst diese Aufgaben
  if (window.AndroidBridge) return;

  const bar = document.querySelector('#install-bar');
  const btn = document.querySelector('#btn-install');
  const text = document.querySelector('#install-text');
  const close = document.querySelector('#btn-install-close');
  const dismissed = () => { try { return localStorage.getItem('hs.installDismissed') === '1'; } catch { return false; } };
  close.addEventListener('click', () => {
    bar.hidden = true;
    try { localStorage.setItem('hs.installDismissed', '1'); } catch {}
  });

  // Android/Chrome/Edge: echter Installieren-Dialog
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (dismissed()) return;
    text.textContent = 'Als App installieren: startet wie eine echte App und funktioniert offline.';
    btn.hidden = false;
    bar.hidden = false;
  });
  btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => {});
    deferred = null;
    bar.hidden = true;
  });
  window.addEventListener('appinstalled', () => { bar.hidden = true; toast('App installiert'); });

  // iPhone/iPad: Safari kann nicht per Knopf installieren, also Anleitung zeigen
  if (isIOS() && !isStandalone() && !dismissed()) {
    text.innerHTML = 'Als App nutzen: in Safari auf <strong>Teilen</strong> <span aria-hidden="true">⎋</span> tippen, dann <strong>„Zum Home-Bildschirm“</strong>.';
    btn.hidden = true;
    bar.hidden = false;
  }

  // Gezeichnete Buchstaben vor automatischem Löschen durch den Browser schützen
  navigator.storage?.persist?.().catch(() => {});

  // Offline-Betrieb + Update-Hinweis
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    const hadController = !!navigator.serviceWorker.controller; // erster Start: kein Neuladen nötig
    navigator.serviceWorker.register('sw.js').then((reg) => {
      const offer = (worker) => {
        const go = confirm('Eine neue Version der App ist da. Jetzt neu laden?');
        if (go) worker.postMessage('skipWaiting');
      };
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
        });
      });
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded || !hadController) return;
        reloaded = true;
        location.reload();
      });
    }).catch(() => { /* z. B. in eingebetteten Vorschauen nicht erlaubt */ });
  }
}
