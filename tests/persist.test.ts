// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { set } from 'idb-keyval';
import { initialProject, useStore } from '../src/store/useStore';
import { defaultApartment, emptyLayout } from '../src/model/factory';

describe('Gespeichertes Projekt + neuere Grundriss-Daten', () => {
  it('aktualisiert Geometrie und Vorschläge, behält eigene Varianten', async () => {
    const old = initialProject();
    old.apartment = { ...defaultApartment(), revision: 1, rooms: defaultApartment().rooms.slice(0, 3) };
    const mine = { ...emptyLayout('Meine Variante'), id: 'eigene-1' };
    old.layouts = [...old.layouts, mine];
    old.activeLayoutId = 'eigene-1';
    await set('wohnplaner.project.v2', old);
    const { initPersistence } = await import('../src/store/persist');
    await initPersistence();
    const p = useStore.getState().project;
    expect(p.apartment.revision).toBe(defaultApartment().revision);
    expect(p.apartment.rooms.length).toBe(9);
    expect(p.layouts.some((l) => l.id === 'eigene-1')).toBe(true);
    expect(p.activeLayoutId).toBe('eigene-1');
    expect(p.apartment.fixtures.find((f) => f.id === 'f-heizkoerper')!.depth).toBe(35);
  });
});
