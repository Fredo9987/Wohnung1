import { describe, expect, it } from 'vitest';
import { defaultApartment } from '../src/model/factory';
import { convexOverlapDepth, polygonArea, wallLength, wallPolygon } from '../src/geometry/geom';
import type { Vec2, Wall } from '../src/model/types';

const apt = defaultApartment();

/** Liegt die Kante a-b auf einer Kante eines Wandrechtecks (Seiten- oder Stirnfläche)? */
function onWallFace(a: Vec2, b: Vec2, walls: Wall[]) {
  return walls.some((w) =>
    wallPolygon(w, true).some((p, i, poly) => {
      const q = poly[(i + 1) % poly.length];
      const dx = q.x - p.x, dy = q.y - p.y;
      const L = Math.hypot(dx, dy);
      if (L < 0.01) return false;
      const dist = (r: Vec2) => Math.abs(((r.x - p.x) * dy - (r.y - p.y) * dx) / L);
      const t = (r: Vec2) => ((r.x - p.x) * dx + (r.y - p.y) * dy) / L;
      return dist(a) < 0.02 && dist(b) < 0.02 && Math.min(t(a), t(b)) >= -0.02 && Math.max(t(a), t(b)) <= L + 0.02;
    }),
  );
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
      // Wandrechteck reicht an den Enden um die halbe Wanddicke über die Achse hinaus
      expect(o.offset - o.width / 2).toBeGreaterThanOrEqual(-w.thickness / 2 - 0.01);
      expect(o.offset + o.width / 2).toBeLessThanOrEqual(wallLength(w) + w.thickness / 2 + 0.01);
    }
  });

  it('Maßketten des Originalplans sind in sich konsistent', () => {
    const dl = Object.fromEntries((apt.dimensionLines ?? []).map((d) => [d.id, d.values]));
    const seg = (v: number[]) => v.slice(1).map((x, i) => Math.round((x - v[i]) * 100) / 100);
    expect(seg(dl['d-oben'])).toEqual([30, 370, 24]);
    expect(seg(dl['d-rechts'])).toEqual([100, 100, 24, 376, 800]);
    expect(seg(dl['d-unten'])).toEqual([130, 10, 520, 10, 130]);
    expect(dl['d-unten'].at(-1)! - dl['d-unten'][0]).toBe(800);
    // Originalplan oben: 3,61 + 0,30 + 3,70 + 0,24 = 7,85
    expect(361 + 30 + 370 + 24).toBe(785);
  });

  it('Geometrie stimmt mit den beschrifteten Originalmaßen überein', () => {
    const bb = (id: string) => {
      const p = apt.rooms.find((r) => r.id === id)!.polygon;
      const xs = p.map((q) => q.x), ys = p.map((q) => q.y);
      return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    };
    expect(bb('wohnen')).toEqual({ w: 370, h: 376 });
    expect(bb('balkon')).toEqual({ w: 300, h: 200 });
    const wl = apt.walls.find((w) => w.id === 'w-wohnen-li')!;
    const wr = apt.walls.find((w) => w.id === 'w-wohnen-re')!;
    expect(wl.thickness).toBe(30);
    expect(wr.thickness).toBe(24);
    // Kniestockwände bei 1,30–1,40 und 6,60–6,70 (Hauptteil 8,00)
    expect(apt.walls.find((w) => w.id === 'w-kniestock-schlafen')!.a.x).toBeCloseTo(135);
    expect(apt.walls.find((w) => w.id === 'w-kniestock-buero')!.a.x).toBeCloseTo(665);
  });

  it('abgeleitete Raummaße entsprechen der Pixelmessung', () => {
    const area = (id: string) => Math.round(polygonArea(apt.rooms.find((r) => r.id === id)!.polygon) / 100) / 100;
    expect(area('wohnen')).toBeCloseTo(13.91, 2);
    expect(area('schlafen')).toBeCloseTo(2.96 * 2.2 + 2.56 * 1.35, 2); // Versprung laut Originalplan
    expect(area('buero')).toBeCloseTo(3.2 * 1.78 + 2.5 * 1.92, 2);
    expect(area('kueche')).toBeCloseTo(4.92, 1);
  });

  it('Wohnfläche ist plausibel', () => {
    const total = apt.rooms.filter((r) => r.furnishable && r.type !== 'balcony').reduce((a, r) => a + polygonArea(r.polygon), 0) / 10000;
    expect(total).toBeGreaterThan(44);
    expect(total).toBeLessThan(60);
  });

  it('jedes Element ist als geschätzt/Grundriss/gemessen gekennzeichnet', () => {
    for (const el of [...apt.walls, ...apt.openings, ...apt.rooms, ...apt.slopes, ...apt.fixtures]) expect(['estimated', 'plan', 'measured']).toContain(el.source);
  });

  it('Dachschrägen: Ausdehnung passt zu Neigung, Kniestock und Raumhöhe', () => {
    for (const s of apt.slopes) expect((s.roomHeight - s.kneeHeight) / Math.tan((s.pitchDeg * Math.PI) / 180)).toBeCloseTo(s.extent, 0);
  });
});
