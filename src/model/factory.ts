import apartmentJson from '../data/apartment.json';
import type { Apartment, CatalogEntry, FurnitureItem, Layout, Project } from './types';

export const PROJECT_VERSION = 1;

export function uid(prefix = 'id'): string {
  const r = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}${r}`;
}

export function defaultApartment(): Apartment {
  return structuredClone(apartmentJson as unknown as Apartment);
}

export function itemFromCatalog(e: CatalogEntry, x: number, y: number, rotation = 0, overrides: Partial<FurnitureItem> = {}): FurnitureItem {
  return {
    id: uid('m'),
    catalogId: e.id,
    name: e.name,
    category: e.category,
    symbol: e.symbol,
    x,
    y,
    z: e.z ?? 0,
    width: e.width,
    depth: e.depth,
    height: e.height,
    heightSource: e.heightMeasured ? 'measured' : 'default',
    rotation,
    color: e.color,
    material: e.material,
    ...(e.price != null ? { price: e.price } : {}),
    ...(e.params ? { params: { ...e.params } } : {}),
    ...overrides,
  };
}

export function emptyLayout(name = 'Leerer Grundriss'): Layout {
  const now = Date.now();
  return { id: uid('v'), name, items: [], createdAt: now, updatedAt: now };
}

export function newProject(layouts?: Layout[]): Project {
  const ls = layouts && layouts.length ? layouts : [emptyLayout('Meine Einrichtung')];
  return {
    schema: 'wohnplaner.project',
    version: PROJECT_VERSION,
    apartment: defaultApartment(),
    layouts: ls,
    activeLayoutId: ls[0].id,
    customCatalog: [],
    settings: { minWalkway: 60, standingHeight: 200 },
  };
}

/** Validiert und migriert ein importiertes Projekt (wirft bei ungültigen Daten). */
export function parseProject(data: unknown): Project {
  const p = data as Partial<Project>;
  if (!p || typeof p !== 'object') throw new Error('Keine gültige Projektdatei.');
  if (p.schema !== 'wohnplaner.project') throw new Error('Unbekanntes Dateiformat (schema fehlt).');
  if (!p.apartment || !Array.isArray(p.apartment.rooms) || !Array.isArray(p.apartment.walls)) throw new Error('Wohnungsgeometrie fehlt oder ist unvollständig.');
  if (!Array.isArray(p.layouts) || p.layouts.length === 0) throw new Error('Keine Einrichtungsvarianten enthalten.');
  for (const l of p.layouts) {
    if (!Array.isArray(l.items)) throw new Error(`Variante „${l.name}“ ist beschädigt.`);
    for (const it of l.items) {
      for (const k of ['x', 'y', 'width', 'depth', 'height', 'rotation'] as const) {
        if (typeof it[k] !== 'number' || !Number.isFinite(it[k])) throw new Error(`Möbel „${it.name}“: Wert ${k} ungültig.`);
      }
      it.z ??= 0;
      it.heightSource ??= 'default';
      it.material ??= '';
    }
  }
  const project: Project = {
    schema: 'wohnplaner.project',
    version: PROJECT_VERSION,
    apartment: p.apartment as Apartment,
    layouts: p.layouts as Layout[],
    activeLayoutId: p.layouts.some((l) => l.id === p.activeLayoutId) ? p.activeLayoutId! : p.layouts[0].id,
    customCatalog: Array.isArray(p.customCatalog) ? p.customCatalog : [],
    settings: { minWalkway: 60, standingHeight: 200, ...(p.settings ?? {}) },
  };
  project.apartment.fixtures ??= [];
  project.apartment.slopes ??= [];
  project.apartment.openings ??= [];
  return project;
}
