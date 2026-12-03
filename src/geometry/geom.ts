import type { Opening, RoofSlope, Vec2, Wall } from '../model/types';

export const EPS = 1e-6;
export const DEG = Math.PI / 180;

export const v = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2) => a.x * b.y - a.y * b.x;
export const len = (a: Vec2) => Math.sqrt(a.x * a.x + a.y * a.y);
export const dist = (a: Vec2, b: Vec2) => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
};
export const norm = (a: Vec2): Vec2 => {
  const l = len(a);
  return l < EPS ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
};
/** Normale (-dy, dx) – Konvention für swingSide / inwardSide = +1. */
export const perp = (a: Vec2): Vec2 => ({ x: -a.y, y: a.x });
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Drehung um den Ursprung; positive Winkel = im Uhrzeigersinn in der Draufsicht (y nach unten). */
export function rotate(p: Vec2, deg: number): Vec2 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

export function normalizeAngle(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return Math.round(a * 100) / 100;
}

export interface OrientedRect {
  x: number;
  y: number;
  width: number;
  depth: number;
  rotation: number;
}

/** Ecken eines gedrehten Rechtecks (Mittelpunkt x/y) im Uhrzeigersinn. */
export function rectCorners(r: OrientedRect): Vec2[] {
  const hw = r.width / 2;
  const hd = r.depth / 2;
  const local = [v(-hw, -hd), v(hw, -hd), v(hw, hd), v(-hw, hd)];
  return local.map((p) => add(rotate(p, r.rotation), v(r.x, r.y)));
}

export function toLocal(p: Vec2, r: OrientedRect): Vec2 {
  return rotate(sub(p, v(r.x, r.y)), -r.rotation);
}

export function toWorld(p: Vec2, r: OrientedRect): Vec2 {
  return add(rotate(p, r.rotation), v(r.x, r.y));
}

export function polygonArea(poly: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

export function polygonCentroid(poly: Vec2[]): Vec2 {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const f = p.x * q.y - q.x * p.y;
    a += f;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  if (Math.abs(a) < EPS) return poly[0] ?? v(0, 0);
  return v(cx / (3 * a), cy / (3 * a));
}

export function bbox(points: Vec2[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/** Punkt-in-Polygon (Strahlverfahren). Punkte auf dem Rand gelten als innen (Toleranz tol). */
export function pointInPolygon(p: Vec2, poly: Vec2[], tol = 0.01): boolean {
  if (tol > 0) {
    for (let i = 0; i < poly.length; i++) {
      if (distPointSegment(p, poly[i], poly[(i + 1) % poly.length]) <= tol) return true;
    }
  }
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < EPS) return a;
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return add(a, mul(ab, t));
}

export function distPointSegment(p: Vec2, a: Vec2, b: Vec2): number {
  // ohne Zwischenobjekte (heiße Schleife in Prüfungen)
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const l2 = abx * abx + aby * aby;
  let t = l2 < EPS ? 0 : ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = p.x - (a.x + abx * t);
  const dy = p.y - (a.y + aby * t);
  return Math.sqrt(dx * dx + dy * dy);
}

export function segmentsIntersect(p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2): boolean {
  const d1 = cross(sub(q2, q1), sub(p1, q1));
  const d2 = cross(sub(q2, q1), sub(p2, q1));
  const d3 = cross(sub(p2, p1), sub(q1, p1));
  const d4 = cross(sub(p2, p1), sub(q2, p1));
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function distSegmentSegment(p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2): number {
  if (segmentsIntersect(p1, p2, q1, q2)) return 0;
  return Math.min(distPointSegment(p1, q1, q2), distPointSegment(p2, q1, q2), distPointSegment(q1, p1, p2), distPointSegment(q2, p1, p2));
}

function project(poly: Vec2[], axis: Vec2) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const d = dot(p, axis);
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

/**
 * Überlappungstiefe zweier konvexer Polygone nach dem Separating-Axis-Theorem.
 * Rückgabe <= 0: keine echte Überschneidung (Berührung zählt nicht). >0: minimale Eindringtiefe in cm.
 */
export function convexOverlapDepth(a: Vec2[], b: Vec2[]): number {
  let minOverlap = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const e = sub(poly[(i + 1) % poly.length], poly[i]);
      const axis = norm(perp(e));
      if (len(axis) < EPS) continue;
      const pa = project(a, axis);
      const pb = project(b, axis);
      const o = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
      if (o <= 0) return o;
      if (o < minOverlap) minOverlap = o;
    }
  }
  return minOverlap;
}

/** Kleinster Abstand zweier (konvexer oder beliebiger) Polygone; 0 bei Überschneidung. */
export function polygonDistance(a: Vec2[], b: Vec2[]): number {
  if (convexOverlapDepth(a, b) > 0) return 0;
  let d = Infinity;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      d = Math.min(d, distSegmentSegment(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length]));
    }
  }
  return d;
}

/** Polygon mit einer Halbebene schneiden: behält Punkte mit dot(p - origin, n) >= 0 (Sutherland-Hodgman). */
export function clipHalfPlane(poly: Vec2[], origin: Vec2, n: Vec2): Vec2[] {
  const out: Vec2[] = [];
  const side = (p: Vec2) => dot(sub(p, origin), n);
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const sp = side(p);
    const sq = side(q);
    if (sp >= 0) out.push(p);
    if ((sp >= 0) !== (sq >= 0)) {
      const t = sp / (sp - sq);
      out.push(lerp(p, q, t));
    }
  }
  return out;
}

/** Schnitt eines Strahls mit einer Strecke, Rückgabe Parameter t (Abstand), sonst null. */
export function raySegment(origin: Vec2, dir: Vec2, a: Vec2, b: Vec2): number | null {
  const s = sub(b, a);
  const denom = cross(dir, s);
  if (Math.abs(denom) < EPS) return null;
  const ao = sub(a, origin);
  const t = cross(ao, s) / denom;
  const u = cross(ao, dir) / denom;
  if (t >= -EPS && u >= -EPS && u <= 1 + EPS) return Math.max(0, t);
  return null;
}

// ---------------------------------------------------------------- Wände & Öffnungen

export function wallDir(w: Wall): Vec2 {
  return norm(sub(w.b, w.a));
}

export function wallLength(w: Wall): number {
  return dist(w.a, w.b);
}

/** Rechteck eines Wandabschnitts zwischen den Achsparametern t0..t1 (cm ab wall.a). */
export function wallSegmentPolygon(w: Wall, t0: number, t1: number): Vec2[] {
  const d = wallDir(w);
  const n = mul(perp(d), w.thickness / 2);
  const p0 = add(w.a, mul(d, t0));
  const p1 = add(w.a, mul(d, t1));
  return [add(p0, n), add(p1, n), sub(p1, n), sub(p0, n)];
}

/**
 * Wandpolygon. Damit Ecken sauber geschlossen werden, wird die Wand an beiden Enden um die halbe Dicke
 * verlängert, wenn extend=true (für Darstellung).
 */
export function wallPolygon(w: Wall, extend = true): Vec2[] {
  const L = wallLength(w);
  const e = extend ? w.thickness / 2 : 0;
  return wallSegmentPolygon(w, -e, L + e);
}

/** Massive Wandabschnitte (ohne Öffnungen) als Achsparameter-Intervalle. */
export function wallSolidIntervals(w: Wall, openings: Opening[], extend = true): [number, number][] {
  const L = wallLength(w);
  const e = extend ? w.thickness / 2 : 0;
  const ops = openings
    .filter((o) => o.wallId === w.id && o.kind !== 'roofWindow')
    .map((o) => [o.offset - o.width / 2, o.offset + o.width / 2] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const res: [number, number][] = [];
  let cur = -e;
  for (const [s, t] of ops) {
    if (s > cur) res.push([cur, s]);
    cur = Math.max(cur, t);
  }
  if (cur < L + e) res.push([cur, L + e]);
  return res.filter(([a, b]) => b - a > 0.01);
}

export function openingGeometry(o: Opening, w: Wall) {
  const d = wallDir(w);
  const n = perp(d);
  const center = add(w.a, mul(d, o.offset));
  const start = add(center, mul(d, -o.width / 2));
  const end = add(center, mul(d, o.width / 2));
  const hingePt = o.hinge === 'start' ? start : end;
  const freePt = o.hinge === 'start' ? end : start;
  const swingN = mul(n, o.swingSide);
  return { d, n, center, start, end, hingePt, freePt, swingN, polygon: wallSegmentPolygon(w, o.offset - o.width / 2, o.offset + o.width / 2) };
}

/** Schwenkbereich einer Drehflügeltür als Polygon (Viertelkreis ab Wandfläche). */
export function doorSwingPolygon(o: Opening, w: Wall, segments = 12): Vec2[] {
  const g = openingGeometry(o, w);
  const face = mul(g.swingN, w.thickness / 2);
  const hinge = add(g.hingePt, face);
  const free = add(g.freePt, face);
  const r = o.width;
  const startVec = norm(sub(free, hinge));
  const pts: Vec2[] = [hinge];
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * (Math.PI / 2);
    const p = add(mul(startVec, Math.cos(t)), mul(g.swingN, Math.sin(t)));
    pts.push(add(hinge, mul(p, r)));
  }
  return pts;
}

/** Freihaltezone vor einer Öffnung (Rechteck, Tiefe depth auf der Seite side). */
export function openingClearanceZone(o: Opening, w: Wall, side: 1 | -1, depth: number): Vec2[] {
  const g = openingGeometry(o, w);
  const nn = mul(g.n, side);
  const face = mul(nn, w.thickness / 2);
  const s = add(g.start, face);
  const e = add(g.end, face);
  return [s, e, add(e, mul(nn, depth)), add(s, mul(nn, depth))];
}

// ---------------------------------------------------------------- Dachschrägen

export function slopeInward(s: RoofSlope): Vec2 {
  return mul(perp(norm(sub(s.line.b, s.line.a))), s.inwardSide);
}

/** Horizontaler Abstand eines Punkts von der Kniestocklinie (in Raumrichtung). */
export function slopeDistance(s: RoofSlope, p: Vec2): number {
  return dot(sub(p, s.line.a), slopeInward(s));
}

/** Liegt der Punkt im Einflussbereich (entlang der Linie) der Schräge? */
export function slopeCovers(s: RoofSlope, p: Vec2, margin = 1): boolean {
  const d = norm(sub(s.line.b, s.line.a));
  const t = dot(sub(p, s.line.a), d);
  return t >= -margin && t <= dist(s.line.a, s.line.b) + margin;
}

/** Abgeleitete Ausdehnung aus Kniestock, Neigung und Raumhöhe. */
export function slopeExtentFromPitch(knee: number, roomHeight: number, pitchDeg: number): number {
  const t = Math.tan(pitchDeg * DEG);
  if (t <= EPS) return Infinity;
  return Math.max(0, (roomHeight - knee) / t);
}

export function slopePitchFromExtent(knee: number, roomHeight: number, extent: number): number {
  if (extent <= EPS) return 90;
  return Math.atan((roomHeight - knee) / extent) / DEG;
}

/** Deckenhöhe einer Schräge an einem Punkt (Infinity, wenn außerhalb ihres Bereichs). */
export function slopeHeightAt(s: RoofSlope, p: Vec2): number {
  if (!slopeCovers(s, p)) return Infinity;
  const d = slopeDistance(s, p);
  if (d >= s.extent) return Infinity;
  if (d <= 0) return s.kneeHeight;
  return s.kneeHeight + (d / Math.max(s.extent, EPS)) * (s.roomHeight - s.kneeHeight);
}

/** Abstand von der Kniestocklinie, an dem die Decke die Höhe h erreicht. */
export function slopeDistanceForHeight(s: RoofSlope, h: number): number {
  if (h <= s.kneeHeight) return 0;
  if (h >= s.roomHeight) return s.extent;
  return ((h - s.kneeHeight) / (s.roomHeight - s.kneeHeight)) * s.extent;
}

/** Streifen der Schräge zwischen den Abständen d0..d1 als Polygon (ungeschnitten). */
export function slopeBand(s: RoofSlope, d0: number, d1: number): Vec2[] {
  const n = slopeInward(s);
  return [add(s.line.a, mul(n, d0)), add(s.line.b, mul(n, d0)), add(s.line.b, mul(n, d1)), add(s.line.a, mul(n, d1))];
}

export function round(n: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export function formatCm(n: number): string {
  return `${round(n, 1).toLocaleString('de-DE')} cm`;
}

export function formatM(n: number, digits = 2): string {
  return `${numDE(n / 100, digits, digits)} m`;
}

/**
 * Polygon auf ein Raster füllen (Scanline, Zellmittelpunkte, gleiche Regel wie pointInPolygon ohne Toleranz).
 * Deutlich schneller als Punkt-in-Polygon je Zelle.
 */
export function fillPolygonRaster(grid: Uint8Array, W: number, H: number, minX: number, minY: number, cell: number, poly: Vec2[], val: number) {
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of poly) {
    if (p.y < y0) y0 = p.y;
    if (p.y > y1) y1 = p.y;
  }
  const j0 = Math.max(0, Math.floor((y0 - minY) / cell - 0.5));
  const j1 = Math.min(H - 1, Math.ceil((y1 - minY) / cell - 0.5));
  const xs: number[] = [];
  const n = poly.length;
  for (let j = j0; j <= j1; j++) {
    const y = minY + (j + 0.5) * cell;
    xs.length = 0;
    for (let i = 0, k = n - 1; i < n; k = i++) {
      const a = poly[i];
      const b = poly[k];
      if (a.y > y !== b.y > y) xs.push(((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x);
    }
    if (xs.length < 2) continue;
    xs.sort((u, v) => u - v);
    for (let q = 0; q + 1 < xs.length; q += 2) {
      // Zellmitte x muss im Intervall (xs[q], xs[q+1]] liegen
      const i0 = Math.max(0, Math.floor((xs[q] - minX) / cell - 0.5) + 1);
      const i1 = Math.min(W - 1, Math.floor((xs[q + 1] - minX) / cell - 0.5));
      const row = j * W;
      for (let i = i0; i <= i1; i++) grid[row + i] = val;
    }
  }
}

const nfCache = new Map<string, Intl.NumberFormat>();
/** Deutsche Zahl mit festen Nachkommastellen – Formatter werden gecacht (toLocaleString mit Optionen ist teuer). */
export function numDE(n: number, minFrac = 0, maxFrac = Math.max(minFrac, 3)): string {
  const k = `${minFrac},${maxFrac}`;
  let f = nfCache.get(k);
  if (!f) nfCache.set(k, (f = new Intl.NumberFormat('de-DE', { minimumFractionDigits: minFrac, maximumFractionDigits: maxFrac })));
  return f.format(n);
}
