// Android-App: neue Version auf GitHub finden und auf Wunsch installieren.
// Jede Veröffentlichung legt auf dem Zweig „apk“ die Datei Handschrift.apk und update.json
// ({ version, apk }) ab (scripts/publish-apk.sh); der Zweig enthält immer nur die neueste Version.
import { t } from './i18n.js';
import { APP_VERSION } from './version.js';
import { toast } from './ui-toast.js';

const MANIFEST = 'https://raw.githubusercontent.com/DontDie27/Handschrift/apk/update.json';
const LAST_CHECK = 'hs.updcheck';
const INTERVAL = 6 * 3600 * 1000;

const parts = (v) => String(v).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
export function isNewer(remote, local) {
  const a = parts(remote), b = parts(local);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
}

/** @returns {Promise<{ version, url } | null>} neuere Version oder null */
export async function findUpdate() {
  const res = await fetch(`${MANIFEST}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const info = await res.json();
  const installed = window.AndroidBridge?.appVersion?.() || APP_VERSION;
  if (!info.apk || !isNewer(info.version, installed)) return null;
  return { version: info.version, url: info.apk };
}

function offer({ version, url }) {
  const bar = document.querySelector('#install-bar');
  const btn = document.querySelector('#btn-install');
  document.querySelector('#install-text').textContent = t('Version {v} verfügbar', { v: version });
  btn.textContent = t('Installieren');
  btn.hidden = false;
  btn.onclick = () => window.AndroidBridge.installUpdate(url);
  document.querySelector('#btn-install-close').onclick = () => { bar.hidden = true; };
  bar.hidden = false;
}

/** Manuell („Nach Updates suchen“). */
export async function checkNow() {
  try {
    const u = await findUpdate();
    if (u) offer(u);
    else toast(t('Du hast die neueste Version.'));
  } catch {
    toast(t('Update-Prüfung fehlgeschlagen'), { error: true });
  }
}

/** Beim Start der Android-App höchstens alle 6 Stunden still prüfen. */
export function initUpdates() {
  if (typeof window.AndroidBridge?.installUpdate !== 'function') return;
  let last = 0;
  try { last = Number(localStorage.getItem(LAST_CHECK)) || 0; } catch {}
  if (Date.now() - last < INTERVAL) return;
  try { localStorage.setItem(LAST_CHECK, String(Date.now())); } catch {}
  findUpdate().then((u) => u && offer(u)).catch(() => {});
}
