import type { Fixture, FurnitureItem, Vec2 } from '../model/types';
import { rectCorners, toWorld, v } from '../geometry/geom';

type Placed = Pick<FurnitureItem, 'x' | 'y' | 'width' | 'depth' | 'rotation' | 'symbol' | 'params'> | Fixture;

const ROUND = new Set(['roundTable', 'roundRug', 'plant', 'floorLamp', 'catBed']);

/**
 * Grundfläche eines Möbels als Liste konvexer Polygone (Weltkoordinaten).
 * Runde Möbel = 16-Eck, Ecksofa = zwei Rechtecke, sonst gedrehtes Rechteck.
 */
export function footprintParts(it: Placed): Vec2[][] {
  const r = { x: it.x, y: it.y, width: it.width, depth: it.depth, rotation: it.rotation };
  if (ROUND.has(it.symbol) && Math.abs(it.width - it.depth) < 1) {
    const rad = it.width / 2;
    const pts: Vec2[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pts.push(toWorld(v(Math.cos(a) * rad, Math.sin(a) * rad), r));
    }
    return [pts];
  }
  if (it.symbol === 'cornerSofa') {
    const params = ('params' in it ? it.params : undefined) ?? {};
    const seat = Math.min(Number(params.seatDepth ?? 95), it.depth);
    const right = (params.chaise ?? 'right') === 'right';
    const w = it.width;
    const d = it.depth;
    const chaiseW = Math.min(w * 0.42, 100);
    const top = [v(-w / 2, -d / 2), v(w / 2, -d / 2), v(w / 2, -d / 2 + seat), v(-w / 2, -d / 2 + seat)];
    const cx0 = right ? w / 2 - chaiseW : -w / 2;
    const leg = [v(cx0, -d / 2 + seat), v(cx0 + chaiseW, -d / 2 + seat), v(cx0 + chaiseW, d / 2), v(cx0, d / 2)];
    const parts = [top.map((p) => toWorld(p, r))];
    if (d - seat > 0.5) parts.push(leg.map((p) => toWorld(p, r)));
    return parts;
  }
  return [rectCorners(r)];
}

/** Alle Eckpunkte der Grundfläche. */
export function footprintPoints(it: Placed): Vec2[] {
  return footprintParts(it).flat();
}
