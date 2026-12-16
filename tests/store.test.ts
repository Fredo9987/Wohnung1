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
    const id = s().addItem(CATALOG[0], { x: 400, y: 420 });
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
    const id = s().addItem(CATALOG[0], { x: 400, y: 420 });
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
    s().setSlopeParam('s-wohnen', 'pitchDeg', 45);
    const sl = s().project.apartment.slopes.find((x) => x.id === 's-wohnen')!;
    expect(sl.extent).toBeCloseTo(84, 0); // (2,32 − 1,48) / tan 45°
    s().setSlopeParam('s-wohnen', 'extent', 59);
    expect(s().project.apartment.slopes.find((x) => x.id === 's-wohnen')!.pitchDeg).toBeCloseTo(54.9, 0);
  });

  it('Maßkette ändern: Wohnzimmerbreite 3,70 → 3,80 verschiebt Wand, Raum, Fenster und Möbel konsistent', () => {
    const p = structuredClone(s().project);
    const before = p.layouts[0].items.map((i) => ({ ...i }));
    stretchProject(p, 'x', 210, 580, 10);
    const wohnen = p.apartment.rooms.find((r) => r.id === 'wohnen')!;
    const xs = wohnen.polygon.map((q) => q.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(380);
    expect(p.apartment.walls.find((w) => w.id === 'w-wohnen-re')!.a.x).toBeCloseTo(602);
    expect(p.apartment.dimensionLines!.find((d) => d.id === 'd-oben')!.values).toEqual([180, 210, 590, 614]);
    const table = p.layouts[0].items.find((i) => i.catalogId === 'coffee-lift')!;
    expect(table.x).toBe(before.find((b) => b.id === table.id)!.x); // links der Kante: bleibt
    const wc = p.apartment.fixtures.find((f) => f.id === 'f-wc')!;
    expect(wc.x).toBeCloseTo(715); // rechts der Kante: wandert mit
    expect(p.apartment.fixtures.find((f) => f.id === 'f-heizkoerper')!.x).toBeCloseTo(575.5); // Heizkörper wandert mit der Wand (+10)
    const fenster = p.apartment.openings.find((o) => o.id === 'o-wohnen-fenster')!;
    expect(fenster.offset).toBeCloseTo(207.25);
    const r = validate(p.apartment, p.layouts[0].items, p.settings);
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('Maßkette ändern: Wandstärke 0,30 → 0,36 macht die Wand dicker', () => {
    const p = structuredClone(s().project);
    stretchProject(p, 'x', 180, 210, 6);
    const w = p.apartment.walls.find((x) => x.id === 'w-wohnen-li')!;
    expect(w.thickness).toBe(36);
    expect(w.a.x).toBeCloseTo(198);
    const wohnen = p.apartment.rooms.find((r) => r.id === 'wohnen')!;
    expect(Math.min(...wohnen.polygon.map((q) => q.x))).toBe(216);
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
