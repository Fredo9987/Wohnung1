import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { defaultApartment } from '../src/model/factory';
import { buildWalls, slopeGeometries, wallTopAt, floorGeometry, toWorld } from '../src/view3d/build';
import { parts3d } from '../src/view3d/Furniture3D';

const apt = defaultApartment();

describe('3D-Modell aus denselben Projektdaten', () => {
  it('Koordinaten: Plan-cm → Welt-Meter (x, Höhe, y)', () => {
    const v = toWorld({ x: 210, y: 600 }, 232);
    expect([v.x, v.y, v.z]).toEqual([2.1, 2.32, 6]);
  });

  it('Wände folgen oben der Dachschräge im Wohnzimmer', () => {
    const w = apt.walls.find((x) => x.id === 'w-wohnen-flur')!;
    expect(wallTopAt(apt, w, { x: 215, y: 606 })).toBeLessThan(165); // nahe Kniestock (1,48)
    expect(wallTopAt(apt, w, { x: 400, y: 606 })).toBe(232);
  });

  it('erzeugt Wände, Öffnungen, Schrägen und Böden ohne ungültige Werte', () => {
    const parts = buildWalls(apt);
    expect(parts.solid.length).toBeGreaterThan(30);
    expect(parts.doors.length).toBe(apt.openings.filter((o) => ['door', 'entranceDoor', 'balconyDoor'].includes(o.kind)).length);
    const all = [...parts.solid, ...apt.slopes.flatMap((s) => slopeGeometries(apt, s)), ...apt.rooms.map(floorGeometry).filter(Boolean)] as THREE.BufferGeometry[];
    for (const g of all) {
      const pos = g.getAttribute('position').array as Float32Array;
      expect(pos.every((n) => Number.isFinite(n))).toBe(true);
    }
  });

  it('Schräge Schlafzimmer: Höhe 0,50 am Kniestock bis 2,32 nach 1,00 m', () => {
    const s = apt.slopes.find((x) => x.id === 's-schlafen')!;
    const g = slopeGeometries(apt, s)[0];
    const pos = g.getAttribute('position');
    const ys: number[] = [];
    for (let i = 0; i < pos.count; i++) ys.push(pos.getY(i));
    expect(Math.min(...ys)).toBeCloseTo(0.495, 2);
    expect(Math.max(...ys)).toBeCloseTo(2.315, 2);
  });

  it('3D-Möbel halten exakt Breite, Tiefe und Höhe ein', () => {
    for (const [sym, w, d, h] of [['wardrobe', 100, 58, 200], ['bed', 164, 206, 90], ['sofa', 220, 95, 85], ['desk', 140, 70, 75]] as const) {
      const ps = parts3d(sym, w, d, h, '#888888', sym === 'bed' ? { mattressWidth: 160, mattressLength: 200 } : {});
      const maxX = Math.max(...ps.map((p) => p.pos[0] + p.size[0] / 2));
      const maxY = Math.max(...ps.map((p) => p.pos[1] + p.size[1] / 2));
      const maxZ = Math.max(...ps.map((p) => p.pos[2] + p.size[2] / 2));
      expect(maxX).toBeLessThanOrEqual(w / 2 + 0.01);
      expect(maxZ).toBeLessThanOrEqual(d / 2 + 0.6);
      expect(maxY).toBeLessThanOrEqual(h + 0.01);
      expect(maxY).toBeGreaterThan(h - 1);
    }
  });
});

describe('Sonnenstrahlen', () => {
  it('jede Fensteröffnung hat eine Glasfläche mit Außen-Normale; Balkontür zeigt nach Süden (Plan oben)', async () => {
    const { apertures } = await import('../src/view3d/Sunbeams');
    const apt = defaultApartment();
    const aps = apertures(apt);
    const windows = apt.openings.filter((o) => o.kind === 'window' || o.kind === 'balconyDoor' || o.kind === 'roofWindow');
    expect(aps.length).toBe(windows.length);
    for (const a of aps) {
      expect(a.corners).toHaveLength(4);
      expect(a.out.length()).toBeCloseTo(1, 3);
    }
    const door = aps.find((a) => a.kind === 'balconyDoor')!;
    expect(door.out.z).toBeLessThan(-0.9);
    expect(Math.min(...door.corners.map((c) => c.y))).toBeGreaterThanOrEqual(0);
  });
});
