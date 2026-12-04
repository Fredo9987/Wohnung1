import { create } from 'zustand';
import type { Apartment, CatalogEntry, FurnitureItem, Layout, Project, Vec2 } from '../model/types';
import { defaultApartment, emptyLayout, itemFromCatalog, newProject, uid } from '../model/factory';
import { presetLayouts } from '../data/variants';
import { roomAt } from '../checks/validate';
import { normalizeAngle, slopeExtentFromPitch, slopePitchFromExtent } from '../geometry/geom';

export type Selection = { kind: 'item' | 'fixture' | 'room' | 'wall' | 'opening' | 'slope'; id: string } | null;
export type Tool = 'select' | 'measure';
export type Sheet = 'none' | 'library' | 'props' | 'view' | 'variants' | 'more' | 'list' | 'geometry' | 'issues' | 'custom' | 'help' | 'score' | 'auto' | 'compare';

export interface View {
  scale: number; // Pixel pro cm
  x: number;
  y: number;
}

export interface UiPrefs {
  grid: 0 | 5 | 10;
  showDims: boolean;
  showSlopes: boolean;
  showChecks: boolean;
  showDistances: boolean;
  showLabels: boolean;
  snap: boolean;
  theme: 'system' | 'light' | 'dark';
  /** Favoriten-Möbel (Katalog-IDs) für die Leiste am Handy */
  favorites: string[];
  /** zuletzt eingefügte Möbel (Katalog-IDs) */
  recent: string[];
}

export interface Measurement {
  id: string;
  a: Vec2;
  b: Vec2;
}

interface State {
  project: Project;
  loaded: boolean;
  past: Project[];
  future: Project[];
  selection: Selection;
  tool: Tool;
  sheet: Sheet;
  focusMode: boolean;
  prefs: UiPrefs;
  view: View;
  viewport: { w: number; h: number };
  measurements: Measurement[];
  pendingMeasure: Vec2 | null;
  dragging: boolean;
  toast: string | null;
  /** Oberfläche: 'cad' (Computer) oder 'app' (iPhone, verspielt). */
  skin: 'cad' | 'app';
  /** 2D-Grundriss oder 3D-Ansicht. */
  mode3d: boolean;
  setMode3d: (b: boolean) => void;
  /** Möbel wird gerade aus der Bibliothek gezogen (Bildschirmposition). */
  libDrag: { entry: CatalogEntry; x: number; y: number } | null;
  setLibDrag: (d: { entry: CatalogEntry; x: number; y: number } | null) => void;
  /** Finger/Maus über dem Papierkorb. */
  trashHover: boolean;
  setTrashHover: (b: boolean) => void;
  /** Möbel per langem Drücken „angehoben“. */
  liftedId: string | null;
  setLiftedId: (id: string | null) => void;
  /** Kurzer Erfolgs-Hinweis an einem Möbel (z. B. „Passt!“). */
  flash: { itemId: string; text: string; at: number } | null;
  setSkin: (s: 'cad' | 'app') => void;
  setFlash: (f: { itemId: string; text: string } | null) => void;

  // Kern
  setProject: (p: Project, opts?: { record?: boolean }) => void;
  commit: (fn: (draft: Project) => void) => void;
  checkpoint: () => void;
  dropCheckpoint: () => void;
  undo: () => void;
  redo: () => void;

  // UI
  select: (s: Selection) => void;
  setTool: (t: Tool) => void;
  setSheet: (s: Sheet) => void;
  setPrefs: (p: Partial<UiPrefs>) => void;
  setView: (v: View) => void;
  setViewport: (w: number, h: number) => void;
  setFocusMode: (b: boolean) => void;
  setDragging: (b: boolean) => void;
  addMeasurement: (a: Vec2, b: Vec2) => void;
  setPendingMeasure: (p: Vec2 | null) => void;
  clearMeasurements: () => void;
  showToast: (msg: string) => void;

  // Möbel
  activeLayout: () => Layout;
  addItem: (e: CatalogEntry, at?: Vec2) => string;
  updateItem: (id: string, patch: Partial<FurnitureItem>, opts?: { record?: boolean }) => void;
  deleteItem: (id: string) => void;
  duplicateItem: (id: string) => void;
  rotateItem: (id: string, delta: number) => void;
  refreshRooms: () => void;

  // Varianten
  setActiveLayout: (id: string) => void;
  addLayout: (name: string) => void;
  duplicateLayout: (id: string) => void;
  renameLayout: (id: string, name: string) => void;
  deleteLayout: (id: string) => void;
  clearLayout: (id: string) => void;
  restorePresets: () => void;

  // Geometrie
  updateApartment: (fn: (a: Apartment) => void) => void;
  resetApartment: () => void;
  stretch: (axis: 'x' | 'y', a: number, b: number, delta: number) => void;
  setSlopeParam: (id: string, key: 'kneeHeight' | 'pitchDeg' | 'roomHeight' | 'extent', value: number) => void;

  // Eigene Möbel
  addCustomEntry: (e: CatalogEntry) => void;
  deleteCustomEntry: (id: string) => void;
}

const HISTORY_LIMIT = 120;

export const DEFAULT_PREFS: UiPrefs = {
  grid: 0,
  showDims: true,
  showSlopes: true,
  showChecks: true,
  showDistances: true,
  showLabels: true,
  snap: true,
  theme: 'system',
  favorites: [],
  recent: [],
};

function loadPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem('wohnplaner.prefs');
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    /* privater Modus o.ä. */
  }
  return DEFAULT_PREFS;
}

export function initialProject(): Project {
  const p = newProject([...presetLayouts(), emptyLayout('Leerer Grundriss')]);
  return p;
}

function withRooms(apt: Apartment, items: FurnitureItem[]): FurnitureItem[] {
  return items.map((it) => {
    const r = roomAt(apt.rooms, { x: it.x, y: it.y });
    return r?.id === it.roomId ? it : { ...it, roomId: r?.id };
  });
}

export const useStore = create<State>((set, get) => ({
  project: initialProject(),
  loaded: false,
  past: [],
  future: [],
  selection: null,
  tool: 'select',
  sheet: 'none',
  focusMode: false,
  prefs: typeof window === 'undefined' ? DEFAULT_PREFS : loadPrefs(),
  view: { scale: 0.5, x: 20, y: 20 },
  viewport: { w: 0, h: 0 },
  measurements: [],
  pendingMeasure: null,
  dragging: false,
  toast: null,
  skin: typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches ? 'cad' : 'app',
  flash: null,
  mode3d: false,
  libDrag: null,
  setLibDrag: (libDrag) => set({ libDrag }),
  trashHover: false,
  setTrashHover: (trashHover) => (get().trashHover !== trashHover ? set({ trashHover }) : undefined),
  liftedId: null,
  setLiftedId: (liftedId) => set({ liftedId }),
  setMode3d: (mode3d) => set({ mode3d, tool: 'select', pendingMeasure: null }),
  setSkin: (skin) => set({ skin }),
  setFlash: (f) => set({ flash: f ? { ...f, at: Date.now() } : null }),

  setProject: (p, opts) => {
    const record = opts?.record ?? true;
    if (record) set((s) => ({ project: p, past: [...s.past, s.project].slice(-HISTORY_LIMIT), future: [] }));
    else set({ project: p });
  },
  commit: (fn) => {
    const draft = structuredClone(get().project);
    fn(draft);
    const l = draft.layouts.find((x) => x.id === draft.activeLayoutId);
    if (l) {
      l.items = withRooms(draft.apartment, l.items);
      l.updatedAt = Date.now();
    }
    get().setProject(draft);
  },
  checkpoint: () => set((s) => ({ past: [...s.past, s.project].slice(-HISTORY_LIMIT), future: [] })),
  dropCheckpoint: () => set((s) => ({ past: s.past.slice(0, -1) })),
  undo: () => {
    const { past, project, future } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future] });
    get().showToast('Rückgängig');
  },
  redo: () => {
    const { past, project, future } = get();
    if (!future.length) return;
    set({ project: future[0], past: [...past, project], future: future.slice(1) });
    get().showToast('Wiederholt');
  },

  select: (s) => {
    set({ selection: s });
    if (s && get().sheet === 'none') set({ sheet: 'props' });
    if (!s && get().sheet === 'props') set({ sheet: 'none' });
  },
  setTool: (t) => set({ tool: t, pendingMeasure: null }),
  setSheet: (sheet) => set({ sheet }),
  setPrefs: (p) => {
    const prefs = { ...get().prefs, ...p };
    set({ prefs });
    try {
      localStorage.setItem('wohnplaner.prefs', JSON.stringify(prefs));
    } catch {
      /* ignorieren */
    }
  },
  setView: (view) => set({ view }),
  setViewport: (w, h) => set({ viewport: { w, h } }),
  setFocusMode: (focusMode) => set({ focusMode }),
  setDragging: (dragging) => set({ dragging }),
  addMeasurement: (a, b) => set((s) => ({ measurements: [...s.measurements, { id: uid('mm'), a, b }], pendingMeasure: null })),
  setPendingMeasure: (p) => set({ pendingMeasure: p }),
  clearMeasurements: () => set({ measurements: [], pendingMeasure: null }),
  showToast: (msg) => {
    set({ toast: msg });
    const t = msg;
    setTimeout(() => {
      if (get().toast === t) set({ toast: null });
    }, 1600);
  },

  activeLayout: () => {
    const p = get().project;
    return p.layouts.find((l) => l.id === p.activeLayoutId) ?? p.layouts[0];
  },
  addItem: (e, at) => {
    const { view, viewport } = get();
    const pos = at ?? { x: (viewport.w / 2 - view.x) / view.scale, y: (viewport.h / 2 - view.y) / view.scale };
    const it = itemFromCatalog(e, Math.round(pos.x), Math.round(pos.y), 0);
    get().setPrefs({ recent: [e.id, ...get().prefs.recent.filter((r) => r !== e.id)].slice(0, 12) });
    get().commit((d) => {
      const l = d.layouts.find((x) => x.id === d.activeLayoutId)!;
      l.items.push(it);
    });
    set({ selection: { kind: 'item', id: it.id } });
    return it.id;
  },
  updateItem: (id, patch, opts) => {
    const record = opts?.record ?? true;
    const p = get().project;
    const layouts = p.layouts.map((l) =>
      l.id !== p.activeLayoutId ? l : { ...l, updatedAt: Date.now(), items: l.items.map((it) => (it.id === id ? { ...it, ...patch, ...(patch.rotation != null ? { rotation: normalizeAngle(patch.rotation) } : {}) } : it)) },
    );
    let next: Project = { ...p, layouts };
    if (record) {
      const l = next.layouts.find((x) => x.id === next.activeLayoutId)!;
      next = { ...next, layouts: next.layouts.map((x) => (x === l ? { ...l, items: withRooms(next.apartment, l.items) } : x)) };
    }
    get().setProject(next, { record });
  },
  deleteItem: (id) => {
    get().commit((d) => {
      const l = d.layouts.find((x) => x.id === d.activeLayoutId)!;
      l.items = l.items.filter((it) => it.id !== id);
    });
    set({ selection: null, sheet: get().sheet === 'props' ? 'none' : get().sheet });
  },
  duplicateItem: (id) => {
    const src = get().activeLayout().items.find((i) => i.id === id);
    if (!src) return;
    const copy: FurnitureItem = { ...structuredClone(src), id: uid('m'), x: src.x + 20, y: src.y + 20, name: src.name };
    get().commit((d) => {
      d.layouts.find((x) => x.id === d.activeLayoutId)!.items.push(copy);
    });
    set({ selection: { kind: 'item', id: copy.id } });
    get().showToast('Dupliziert');
  },
  refreshRooms: () => {
    const p = get().project;
    set({ project: { ...p, layouts: p.layouts.map((l) => (l.id === p.activeLayoutId ? { ...l, items: withRooms(p.apartment, l.items) } : l)) } });
  },
  rotateItem: (id, delta) => {
    const it = get().activeLayout().items.find((i) => i.id === id);
    if (it) get().updateItem(id, { rotation: it.rotation + delta });
  },

  setActiveLayout: (id) => set((s) => ({ project: { ...s.project, activeLayoutId: id }, selection: null })),
  addLayout: (name) => {
    const l = emptyLayout(name);
    get().commit((d) => {
      d.layouts.push(l);
      d.activeLayoutId = l.id;
    });
    set({ selection: null });
  },
  duplicateLayout: (id) => {
    const src = get().project.layouts.find((l) => l.id === id);
    if (!src) return;
    const now = Date.now();
    const copy: Layout = { ...structuredClone(src), id: uid('v'), name: `${src.name} (Kopie)`, createdAt: now, updatedAt: now };
    copy.items = copy.items.map((it) => ({ ...it, id: uid('m') }));
    get().commit((d) => {
      d.layouts.splice(d.layouts.findIndex((l) => l.id === id) + 1, 0, copy);
      d.activeLayoutId = copy.id;
    });
    set({ selection: null });
  },
  renameLayout: (id, name) =>
    get().commit((d) => {
      const l = d.layouts.find((x) => x.id === id);
      if (l) l.name = name;
    }),
  deleteLayout: (id) => {
    if (get().project.layouts.length <= 1) return get().showToast('Die letzte Variante kann nicht gelöscht werden');
    get().commit((d) => {
      d.layouts = d.layouts.filter((l) => l.id !== id);
      if (d.activeLayoutId === id) d.activeLayoutId = d.layouts[0].id;
    });
    set({ selection: null });
  },
  clearLayout: (id) => {
    get().commit((d) => {
      const l = d.layouts.find((x) => x.id === id);
      if (l) l.items = [];
    });
    set({ selection: null });
  },
  restorePresets: () => {
    const presets = presetLayouts().map((l) => ({ ...l, id: uid('v'), items: l.items.map((it) => ({ ...it, id: uid('m') })) }));
    get().commit((d) => {
      d.layouts.push(...presets);
      d.activeLayoutId = presets[0].id;
    });
  },

  updateApartment: (fn) =>
    get().commit((d) => {
      fn(d.apartment);
    }),
  resetApartment: () =>
    get().commit((d) => {
      d.apartment = defaultApartment();
    }),
  stretch: (axis, a, b, delta) =>
    get().commit((d) => {
      stretchProject(d, axis, a, b, delta);
    }),
  setSlopeParam: (id, key, value) =>
    get().updateApartment((a) => {
      const s = a.slopes.find((x) => x.id === id);
      if (!s || !Number.isFinite(value)) return;
      s[key] = value;
      if (key === 'extent') s.pitchDeg = Math.round(slopePitchFromExtent(s.kneeHeight, s.roomHeight, s.extent) * 10) / 10;
      else s.extent = Math.round(slopeExtentFromPitch(s.kneeHeight, s.roomHeight, s.pitchDeg) * 10) / 10;
    }),

  addCustomEntry: (e) =>
    get().commit((d) => {
      d.customCatalog = [...d.customCatalog.filter((x) => x.id !== e.id), e];
    }),
  deleteCustomEntry: (id) =>
    get().commit((d) => {
      d.customCatalog = d.customCatalog.filter((x) => x.id !== id);
    }),
}));

/**
 * Ändert einen Maßketten-Abschnitt [a, b] entlang einer Achse um delta.
 * - Ist [a, b] genau die Dicke einer Wand, wird diese Wand dicker/dünner.
 * - Alles ab b (Wandflächen, Raumkanten, Wände, Öffnungen, Einbauten, Möbel aller Varianten,
 *   Dachschrägen, Maßketten) wird um delta verschoben; Wände, die b überspannen, werden länger.
 * So bleiben Räume, Wände und Maßketten konsistent.
 */
export function stretchProject(d: Project, axis: 'x' | 'y', a: number, b: number, delta: number) {
  const at = b - 0.5;
  const mv = (p: Vec2) => {
    if (p[axis] > at) p[axis] += delta;
  };
  const apt = d.apartment;
  // Wanddicken-Abschnitt?
  const thick = apt.walls.filter((w) => Math.abs(w.a[axis] - w.b[axis]) < 0.01 && Math.abs(w.a[axis] - w.thickness / 2 - a) < 0.5 && Math.abs(w.a[axis] + w.thickness / 2 - b) < 0.5);
  for (const w of apt.walls) {
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
    const ux = (w.b.x - w.a.x) / L;
    const uy = (w.b.y - w.a.y) / L;
    const ops = apt.openings.filter((o) => o.wallId === w.id).map((o) => ({ o, c: { x: w.a.x + ux * o.offset, y: w.a.y + uy * o.offset } }));
    if (thick.includes(w)) {
      w.thickness = Math.round((w.thickness + delta) * 100) / 100;
      w.a[axis] += delta / 2;
      w.b[axis] += delta / 2;
      continue;
    }
    mv(w.a);
    mv(w.b);
    for (const { o, c } of ops) {
      mv(c);
      o.offset = Math.round(Math.hypot(c.x - w.a.x, c.y - w.a.y) * 100) / 100;
    }
  }
  for (const r of apt.rooms) r.polygon.forEach(mv);
  for (const s of apt.slopes) {
    mv(s.line.a);
    mv(s.line.b);
  }
  for (const f of apt.fixtures) {
    // Einbauten wandern mit, wenn sie an der verschobenen Kante anliegen (z. B. Heizkörper an der Wand)
    const ext = Math.abs(Math.cos((f.rotation * Math.PI) / 180)) > 0.5 === (axis === 'x') ? f.width / 2 : f.depth / 2;
    if (f[axis] + ext > at) f[axis] += delta;
  }
  for (const dl of apt.dimensionLines ?? []) {
    if (dl.axis === axis) dl.values = dl.values.map((v) => (v > at ? v + delta : v));
    else if (dl.pos > at) dl.pos += delta;
  }
  for (const l of d.layouts)
    for (const it of l.items) {
      const c = { x: it.x, y: it.y };
      mv(c);
      it.x = c.x;
      it.y = c.y;
    }
}

export const selectedItem = (s: State): FurnitureItem | undefined => {
  if (s.selection?.kind !== 'item') return undefined;
  const p = s.project;
  return p.layouts.find((l) => l.id === p.activeLayoutId)?.items.find((i) => i.id === s.selection!.id);
};

export const activeItems = (s: State): FurnitureItem[] => {
  const p = s.project;
  return (p.layouts.find((l) => l.id === p.activeLayoutId) ?? p.layouts[0]).items;
};
