import { get as idbGet, set as idbSet } from 'idb-keyval';
import { defaultApartment, parseProject } from '../model/factory';
import { presetLayouts } from '../data/variants';
import { useStore } from './useStore';

const KEY = 'wohnplaner.project.v2';
let timer: ReturnType<typeof setTimeout> | undefined;
export let lastSaved: number | null = null;

/** Lädt das Projekt aus IndexedDB und aktiviert die automatische Speicherung. */
export async function initPersistence() {
  try {
    const raw = await idbGet(KEY);
    if (raw) {
      const p = parseProject(raw);
      // Neuere Grundriss-Daten mitgeliefert? Dann Geometrie und Vorschläge aktualisieren, eigene Varianten behalten.
      const fresh = defaultApartment();
      if ((p.apartment.revision ?? 0) < (fresh.revision ?? 0)) {
        const own = p.layouts.filter((l) => !l.id.startsWith('preset-'));
        p.apartment = fresh;
        p.layouts = [...presetLayouts(), ...own];
        if (!p.layouts.some((l) => l.id === p.activeLayoutId)) p.activeLayoutId = p.layouts[0].id;
        setTimeout(() => useStore.getState().showToast('Grundriss auf die neuesten Maße aktualisiert'), 600);
      }
      // Couch- und Beistelltische haben jetzt eine eigene Kategorie
      for (const l of p.layouts) for (const it of l.items) if (it.category === 'Esstische' && /^(coffee-|side-table)/.test(it.catalogId)) it.category = 'Couchtische';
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
