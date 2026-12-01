import { describe, expect, it } from 'vitest';
import { defaultApartment } from '../src/model/factory';
import { convexOverlapDepth, polygonArea, wallLength } from '../src/geometry/geom';
import { dimensionChains, outerBounds } from '../src/render/planData';
import type { Vec2, Wall } from '../src/model/types';

const apt = defaultApartment();

/** Liegt die Kante a-b auf einer Wandfläche (Achse ± Dicke/2)? */
function onWallFace(a: Vec2, b: Vec2, walls: Wall[]) {
  return walls.some((w) => {
    const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y;
    const L = Math.hypot(dx, dy);
    const ux = dx / L, uy = dy / L;
    const nx = -uy, ny = ux;
    const off = (p: Vec2) => (p.x - w.a.x) * nx + (p.y - w.a.y) * ny;
    const t = (p: Vec2) => (p.x - w.a.x) * ux + (p.y - w.a.y) * uy;
    const oa = off(a), ob = off(b);
    if (Math.abs(oa - ob) > 0.01) return false;
    if (Math.abs(Math.abs(oa) - w.thickness / 2) > 0.01) return false;
    const t0 = Math.min(t(a), t(b)), t1 = Math.max(t(a), t(b));
    return t0 >= -w.thickness / 2 - 0.01 && t1 <= L + w.thickness / 2 + 0.01;
  });
}

describe('Wohnungsgeometrie (apartment.json)', () => {
  it('enthält alle geforderten Räume', () => {
    const types = apt.rooms.map((r) => r.type);
    for (const t of ['living', 'bedroom', 'office', 'kitchen', 'bath', 'wc', 'hall', 'balcony', 'stairwell']) expect(types).toContain(t);
  });

  it('Räume überschneiden sich nicht', () => {
    for (let i = 0; i < apt.rooms.length; i++)
      for (let j = i + 1; j < apt.rooms.length; j++) {
        const a = apt.rooms[i].polygon, b = apt.rooms[j].polygon;
        if (a.length === 4 && b.length === 4) expect(convexOverlapDepth(a, b)).toBeLessThanOrEqual(0.01);
      }
  });

  it('jede Raumkante liegt auf einer Wandfläche (Maßketten konsistent)', () => {
    const missing: string[] = [];
    for (const r of apt.rooms)
      r.polygon.forEach((p, i) => {
        const q = r.polygon[(i + 1) % r.polygon.length];
        if (!onWallFace(p, q, apt.walls)) missing.push(`${r.name}: (${p.x}|${p.y})–(${q.x}|${q.y})`);
      });
    expect(missing).toEqual([]);
  });

  it('Öffnungen liegen innerhalb ihrer Wand', () => {
    for (const o of apt.openings) {
      const w = apt.walls.find((x) => x.id === o.wallId)!;
      expect(w, o.id).toBeTruthy();
      expect(o.offset - o.width / 2).toBeGreaterThanOrEqual(-0.01);
      expect(o.offset + o.width / 2).toBeLessThanOrEqual(wallLength(w) + 0.01);
    }
  });

  it('Achs-Maßketten summieren sich zum Achsabstand der Außenwände', () => {
    const ob = outerBounds(apt);
    for (const c of dimensionChains(apt)) {
      const sum = c.segments.reduce((a, s) => a + (s.b - s.a), 0);
      if (c.level === 1) expect(sum).toBeCloseTo(c.axis === 'x' ? 1200 : 1000, 5);
      else expect(sum).toBeCloseTo(c.axis === 'x' ? ob.width : ob.height, 5);
    }
  });

  it('Wohnfläche ist plausibel', () => {
    const total = apt.rooms.filter((r) => r.furnishable && r.type !== 'balcony').reduce((a, r) => a + polygonArea(r.polygon), 0) / 10000;
    expect(total).toBeGreaterThan(60);
    expect(total).toBeLessThan(120);
  });

  it('jedes Element ist als geschätzt/Grundriss/gemessen gekennzeichnet', () => {
    for (const el of [...apt.walls, ...apt.openings, ...apt.rooms, ...apt.slopes, ...apt.fixtures]) expect(['estimated', 'plan', 'measured']).toContain(el.source);
  });

  it('Dachschrägen: Ausdehnung passt zu Neigung, Kniestock und Raumhöhe', () => {
    for (const s of apt.slopes) expect((s.roomHeight - s.kneeHeight) / Math.tan((s.pitchDeg * Math.PI) / 180)).toBeCloseTo(s.extent, 0);
  });
});
