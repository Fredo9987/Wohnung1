import { describe, expect, it, beforeEach } from 'vitest';
import { initialProject, useStore, stretchProject } from '../src/store/useStore';
import { CATALOG } from '../src/data/catalog';
import { parseProject } from '../src/model/factory';
import { exportSvg } from '../src/render/exportSvg';
import { validate } from '../src/checks/validate';

const s = () => useStore.getState();

beforeEach(() => {
  useStore.setState({ project: initialProject(), past: [], future: [], selection: null, viewport: { w: 800, h: 600 }, view: { scale: 0.5, x: 0, y: 0 } });
});

describe('Store', () => {
  it('fügt Möbel hinzu, dupliziert, löscht – mit Rückgängig/Wiederholen', () => {
    const n0 = s().activeLayout().items.length;
    const id = s().addItem(CATALOG[0], { x: 300, y: 300 });
    expect(s().activeLayout().items.length).toBe(n0 + 1);
    expect(s().activeLayout().items.find((i) => i.id === id)!.roomId).toBe('wohnen');
    s().duplicateItem(id);
    expect(s().activeLayout().items.length).toBe(n0 + 2);
    s().undo();
    expect(s().activeLayout().items.length).toBe(n0 + 1);
    s().redo();
    expect(s().activeLayout().items.length).toBe(n0 + 2);
    s().deleteItem(id);
    expect(s().activeLayout().items.find((i) => i.id === id)).toBeUndefined();
  });

  it('Drehung wird normalisiert', () => {
    const id = s().addItem(CATALOG[0], { x: 300, y: 300 });
    s().rotateItem(id, -90);
    expect(s().activeLayout().items.find((i) => i.id === id)!.rotation).toBe(270);
  });

  it('Varianten: duplizieren, umbenennen, leeren', () => {
    const active = s().project.activeLayoutId;
    const n = s().project.layouts.length;
    s().duplicateLayout(active);
    expect(s().project.layouts.length).toBe(n + 1);
    const copy = s().activeLayout();
    expect(copy.id).not.toBe(active);
    s().renameLayout(copy.id, 'Test');
    expect(s().activeLayout().name).toBe('Test');
    s().clearLayout(copy.id);
    expect(s().activeLayout().items.length).toBe(0);
    expect(s().project.layouts.find((l) => l.id === active)!.items.length).toBeGreaterThan(0);
  });

  it('Dachschräge: Neigung ↔ Ausdehnung bleiben konsistent', () => {
    s().setSlopeParam('s-west', 'pitchDeg', 30);
    const sl = s().project.apartment.slopes.find((x) => x.id === 's-west')!;
    expect(sl.extent).toBeCloseTo(150 / Math.tan((30 * Math.PI) / 180), 0);
    s().setSlopeParam('s-west', 'extent', 150);
    expect(s().project.apartment.slopes.find((x) => x.id === 's-west')!.pitchDeg).toBeCloseTo(45, 1);
  });

  it('Strecken einer Achse verschiebt Wände, Räume, Öffnungen und Möbel konsistent', () => {
    const p = structuredClone(s().project);
    const before = p.layouts[0].items.map((i) => ({ ...i }));
    stretchProject(p, 'x', 480, 20);
    const wohnen = p.apartment.rooms.find((r) => r.id === 'wohnen')!;
    expect(Math.max(...wohnen.polygon.map((q) => q.x))).toBeCloseTo(488);
    const kueche = p.apartment.rooms.find((r) => r.id === 'kueche')!;
    expect(Math.min(...kueche.polygon.map((q) => q.x))).toBeCloseTo(512);
    const ext = p.apartment.walls.find((w) => w.id === 'w-ext-nord')!;
    expect(ext.b.x).toBe(1220);
    const kf = p.apartment.openings.find((o) => o.id === 'o-kueche-fenster')!;
    expect(kf.offset).toBeCloseTo(673);
    const bed = p.layouts[0].items.find((i) => i.symbol === 'bed')!;
    expect(bed.x).toBe(before.find((b) => b.id === bed.id)!.x + 20);
    const r = validate(p.apartment, p.layouts[0].items, p.settings);
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('Projekt-JSON: Export und Import sind verlustfrei', () => {
    const json = JSON.parse(JSON.stringify(s().project));
    const p = parseProject(json);
    expect(p.layouts.length).toBe(s().project.layouts.length);
    expect(p.apartment.rooms.length).toBe(9);
    expect(() => parseProject({ schema: 'x' })).toThrow();
  });

  it('SVG-Export enthält alle Räume und Möbel', () => {
    const l = s().activeLayout();
    const { svg } = exportSvg(s().project.apartment, l.items, 'Test');
    expect(svg.startsWith('<svg')).toBe(true);
    for (const r of s().project.apartment.rooms) expect(svg).toContain(r.name.replace('/', '/'));
    expect((svg.match(/<title>/g) ?? []).length).toBe(l.items.length);
  });
});
