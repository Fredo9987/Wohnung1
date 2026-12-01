import { get as idbGet, set as idbSet } from 'idb-keyval';
import { parseProject } from '../model/factory';
import { useStore } from './useStore';

const KEY = 'wohnplaner.project.v1';
let timer: ReturnType<typeof setTimeout> | undefined;
export let lastSaved: number | null = null;

/** Lädt das Projekt aus IndexedDB und aktiviert die automatische Speicherung. */
export async function initPersistence() {
  try {
    const raw = await idbGet(KEY);
    if (raw) {
      const p = parseProject(raw);
      useStore.setState({ project: p, past: [], future: [] });
    }
  } catch (e) {
    console.warn('Gespeichertes Projekt konnte nicht geladen werden', e);
    useStore.getState().showToast('Gespeichertes Projekt beschädigt – Standard geladen');
  }
  useStore.setState({ loaded: true });
  let prev = useStore.getState().project;
  useStore.subscribe((s) => {
    if (s.project === prev || s.dragging) return;
    prev = s.project;
    clearTimeout(timer);
    timer = setTimeout(() => void saveNow(), 400);
  });
  window.addEventListener('pagehide', () => void saveNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void saveNow();
  });
}

export async function saveNow() {
  try {
    await idbSet(KEY, useStore.getState().project);
    lastSaved = Date.now();
  } catch (e) {
    console.warn('Speichern fehlgeschlagen', e);
  }
}
