// Mehrere Handschriften: Auswahl (in „Meine Schrift“ und „Aussehen“), neu, umbenennen, löschen.
import { t } from './i18n.js';
import { state, on, switchProfile, createProfile, renameProfile, deleteProfile } from './store.js';
import { toast } from './ui-toast.js';

const nameOf = (p, i) => p.name || t('Handschrift {n}', { n: i + 1 });

function render() {
  const { list, active } = state.profiles;
  for (const sel of document.querySelectorAll('.profile-select')) {
    sel.replaceChildren(...list.map((p, i) => new Option(nameOf(p, i), p.id, false, p.id === active)));
    sel.value = active;
    sel.hidden = sel.classList.contains('compact') && list.length < 2; // im Schreiben-Bereich nur bei mehreren
  }
  const del = document.querySelector('#btn-profile-delete');
  if (del) del.disabled = list.length < 2;
}

export function initProfiles() {
  for (const sel of document.querySelectorAll('.profile-select')) {
    sel.addEventListener('change', () => switchProfile(sel.value));
  }
  document.querySelector('#btn-profile-new')?.addEventListener('click', () => {
    const name = prompt(t('Name der neuen Handschrift'), '')?.trim();
    if (name == null || name === '') return;
    createProfile(name);
    toast(t('„{name}“ angelegt', { name }));
  });
  document.querySelector('#btn-profile-rename')?.addEventListener('click', () => {
    const i = state.profiles.list.findIndex((p) => p.id === state.profiles.active);
    const p = state.profiles.list[i];
    const name = prompt(t('Neuer Name'), nameOf(p, i))?.trim();
    if (name) renameProfile(p.id, name);
  });
  document.querySelector('#btn-profile-delete')?.addEventListener('click', () => {
    const i = state.profiles.list.findIndex((p) => p.id === state.profiles.active);
    const p = state.profiles.list[i];
    if (!confirm(t('Handschrift „{name}“ mit allen Zeichen löschen?', { name: nameOf(p, i) }))) return;
    deleteProfile(p.id);
  });
  render();
  on('profiles', render);
}
