import type { Apartment, Room, Vec2, Wall } from '../model/types';
import { bbox, distPointSegment, pointInPolygon, polygonArea, polygonCentroid, slopeBand, slopeDistanceForHeight, wallPolygon } from '../geometry/geom';
import { ceilingAt } from '../checks/validate';

export interface RoomMetrics {
  room: Room;
  area: number; // m²
  livingArea: number; // m² nach WoFlV (Schrägen anteilig)
  label: Vec2;
  width: number;
  depth: number;
  lowArea: number; // m² mit Höhe < 2 m
}

/** Raumkennzahlen inkl. Wohnfläche nach Wohnflächenverordnung (≥2 m: 100 %, 1–2 m: 50 %, <1 m: 0 %). */
export function roomMetrics(apt: Apartment): RoomMetrics[] {
  return apt.rooms.map((room) => {
    const area = polygonArea(room.polygon) / 10000;
    const bb = bbox(room.polygon);
    let living = 0;
    let low = 0;
    const step = 5;
    for (let x = bb.minX + step / 2; x < bb.maxX; x += step)
      for (let y = bb.minY + step / 2; y < bb.maxY; y += step) {
        const p = { x, y };
        if (!pointInPolygon(p, room.polygon, 0)) continue;
        const h = ceilingAt(apt, p, room);
        const cell = (step * step) / 10000;
        if (h >= 200) living += cell;
        else if (h >= 100) {
          living += cell / 2;
          low += cell;
        } else low += cell;
      }
    return { room, area, livingArea: room.type === 'balcony' ? area / 4 : living, label: labelPoint(room.polygon), width: bb.width, depth: bb.height, lowArea: low };
  });
}

/** Gut sichtbarer Beschriftungspunkt (Punkt mit größtem Randabstand, Rasternäherung). */
export function labelPoint(poly: Vec2[]): Vec2 {
  const c = polygonCentroid(poly);
  const bb = bbox(poly);
  const score = (p: Vec2) => {
    let d = Infinity;
    for (let i = 0; i < poly.length; i++) d = Math.min(d, distPointSegment(p, poly[i], poly[(i + 1) % poly.length]));
    return d;
  };
  let best = c;
  let bestS = pointInPolygon(c, poly, 0) ? score(c) : -1;
  const n = 14;
  for (let i = 1; i < n; i++)
    for (let j = 1; j < n; j++) {
      const p = { x: bb.minX + (bb.width * i) / n, y: bb.minY + (bb.height * j) / n };
      if (!pointInPolygon(p, poly, 0)) continue;
      const s = score(p) - 0.15 * Math.hypot(p.x - c.x, p.y - c.y);
      if (s > bestS) {
        bestS = s;
        best = p;
      }
    }
  return best;
}

export interface DimSegment {
  a: number;
  b: number;
  editable: boolean;
}

/** Zeichenbereich inkl. Maßketten. */
export function drawingBounds(apt: Apartment) {
  const bb = planBounds(apt);
  let { minX, minY, maxX, maxY } = bb;
  for (const c of dimensionChains(apt)) {
    if (c.axis === 'x') {
      minY = Math.min(minY, c.pos - 30);
      maxY = Math.max(maxY, c.pos + 30);
    } else {
      minX = Math.min(minX, c.pos - 30);
      maxX = Math.max(maxX, c.pos + 30);
    }
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export interface DimChain {
  axis: 'x' | 'y';
  /** Lage der Maßlinie (y bei axis=x, x bei axis=y). */
  pos: number;
  segments: DimSegment[];
  level: number;
  id?: string;
}

const isVertical = (w: Wall) => Math.abs(w.a.x - w.b.x) < 0.5;
const isHorizontal = (w: Wall) => Math.abs(w.a.y - w.b.y) < 0.5;

/** Achsen tragender und nichttragender Wände (für Maßketten und Strecken). */
export function wallAxes(apt: Apartment) {
  const walls = apt.walls.filter((w) => w.kind !== 'railing');
  const xs = [...new Set(walls.filter(isVertical).map((w) => Math.round(w.a.x * 100) / 100))].sort((a, b) => a - b);
  const ys = [...new Set(walls.filter(isHorizontal).map((w) => Math.round(w.a.y * 100) / 100))].sort((a, b) => a - b);
  return { xs, ys };
}

export function outerBounds(apt: Apartment) {
  const pts = apt.walls.filter((w) => w.kind !== 'railing').flatMap((w) => wallPolygon(w, true));
  return bbox(pts.length ? pts : apt.rooms.flatMap((r) => r.polygon));
}

export function planBounds(apt: Apartment) {
  const pts = [...apt.walls.flatMap((w) => wallPolygon(w, true)), ...apt.rooms.flatMap((r) => r.polygon)];
  return bbox(pts);
}

/** Maßketten: Achsmaße (bearbeitbar) oben/links, Gesamtaußenmaß unten/rechts. */
export function dimensionChains(apt: Apartment): DimChain[] {
  if (apt.dimensionLines?.length) {
    const bb = planBounds(apt);
    return apt.dimensionLines.map((d) => ({
      axis: d.axis,
      pos: d.pos,
      id: d.id,
      segments: d.values.slice(0, -1).map((v, i) => ({ a: v, b: d.values[i + 1], editable: true })),
      level: d.pos > (d.axis === 'x' ? (bb.minY + bb.maxY) / 2 : (bb.minX + bb.maxX) / 2) ? 2 : 1,
    }));
  }
  const ob = outerBounds(apt);
  const all = planBounds(apt);
  const { xs, ys } = wallAxes(apt);
  const chains: DimChain[] = [];
  const top = Math.min(ob.minY, all.minY);
  const left = Math.min(ob.minX, all.minX);
  const bottom = Math.max(ob.maxY, all.maxY);
  const right = Math.max(ob.maxX, all.maxX);
  const seg = (vals: number[], editable: boolean): DimSegment[] => vals.slice(0, -1).map((v, i) => ({ a: v, b: vals[i + 1], editable }));
  if (xs.length > 1) chains.push({ axis: 'x', pos: top - 45, segments: seg(xs, true), level: 1 });
  chains.push({ axis: 'x', pos: bottom + 45, segments: [{ a: ob.minX, b: ob.maxX, editable: false }], level: 2 });
  if (ys.length > 1) chains.push({ axis: 'y', pos: left - 45, segments: seg(ys, true), level: 1 });
  chains.push({ axis: 'y', pos: right + 45, segments: [{ a: ob.minY, b: ob.maxY, editable: false }], level: 2 });
  return chains;
}

/** Bänder einer Dachschräge nach Deckenhöhe: <1,5 m, 1,5–2 m, 2 m–Raumhöhe. */
export function slopeBands(s: Apartment['slopes'][number]) {
  const d150 = slopeDistanceForHeight(s, 150);
  const d200 = slopeDistanceForHeight(s, 200);
  return [
    { from: 0, to: d150, level: 0 as const },
    { from: d150, to: d200, level: 1 as const },
    { from: d200, to: s.extent, level: 2 as const },
  ]
    .filter((b) => b.to - b.from > 0.5)
    .map((b) => ({ ...b, poly: slopeBand(s, b.from, b.to) }));
}

/** Höhenlinien (Isohypsen) der Schräge für Beschriftung. */
export function slopeContours(s: Apartment['slopes'][number]) {
  const out: { h: number; d: number; poly: Vec2[] }[] = [];
  for (const h of [100, 150, 180, 200]) {
    if (h <= s.kneeHeight || h >= s.roomHeight) continue;
    const d = slopeDistanceForHeight(s, h);
    out.push({ h, d, poly: slopeBand(s, d, d) });
  }
  return out;
}
