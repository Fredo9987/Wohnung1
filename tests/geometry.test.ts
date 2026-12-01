import { describe, expect, it } from 'vitest';
import { convexOverlapDepth, pointInPolygon, rectCorners, rotate, slopeExtentFromPitch, slopeHeightAt, slopePitchFromExtent, polygonArea } from '../src/geometry/geom';
import type { RoofSlope } from '../src/model/types';

describe('Geometrie', () => {
  it('dreht im Uhrzeigersinn (y nach unten)', () => {
    const p = rotate({ x: 1, y: 0 }, 90);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(1);
  });

  it('berechnet Ecken gedrehter Rechtecke', () => {
    const c = rectCorners({ x: 0, y: 0, width: 200, depth: 100, rotation: 90 });
    const xs = c.map((p) => Math.round(p.x));
    const ys = c.map((p) => Math.round(p.y));
    expect(Math.max(...xs) - Math.min(...xs)).toBe(100);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(200);
  });

  it('SAT: gedrehte Rechtecke, deren Hüllrechtecke sich schneiden, die sich aber nicht berühren', () => {
    const a = rectCorners({ x: 0, y: 0, width: 100, depth: 20, rotation: 45 });
    const b = rectCorners({ x: 55, y: -55, width: 100, depth: 20, rotation: 45 });
    // achsparallele Hüllen überlappen
    const ax = a.map((p) => p.x), bx = b.map((p) => p.x);
    expect(Math.max(...ax) > Math.min(...bx)).toBe(true);
    expect(convexOverlapDepth(a, b)).toBeLessThanOrEqual(0);
  });

  it('SAT: erkennt echte Überschneidung gedrehter Rechtecke', () => {
    const a = rectCorners({ x: 0, y: 0, width: 100, depth: 50, rotation: 30 });
    const b = rectCorners({ x: 40, y: 10, width: 100, depth: 50, rotation: -20 });
    expect(convexOverlapDepth(a, b)).toBeGreaterThan(1);
  });

  it('Berührung ist keine Überschneidung', () => {
    const a = rectCorners({ x: 0, y: 0, width: 100, depth: 50, rotation: 0 });
    const b = rectCorners({ x: 100, y: 0, width: 100, depth: 50, rotation: 0 });
    expect(convexOverlapDepth(a, b)).toBeLessThanOrEqual(0.001);
  });

  it('Punkt in Polygon (L-Form)', () => {
    const L = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 40 }, { x: 40, y: 40 }, { x: 40, y: 100 }, { x: 0, y: 100 }];
    expect(pointInPolygon({ x: 20, y: 80 }, L)).toBe(true);
    expect(pointInPolygon({ x: 80, y: 80 }, L)).toBe(false);
    expect(polygonArea(L)).toBeCloseTo(100 * 40 + 40 * 60);
  });

  it('Dachschräge: Höhe linear zwischen Kniestock und Raumhöhe', () => {
    const s: RoofSlope = { id: 's', name: '', roomIds: [], line: { a: { x: 0, y: 0 }, b: { x: 0, y: 500 } }, inwardSide: -1, kneeHeight: 100, pitchDeg: 45, roomHeight: 250, extent: 150, source: 'estimated' };
    expect(slopeHeightAt(s, { x: 0, y: 100 })).toBeCloseTo(100);
    expect(slopeHeightAt(s, { x: 50, y: 100 })).toBeCloseTo(150);
    expect(slopeHeightAt(s, { x: 200, y: 100 })).toBe(Infinity);
    expect(slopeExtentFromPitch(100, 250, 45)).toBeCloseTo(150);
    expect(slopePitchFromExtent(100, 250, 150)).toBeCloseTo(45);
  });
});
