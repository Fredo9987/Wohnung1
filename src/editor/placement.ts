import type { Apartment, CatalogEntry, FurnitureItem, Vec2 } from '../model/types';
import { convexOverlapDepth, pointInPolygon, wallSegmentPolygon, wallSolidIntervals } from '../geometry/geom';
import { footprintParts } from '../checks/footprint';
import { ceilingAt, isFloorCovering, roomAt, samplePolygon } from '../checks/validate';

/** Passt ein Möbel (Katalogeintrag) an Position p ohne Überschneidung, Wand, Schräge oder außerhalb? */
export function fitsAt(apt: Apartment, items: FurnitureItem[], e: CatalogEntry, p: Vec2, rotation = 0): boolean {
  const probe = { x: p.x, y: p.y, width: e.width, depth: e.depth, rotation, symbol: e.symbol, params: e.params };
  const parts = footprintParts(probe);
  const room = roomAt(apt.rooms, p);
  if (!room || !room.furnishable) return false;
  for (const part of parts) for (const q of samplePolygon(part, 15)) if (!pointInPolygon(q, room.polygon, 0.5)) return false;
  const floor = e.symbol === 'rug' || e.symbol === 'roundRug';
  if (!floor) {
    const others = [...items.filter((i) => !isFloorCovering(i)), ...apt.fixtures.filter((f) => f.solid)];
    for (const o of others) for (const a of footprintParts(o as FurnitureItem)) for (const b of parts) if (convexOverlapDepth(a, b) > 0.5) return false;
    const top = (e.z ?? 0) + e.height;
    for (const part of parts) for (const q of part) if (ceilingAt(apt, q, room) < top) return false;
  }
  for (const w of apt.walls) for (const [a, b] of wallSolidIntervals(w, apt.openings, true)) for (const part of parts) if (convexOverlapDepth(part, wallSegmentPolygon(w, a, b)) > 0.5) return false;
  return true;
}

/** Freien Platz nahe einem Punkt suchen (Spirale, 15-cm-Schritte, bis 4 m). */
export function findFreeSpot(apt: Apartment, items: FurnitureItem[], e: CatalogEntry, near: Vec2): Vec2 | null {
  if (fitsAt(apt, items, e, near)) return near;
  for (let r = 15; r <= 400; r += 15) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / 15));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const p = { x: Math.round(near.x + Math.cos(a) * r), y: Math.round(near.y + Math.sin(a) * r) };
      if (fitsAt(apt, items, e, p)) return p;
    }
  }
  return null;
}
