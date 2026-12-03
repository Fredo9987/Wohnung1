import * as THREE from 'three';
import type { Apartment, Opening, RoofSlope, Room, Vec2, Wall } from '../model/types';
import { add, clipHalfPlane, mul, norm, openingGeometry, pointInPolygon, slopeCovers, slopeDistance, slopeInward, sub, wallDir, wallLength, wallSolidIntervals } from '../geometry/geom';

/**
 * Umrechnung Plan → Three.js: Plan (x, y) in cm, Höhe z in cm → Welt (x, y = oben, z) in Metern.
 * Drehwinkel: rotation.y = −rotation (Grad → Radiant).
 */
export const M = 0.01;
export const toWorld = (p: Vec2, h = 0) => new THREE.Vector3(p.x * M, h * M, p.y * M);

/** Deckenhöhe über einem Wandpunkt (Wände unter Schrägen werden schräg abgeschnitten). */
export function wallTopAt(apt: Apartment, w: Wall, p: Vec2): number {
  let h = w.height;
  for (const s of apt.slopes) {
    if (!slopeCovers(s, p, w.thickness / 2 + 1)) continue;
    const d = slopeDistance(s, p);
    if (d < -w.thickness - 1 || d >= s.extent) continue;
    const hh = s.kneeHeight + (Math.max(0, d) / Math.max(1, s.extent)) * (s.roomHeight - s.kneeHeight);
    h = Math.min(h, Math.max(hh, s.kneeHeight));
  }
  return h;
}

/**
 * Wandstück zwischen den Achsparametern t0..t1 als extrudierte Fläche: unten zBottom,
 * oben zTop(t) (folgt der Dachschräge). Lokale Basis: x = Wandrichtung, y = oben, z = Wandnormale.
 */
export function wallPieceGeometry(w: Wall, t0: number, t1: number, zBottom: (t: number) => number, zTop: (t: number) => number, step = 25, breaks: number[] = []): THREE.BufferGeometry | null {
  if (t1 - t0 < 0.1) return null;
  const set = new Set<number>([t0, t1]);
  for (let t = t0; t < t1; t += step) set.add(t);
  for (const b of breaks) if (b > t0 && b < t1) set.add(b);
  const ts = [...set].sort((a, b) => a - b);
  const top = ts.map((t) => zTop(t));
  const bot = ts.map((t) => zBottom(t));
  if (top.every((h, i) => h - bot[i] < 0.5)) return null;
  const shape = new THREE.Shape();
  shape.moveTo(ts[0] * M, bot[0] * M);
  for (let i = 1; i < ts.length; i++) shape.lineTo(ts[i] * M, bot[i] * M);
  for (let i = ts.length - 1; i >= 0; i--) shape.lineTo(ts[i] * M, Math.max(top[i], bot[i] + 0.1) * M);
  const g = new THREE.ExtrudeGeometry(shape, { depth: w.thickness * M, bevelEnabled: false });
  const d = wallDir(w);
  const X = new THREE.Vector3(d.x, 0, d.y);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3().crossVectors(X, Y); // = Planormale (−dy, dx)
  const origin = toWorld(w.a).add(Z.clone().multiplyScalar((-w.thickness / 2) * M));
  const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(origin);
  g.applyMatrix4(m);
  g.computeVertexNormals();
  return g;
}

/** Achsparameter, an denen die Wandoberkante wegen einer Dachschräge abknickt. */
export function slopeBreaks(apt: Apartment, w: Wall): number[] {
  const d = wallDir(w);
  const out: number[] = [];
  for (const s of apt.slopes) {
    const n = slopeInward(s);
    const k = d.x * n.x + d.y * n.y; // Änderung des Schrägenabstands je cm Wand
    const d0 = slopeDistance(s, w.a);
    if (Math.abs(k) > 1e-6) for (const target of [-w.thickness - 1, 0, s.extent]) out.push((target - d0) / k);
    const ld = norm(sub(s.line.b, s.line.a));
    const kk = d.x * ld.x + d.y * ld.y;
    const L = Math.hypot(s.line.b.x - s.line.a.x, s.line.b.y - s.line.a.y);
    const p0 = (w.a.x - s.line.a.x) * ld.x + (w.a.y - s.line.a.y) * ld.y;
    const m = w.thickness / 2 + 1;
    if (Math.abs(kk) > 1e-6) for (const target of [-m, L + m]) out.push((target - p0) / kk);
  }
  return out.filter((t) => Number.isFinite(t));
}

export interface WallParts {
  solid: THREE.BufferGeometry[];
  railing: THREE.BufferGeometry[];
  frames: THREE.BufferGeometry[];
  glass: { geo: THREE.BufferGeometry; key: string }[];
  doors: { opening: Opening; wall: Wall }[];
}

export function buildWalls(apt: Apartment): WallParts {
  const solid: THREE.BufferGeometry[] = [];
  const railing: THREE.BufferGeometry[] = [];
  const frames: THREE.BufferGeometry[] = [];
  const glass: { geo: THREE.BufferGeometry; key: string }[] = [];
  const doors: { opening: Opening; wall: Wall }[] = [];
  for (const w of apt.walls) {
    const d = wallDir(w);
    const at = (t: number) => add(w.a, mul(d, t));
    const top = (t: number) => (w.kind === 'railing' ? w.height : wallTopAt(apt, w, at(t)));
    const zero = () => 0;
    const br = slopeBreaks(apt, w);
    for (const [t0, t1] of wallSolidIntervals(w, apt.openings, true)) {
      const g = wallPieceGeometry(w, t0, t1, zero, top, 25, br);
      if (g) (w.kind === 'railing' ? railing : solid).push(g);
    }
    for (const o of apt.openings.filter((x) => x.wallId === w.id && x.kind !== 'roofWindow')) {
      const s0 = o.offset - o.width / 2;
      const s1 = o.offset + o.width / 2;
      const sill = o.sill;
      const head = o.sill + o.height;
      if (sill > 0) {
        const g = wallPieceGeometry(w, s0, s1, zero, (t) => Math.min(sill, top(t)));
        if (g) solid.push(g);
      }
      const lintel = wallPieceGeometry(w, s0, s1, (t) => Math.min(head, top(t)), top, 25, br);
      if (lintel) solid.push(lintel);
      if (o.kind === 'window' || o.kind === 'balconyDoor') {
        const thin: Wall = { ...w, thickness: 2 };
        const g = wallPieceGeometry(thin, s0, s1, () => sill, (t) => Math.min(head, top(t)));
        if (g && o.kind === 'window') glass.push({ geo: g, key: o.id });
        // Weißer Kunststoffrahmen (6 cm) mit Mittelpfosten bei breiten Fenstern
        const fr: Wall = { ...w, thickness: 7 };
        const hd = (t: number) => Math.min(head, top(t));
        const bars: [number, number, (t: number) => number, (t: number) => number][] = [
          [s0, s0 + 6, () => sill, hd],
          [s1 - 6, s1, () => sill, hd],
          [s0, s1, () => sill, (t) => Math.min(sill + 6, hd(t))],
          [s0, s1, (t) => hd(t) - 6, hd],
        ];
        if (o.kind === 'window' && o.width > 115) bars.push([o.offset - 3, o.offset + 3, () => sill, hd]);
        for (const [a, b, lo, hi] of bars) {
          const fg = wallPieceGeometry(fr, a, b, lo, hi);
          if (fg) frames.push(fg);
        }
      }
      if (o.kind === 'door' || o.kind === 'entranceDoor' || o.kind === 'balconyDoor') doors.push({ opening: o, wall: w });
    }
  }
  return { solid, railing, frames, glass, doors };
}

/** Türblatt (geöffnet um 90°) als Box: Mittelpunkt, Drehung, Maße. */
export function doorLeaf(o: Opening, w: Wall) {
  const g = openingGeometry(o, w);
  const face = mul(g.swingN, w.thickness / 2);
  const hinge = add(g.hingePt, face);
  const leafLen = o.width - 4;
  const mid = add(hinge, mul(g.swingN, leafLen / 2));
  const ang = Math.atan2(g.swingN.y, g.swingN.x);
  return { pos: toWorld(mid, Math.min(o.height, 201) / 2), rotY: -ang, size: [leafLen * M, Math.min(o.height, 201) * M - 0.01, 0.04] as [number, number, number] };
}

function triangulateWithHeights(poly: Vec2[], heightAt: (p: Vec2) => number): THREE.BufferGeometry | null {
  if (poly.length < 3) return null;
  const pts2 = poly.map((p) => new THREE.Vector2(p.x, p.y));
  const tris = THREE.ShapeUtils.triangulateShape(pts2, []);
  if (!tris.length) return null;
  const pos: number[] = [];
  for (const p of poly) {
    const v = toWorld(p, heightAt(p));
    pos.push(v.x, v.y, v.z);
  }
  const idx: number[] = [];
  for (const t of tris) idx.push(t[0], t[2], t[1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(poly.flatMap((p) => [p.x / 100, p.y / 100]), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Fußleisten (6 cm hoch) entlang der Raumkanten, Türöffnungen ausgespart. */
export function baseboards(apt: Apartment): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const doorPolys = apt.openings.filter((o) => o.kind !== 'window' && o.kind !== 'roofWindow').map((o) => openingGeometry(o, apt.walls.find((w) => w.id === o.wallId)!).polygon);
  for (const r of apt.rooms.filter((x) => ['living', 'bedroom', 'office', 'hall'].includes(x.type))) {
    const poly = r.polygon;
    let area = 0;
    poly.forEach((p, i) => (area += p.x * poly[(i + 1) % poly.length].y - poly[(i + 1) % poly.length].x * p.y));
    const sign = area > 0 ? 1 : -1;
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L < 2) return;
      const d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
      const n = { x: -d.y * sign, y: d.x * sign }; // ins Rauminnere
      let start: number | null = null;
      const flush = (t1: number) => {
        if (start != null && t1 - start > 3) {
          const w: Wall = { id: 'bb', a: { x: a.x + d.x * start + n.x * 0.8, y: a.y + d.y * start + n.y * 0.8 }, b: { x: a.x + d.x * t1 + n.x * 0.8, y: a.y + d.y * t1 + n.y * 0.8 }, thickness: 1.6, height: 6, kind: 'interior', source: 'estimated' };
          const g = wallPieceGeometry(w, 0, t1 - start, () => 0, () => 6, 1000);
          if (g) out.push(g);
        }
        start = null;
      };
      for (let t = 0; t <= L; t += 4) {
        const p = { x: a.x + d.x * t + n.x * 1, y: a.y + d.y * t + n.y * 1 };
        const inDoor = doorPolys.some((dp) => pointInPolygon(p, dp, 2));
        if (!inDoor && start == null) start = t;
        if (inDoor && start != null) flush(t);
      }
      flush(L);
    });
  }
  return out;
}

export function floorGeometry(r: Room): THREE.BufferGeometry | null {
  return triangulateWithHeights(r.polygon, () => r.floorZ);
}

export function ceilingGeometry(r: Room): THREE.BufferGeometry | null {
  return triangulateWithHeights(r.polygon, () => r.ceilingHeight);
}

/** Dachschrägen-Fläche je Raum: Raumpolygon ∩ Schrägenband, Höhe linear von Kniestock bis Raumhöhe. */
export function slopeGeometries(apt: Apartment, s: RoofSlope): THREE.BufferGeometry[] {
  const n = slopeInward(s);
  const dir = norm(sub(s.line.b, s.line.a));
  const out: THREE.BufferGeometry[] = [];
  for (const r of apt.rooms.filter((x) => s.roomIds.includes(x.id))) {
    let poly = clipHalfPlane(r.polygon, s.line.a, n);
    poly = clipHalfPlane(poly, add(s.line.a, mul(n, s.extent)), mul(n, -1));
    poly = clipHalfPlane(poly, s.line.a, dir);
    poly = clipHalfPlane(poly, s.line.b, mul(dir, -1));
    const g = triangulateWithHeights(poly, (p) => s.kneeHeight + (Math.max(0, Math.min(s.extent, slopeDistance(s, p))) / Math.max(1, s.extent)) * (s.roomHeight - s.kneeHeight) - 0.5);
    if (g) out.push(g);
  }
  return out;
}

/** Projektion eines Dachfensters auf die Schräge. */
export function roofWindowGeometry(apt: Apartment, o: Opening): THREE.BufferGeometry | null {
  const w = apt.walls.find((x) => x.id === o.wallId);
  const s = apt.slopes.find((x) => (o.rooms ?? []).some((r) => x.roomIds.includes(r)));
  if (!w || !s) return null;
  const g = openingGeometry(o, w);
  const n = slopeInward(s);
  const h0 = o.sill;
  const h1 = Math.min(s.roomHeight, o.sill + o.height * Math.sin(Math.atan((s.roomHeight - s.kneeHeight) / s.extent)));
  const dAt = (h: number) => ((h - s.kneeHeight) / (s.roomHeight - s.kneeHeight)) * s.extent;
  const base = (p: Vec2) => add(p, mul(n, -slopeDistance(s, p)));
  const a0 = add(base(g.start), mul(n, dAt(h0)));
  const b0 = add(base(g.end), mul(n, dAt(h0)));
  const a1 = add(base(g.start), mul(n, dAt(h1)));
  const b1 = add(base(g.end), mul(n, dAt(h1)));
  const poly = [a0, b0, b1, a1];
  return triangulateWithHeights(poly, roofHeightFn(s));
}

const roofHeightFn = (s: RoofSlope) => (p: Vec2) => s.kneeHeight + (slopeDistance(s, p) / s.extent) * (s.roomHeight - s.kneeHeight) - 1;

/** Eckpunkte (Plan + Höhe in cm) eines Dachfensters in der Schräge. */
export function roofWindowQuad(apt: Apartment, o: Opening): { p: Vec2; h: number }[] | null {
  const w = apt.walls.find((x) => x.id === o.wallId);
  const s = apt.slopes.find((x) => (o.rooms ?? []).some((r) => x.roomIds.includes(r)));
  if (!w || !s) return null;
  const g = openingGeometry(o, w);
  const n = slopeInward(s);
  const h1 = Math.min(s.roomHeight, o.sill + o.height * Math.sin(Math.atan((s.roomHeight - s.kneeHeight) / s.extent)));
  const dAt = (h: number) => ((h - s.kneeHeight) / (s.roomHeight - s.kneeHeight)) * s.extent;
  const base = (p: Vec2) => add(p, mul(n, -slopeDistance(s, p)));
  const hf = roofHeightFn(s);
  return [add(base(g.start), mul(n, dAt(o.sill))), add(base(g.end), mul(n, dAt(o.sill))), add(base(g.end), mul(n, dAt(h1))), add(base(g.start), mul(n, dAt(h1)))].map((p) => ({ p, h: hf(p) + 1 }));
}

export function apartmentCenter(apt: Apartment) {
  const pts = apt.rooms.flatMap((r) => r.polygon);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, size: Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) };
}

export { wallLength };
