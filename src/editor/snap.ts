import type { Apartment, FurnitureItem, Vec2 } from '../model/types';
import { add, cross, dot, mul, norm, raySegment, rectCorners, rotate, sub, v } from '../geometry/geom';
import { footprintParts } from '../checks/footprint';
import { isFloorCovering } from '../checks/validate';

export interface Seg {
  a: Vec2;
  b: Vec2;
  kind: 'wall' | 'item';
  id?: string;
}

export interface SnapGuide {
  a: Vec2;
  b: Vec2;
}

/** Fangkanten: Innenkanten aller Räume + Kanten anderer Möbel/Einbauten. */
export function snapSegments(apt: Apartment, items: FurnitureItem[], excludeId?: string): Seg[] {
  const segs: Seg[] = [];
  for (const r of apt.rooms) {
    for (let i = 0; i < r.polygon.length; i++) segs.push({ a: r.polygon[i], b: r.polygon[(i + 1) % r.polygon.length], kind: 'wall' });
  }
  const others = [...items.filter((i) => i.id !== excludeId && !isFloorCovering(i)), ...apt.fixtures.filter((f) => f.solid)];
  for (const it of others) {
    for (const part of footprintParts(it as FurnitureItem)) {
      if (part.length > 8) continue; // runde Formen nicht als Fangkante
      for (let i = 0; i < part.length; i++) segs.push({ a: part[i], b: part[(i + 1) % part.length], kind: 'item', id: it.id });
    }
  }
  return segs;
}

/**
 * Fängt ein (gedrehtes) Möbel an parallelen Wand- und Möbelkanten. Pro lokaler Achse wird die
 * nächstgelegene Kante innerhalb der Toleranz gewählt; die Achsen sind unabhängig.
 */
export function snapItem(
  it: Pick<FurnitureItem, 'x' | 'y' | 'width' | 'depth' | 'rotation'>,
  segs: Seg[],
  tol: number,
  grid: number,
): { x: number; y: number; guides: SnapGuide[] } {
  const ux = rotate(v(1, 0), it.rotation);
  const uy = rotate(v(0, 1), it.rotation);
  const c = v(it.x, it.y);
  const hw = it.width / 2;
  const hd = it.depth / 2;
  // Kanten: Normale, Mittelpunkt, halbe Länge, Richtung
  const edges = [
    { n: mul(ux, 1), mid: add(c, mul(ux, hw)), half: hd, dir: uy, axis: 0 },
    { n: mul(ux, -1), mid: add(c, mul(ux, -hw)), half: hd, dir: uy, axis: 0 },
    { n: mul(uy, 1), mid: add(c, mul(uy, hd)), half: hw, dir: ux, axis: 1 },
    { n: mul(uy, -1), mid: add(c, mul(uy, -hd)), half: hw, dir: ux, axis: 1 },
  ];
  const best: ({ shift: number; guide: SnapGuide; score: number } | null)[] = [null, null];
  for (const e of edges) {
    for (const s of segs) {
      const sd = sub(s.b, s.a);
      const L = Math.hypot(sd.x, sd.y);
      if (L < 1) continue;
      const sdir = mul(sd, 1 / L);
      if (Math.abs(cross(sdir, e.dir)) > 0.02) continue; // nicht parallel
      const delta = dot(sub(s.a, e.mid), e.n);
      if (Math.abs(delta) > tol) continue;
      // Überlappung entlang der Kante (mit etwas Spielraum)
      const t0 = dot(sub(s.a, e.mid), e.dir);
      const t1 = dot(sub(s.b, e.mid), e.dir);
      const lo = Math.max(Math.min(t0, t1), -e.half);
      const hi = Math.min(Math.max(t0, t1), e.half);
      const overlap = hi - lo;
      const slack = s.kind === 'item' ? 60 : 2;
      if (overlap < -slack) continue;
      const score = Math.abs(delta) - (s.kind === 'wall' ? 0.5 : 0);
      const cur = best[e.axis];
      if (!cur || score < cur.score) {
        const shiftVec = e.n;
        const shift = delta;
        const gp0 = add(e.mid, mul(shiftVec, delta));
        const ext = Math.max(e.half, 30);
        best[e.axis] = { shift: shift * (e.axis === 0 ? dot(shiftVec, ux) : dot(shiftVec, uy)), score, guide: { a: add(gp0, mul(e.dir, -ext - 20)), b: add(gp0, mul(e.dir, ext + 20)) } };
      }
    }
  }
  let pos = c;
  const guides: SnapGuide[] = [];
  if (best[0]) {
    pos = add(pos, mul(ux, best[0].shift));
    guides.push(best[0].guide);
  }
  if (best[1]) {
    pos = add(pos, mul(uy, best[1].shift));
    guides.push(best[1].guide);
  }
  // Raster (nur achsparallele Kanten) – für Achsen ohne Kantenfang
  if (grid > 0) {
    const corners = rectCorners({ ...it, x: pos.x, y: pos.y });
    const minX = Math.min(...corners.map((p) => p.x));
    const minY = Math.min(...corners.map((p) => p.y));
    const axisAligned = Math.abs(Math.sin((it.rotation * Math.PI) / 90)) < 1e-6; // Vielfache von 90°
    const lockX = axisAligned ? (Math.abs(ux.x) > 0.5 ? best[0] : best[1]) : null;
    const lockY = axisAligned ? (Math.abs(ux.y) > 0.5 ? best[0] : best[1]) : null;
    if (!lockX) pos = { ...pos, x: pos.x + (Math.round(minX / grid) * grid - minX) };
    if (!lockY) pos = { ...pos, y: pos.y + (Math.round(minY / grid) * grid - minY) };
  }
  return { x: Math.round(pos.x * 10) / 10, y: Math.round(pos.y * 10) / 10, guides };
}

/** Drehwinkel fangen: 5°-Schritte, magnetisch bei Vielfachen von 45°. */
export function snapAngle(deg: number, fine: boolean): number {
  if (fine) return Math.round(deg);
  const m45 = Math.round(deg / 45) * 45;
  if (Math.abs(deg - m45) < 4) return m45;
  return Math.round(deg / 5) * 5;
}

export interface DistanceRay {
  from: Vec2;
  to: Vec2;
  d: number;
}

/** Abstände von den vier Seiten eines Möbels zur nächsten Wand bzw. zum nächsten Möbel. */
export function sideDistances(it: FurnitureItem, segs: Seg[], max = 500): DistanceRay[] {
  const ux = rotate(v(1, 0), it.rotation);
  const uy = rotate(v(0, 1), it.rotation);
  const c = v(it.x, it.y);
  const sides = [
    { n: ux, h: it.width / 2 },
    { n: mul(ux, -1), h: it.width / 2 },
    { n: uy, h: it.depth / 2 },
    { n: mul(uy, -1), h: it.depth / 2 },
  ];
  const out: DistanceRay[] = [];
  for (const s of sides) {
    const from = add(c, mul(s.n, s.h));
    let bestT = Infinity;
    for (const seg of segs) {
      if (seg.id === it.id) continue;
      const t = raySegment(add(from, mul(s.n, 0.01)), norm(s.n), seg.a, seg.b);
      if (t != null && t < bestT) bestT = t;
    }
    if (bestT < max && bestT > 0.5) out.push({ from, to: add(from, mul(s.n, bestT)), d: bestT });
  }
  return out;
}

/** Nächstgelegener Fangpunkt (Raumecken, Möbelecken) für das Messwerkzeug. */
export function snapPoint(p: Vec2, apt: Apartment, items: FurnitureItem[], tol: number): Vec2 {
  let best = p;
  let bd = tol;
  const consider = (q: Vec2) => {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < bd) {
      bd = d;
      best = q;
    }
  };
  for (const r of apt.rooms) r.polygon.forEach(consider);
  for (const it of items) if (!isFloorCovering(it)) footprintParts(it).forEach((part) => part.length <= 8 && part.forEach(consider));
  if (best !== p) return best;
  // Kantenfang
  let bestE = p;
  let be = tol * 0.7;
  for (const r of apt.rooms)
    for (let i = 0; i < r.polygon.length; i++) {
      const a = r.polygon[i];
      const b = r.polygon[(i + 1) % r.polygon.length];
      const ab = sub(b, a);
      const l2 = dot(ab, ab);
      if (l2 < 1) continue;
      const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
      const q = add(a, mul(ab, t));
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < be) {
        be = d;
        bestE = q;
      }
    }
  return bestE;
}
