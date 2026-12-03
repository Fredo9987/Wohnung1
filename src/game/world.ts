import type { Apartment, Fixture, FurnitureItem, Vec2 } from '../model/types';
import { pointInPolygon, wallSegmentPolygon, wallSolidIntervals } from '../geometry/geom';
import { ceilingAt, isFloorCovering } from '../checks/validate';
import { footprintParts } from '../checks/footprint';

/** Grundriss wird für das Spiel in der Fläche verdoppelt (Höhen bleiben gleich) – mehr Platz zum Ausweichen. */
export const SCALE = 2;
/** Kantenlänge einer Gitterzelle in cm (Spielwelt). */
export const CELL = 15;
/** Radius von Spieler/Zombie in cm. */
export const AGENT_R = 26;

const sc = (p: Vec2, k: number): Vec2 => ({ x: p.x * k, y: p.y * k });

export function scaleApartment(apt: Apartment, k = SCALE): Apartment {
  return {
    ...apt,
    walls: apt.walls.map((w) => ({ ...w, a: sc(w.a, k), b: sc(w.b, k), thickness: w.thickness * k })),
    openings: apt.openings.map((o) => ({ ...o, offset: o.offset * k, width: o.width * k })),
    rooms: apt.rooms.map((r) => ({ ...r, polygon: r.polygon.map((p) => sc(p, k)) })),
    slopes: apt.slopes.map((s) => ({ ...s, line: { a: sc(s.line.a, k), b: sc(s.line.b, k) }, extent: s.extent * k })),
    fixtures: apt.fixtures.map((f) => ({ ...f, x: f.x * k, y: f.y * k })),
    dimensionLines: [],
  };
}

export const scaleItems = <T extends FurnitureItem | Fixture>(items: T[], k = SCALE): T[] => items.map((i) => ({ ...i, x: i.x * k, y: i.y * k }));

const walkThroughDoor = (kind: string) => kind === 'door' || kind === 'entranceDoor' || kind === 'balconyDoor' || kind === 'passage';

export interface Grid {
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** 1 = Wand (blockiert auch Schüsse) */
  wall: Uint8Array;
  /** 1 = für Figuren (Mittelpunkt) begehbar */
  free: Uint8Array;
  /** Deckenhöhe je Zelle (cm) */
  ceil: Float32Array;
}

export const cellOf = (g: Grid, x: number, y: number) => {
  const cx = Math.floor((x - g.x0) / CELL);
  const cy = Math.floor((y - g.y0) / CELL);
  if (cx < 0 || cy < 0 || cx >= g.w || cy >= g.h) return -1;
  return cy * g.w + cx;
};
export const cellCenter = (g: Grid, i: number): Vec2 => ({ x: g.x0 + ((i % g.w) + 0.5) * CELL, y: g.y0 + (Math.floor(i / g.w) + 0.5) * CELL });
export const isFree = (g: Grid, x: number, y: number) => {
  const i = cellOf(g, x, y);
  return i >= 0 && g.free[i] === 1;
};
export const isWall = (g: Grid, x: number, y: number) => {
  const i = cellOf(g, x, y);
  return i < 0 || g.wall[i] === 1;
};

function rasterize(g: Grid, poly: Vec2[], out: Uint8Array) {
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const c0 = Math.max(0, Math.floor((Math.min(...xs) - g.x0) / CELL));
  const c1 = Math.min(g.w - 1, Math.floor((Math.max(...xs) - g.x0) / CELL));
  const r0 = Math.max(0, Math.floor((Math.min(...ys) - g.y0) / CELL));
  const r1 = Math.min(g.h - 1, Math.floor((Math.max(...ys) - g.y0) / CELL));
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const p = { x: g.x0 + (c + 0.5) * CELL, y: g.y0 + (r + 0.5) * CELL };
      if (pointInPolygon(p, poly, 0)) out[r * g.w + c] = 1;
    }
}

/** Kollisionsgitter: Wände (Fenster zu, Türen offen), Möbel, zu niedrige Decke unter Schrägen. */
export function buildGrid(apt: Apartment, items: (FurnitureItem | Fixture)[]): Grid {
  const pts = [...apt.rooms.flatMap((r) => r.polygon), ...apt.walls.flatMap((w) => [w.a, w.b])];
  const pad = 60;
  const x0 = Math.min(...pts.map((p) => p.x)) - pad;
  const y0 = Math.min(...pts.map((p) => p.y)) - pad;
  const w = Math.ceil((Math.max(...pts.map((p) => p.x)) + pad - x0) / CELL);
  const h = Math.ceil((Math.max(...pts.map((p) => p.y)) + pad - y0) / CELL);
  const g: Grid = { x0, y0, w, h, wall: new Uint8Array(w * h), free: new Uint8Array(w * h), ceil: new Float32Array(w * h) };
  const doors = apt.openings.filter((o) => walkThroughDoor(o.kind));
  for (const wl of apt.walls) for (const [t0, t1] of wallSolidIntervals(wl, doors.filter((o) => o.wallId === wl.id), true)) rasterize(g, wallSegmentPolygon(wl, t0, t1), g.wall);
  const blocked = g.wall.slice();
  for (const it of items) {
    if (it.symbol === 'stairs' || it.symbol === 'rug' || it.symbol === 'roundRug' || ('heightSource' in it && isFloorCovering(it))) continue;
    if (it.z > 150) continue; // hängt hoch an der Wand
    for (const part of footprintParts(it as FurnitureItem)) rasterize(g, part, blocked);
  }
  // innerhalb der Wohnung (Räume oder Türdurchgänge)? Außen = blockiert
  const inside = new Uint8Array(w * h);
  for (const r of apt.rooms) rasterize(g, r.polygon, inside);
  for (const o of doors) {
    const wl = apt.walls.find((x) => x.id === o.wallId);
    if (wl) rasterize(g, wallSegmentPolygon(wl, o.offset - o.width / 2, o.offset + o.width / 2), inside);
  }
  for (let i = 0; i < w * h; i++) {
    const p = cellCenter(g, i);
    g.ceil[i] = inside[i] ? ceilingAt(apt, p) : 0;
    if (!inside[i] || g.ceil[i] < 165) blocked[i] = 1;
  }
  // Hindernisse um den Figurradius aufblasen → Mittelpunkt darf nur in freie Zellen
  const rad = Math.ceil(AGENT_R / CELL);
  const offs: number[][] = [];
  for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (dx * dx + dy * dy <= rad * rad + 1) offs.push([dx, dy]);
  for (let cy = 0; cy < h; cy++)
    for (let cx = 0; cx < w; cx++) {
      let ok = 1;
      for (const [dx, dy] of offs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || blocked[ny * w + nx]) {
          ok = 0;
          break;
        }
      }
      g.free[cy * w + cx] = ok;
    }
  return g;
}

const N8 = [
  [1, 0, 10],
  [-1, 0, 10],
  [0, 1, 10],
  [0, -1, 10],
  [1, 1, 14],
  [1, -1, 14],
  [-1, 1, 14],
  [-1, -1, 14],
] as const;

/** Distanzfeld vom Ziel aus (Dijkstra mit Bucket-Queue, Kosten 10/14). Unerreichbar = 0x7fffffff. */
export function flowField(g: Grid, target: Vec2, out?: Int32Array): Int32Array {
  const n = g.w * g.h;
  const dist = out && out.length === n ? out : new Int32Array(n);
  dist.fill(0x7fffffff);
  let start = cellOf(g, target.x, target.y);
  if (start < 0) return dist;
  if (!g.free[start]) start = nearestFree(g, start);
  if (start < 0) return dist;
  // Bucket-Queue (Kosten klein und ganzzahlig)
  const buckets: number[][] = [[start]];
  dist[start] = 0;
  for (let d = 0; d < buckets.length; d++) {
    const b = buckets[d];
    if (!b) continue;
    for (const i of b) {
      if (dist[i] !== d) continue;
      const cx = i % g.w;
      const cy = (i / g.w) | 0;
      for (const [dx, dy, c] of N8) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
        const j = ny * g.w + nx;
        if (!g.free[j]) continue;
        if (dx && dy && (!g.free[cy * g.w + nx] || !g.free[ny * g.w + cx])) continue; // keine Ecken schneiden
        const nd = d + c;
        if (nd < dist[j]) {
          dist[j] = nd;
          (buckets[nd] ??= []).push(j);
        }
      }
    }
    buckets[d] = undefined as unknown as number[];
  }
  return dist;
}

export function nearestFree(g: Grid, i: number): number {
  const cx = i % g.w;
  const cy = (i / g.w) | 0;
  for (let r = 1; r < 40; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
        const j = ny * g.w + nx;
        if (g.free[j]) return j;
      }
  return -1;
}

/** Laufrichtung entlang des Distanzfelds (normierter Vektor) – oder null. */
export function flowDir(g: Grid, dist: Int32Array, x: number, y: number): Vec2 | null {
  const i = cellOf(g, x, y);
  if (i < 0) return null;
  const cx = i % g.w;
  const cy = (i / g.w) | 0;
  let best = dist[i];
  let bx = 0;
  let by = 0;
  for (const [dx, dy] of N8) {
    const nx = cx + dx;
    const ny = cy + dy;
    if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
    const d = dist[ny * g.w + nx];
    if (d < best) {
      best = d;
      bx = dx;
      by = dy;
    }
  }
  if (!bx && !by) return null;
  const tx = g.x0 + (cx + bx + 0.5) * CELL - x;
  const ty = g.y0 + (cy + by + 0.5) * CELL - y;
  const l = Math.hypot(tx, ty) || 1;
  return { x: tx / l, y: ty / l };
}

/** Freie Sicht/Laufweg in gerader Linie (Gitter-Abtastung)? */
export function lineFree(g: Grid, a: Vec2, b: Vec2, layer: 'free' | 'wall' = 'free'): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.ceil(d / (CELL * 0.7));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    if (layer === 'free' ? !isFree(g, x, y) : isWall(g, x, y)) return false;
  }
  return true;
}

/** Zufällige freie, erreichbare Zelle innerhalb eines Polygons. */
export function randomCellIn(g: Grid, poly: Vec2[], dist: Int32Array | null, rnd = Math.random): Vec2 | null {
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  for (let k = 0; k < 200; k++) {
    const p = { x: Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), y: Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys)) };
    if (!pointInPolygon(p, poly, 0)) continue;
    const i = cellOf(g, p.x, p.y);
    if (i >= 0 && g.free[i] && (!dist || dist[i] < 0x7fffffff)) return p;
  }
  return null;
}
