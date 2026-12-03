import type { Apartment, Fixture, FurnitureItem, Opening, ProjectSettings, Room, Vec2, Wall } from '../model/types';
import {
  fillPolygonRaster,
  convexOverlapDepth,
  closestPointOnSegment,
  dist,
  dot,
  doorSwingPolygon,
  norm,
  openingClearanceZone,
  openingGeometry,
  perp,
  pointInPolygon,
  round,
  slopeDistanceForHeight,
  slopeHeightAt,
  sub,
  wallSegmentPolygon,
  wallSolidIntervals,
  lerp,
  DEG,
  segmentsIntersect,
  raySegment,
  rotate as rot,
} from '../geometry/geom';
import { footprintParts } from './footprint';

export type Severity = 'error' | 'warning' | 'info';

export type IssueKind =
  | 'overlap'
  | 'outside'
  | 'stairwell'
  | 'wall'
  | 'door'
  | 'doorClearance'
  | 'window'
  | 'balconyDoor'
  | 'slope'
  | 'slopeUncertain'
  | 'ceiling'
  | 'walkway'
  | 'clearance'
  | 'radiator';

export interface Issue {
  id: string;
  itemId: string;
  otherId?: string;
  kind: IssueKind;
  severity: Severity;
  message: string;
}

export interface ValidationResult {
  issues: Issue[];
  byItem: Map<string, Issue[]>;
  worst: Map<string, Severity>;
  roomOf: Map<string, string | undefined>;
}

const TOL = 0.5; // cm Toleranz für Berührungen
const FLOOR_SYMBOLS = new Set(['rug', 'roundRug']);
const TUCKABLE = new Set(['chair', 'officeChair']);
const TABLE_LIKE = new Set(['diningTable', 'roundTable', 'desk', 'studioDesk', 'balconyTable']);
const SEATING = new Set(['sofa', 'cornerSofa', 'armchair']);
const isLowTable = (s: { symbol: string; z1: number }) => TABLE_LIKE.has(s.symbol) && s.z1 <= 55;
const SMALL_FOR_WALKWAY = new Set(['plant', 'floorLamp', 'catBed', 'speaker', 'guitar', 'catShelf', 'chair', 'officeChair', 'box', 'litterBox']);

export const isFloorCovering = (it: Pick<FurnitureItem, 'symbol' | 'height'>) => FLOOR_SYMBOLS.has(it.symbol) || it.height <= 2;

interface Solid {
  id: string;
  name: string;
  parts: Vec2[][];
  z0: number;
  z1: number;
  symbol: string;
  isFixture: boolean;
  item?: FurnitureItem;
}

function zOverlap(a: Solid, b: Solid) {
  return Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
}

function partsOverlap(a: Vec2[][], b: Vec2[][]): number {
  let best = 0;
  for (const p of a) for (const q of b) best = Math.max(best, convexOverlapDepth(p, q));
  return best;
}

/** Kleinster Abstand + nächstgelegene Punkte zweier Polygone. */
export function closestPoints(a: Vec2[], b: Vec2[]): { d: number; p: Vec2; q: Vec2 } {
  let best = { d: Infinity, p: a[0], q: b[0] };
  const test = (pt: Vec2, s0: Vec2, s1: Vec2, swap: boolean) => {
    const c = closestPointOnSegment(pt, s0, s1);
    const d = dist(pt, c);
    if (d < best.d) best = swap ? { d, p: c, q: pt } : { d, p: pt, q: c };
  };
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const a0 = a[i], a1 = a[(i + 1) % a.length], b0 = b[j], b1 = b[(j + 1) % b.length];
    if (segmentsIntersect(a0, a1, b0, b1)) return { d: 0, p: a0, q: a0 };
    test(a0, b0, b1, false);
    test(b0, a0, a1, true);
  }
  return best;
}

/** Länge, auf der sich zwei Polygone quer zur Verbindungsrichtung gegenüberstehen. */
export function samplePolygon(poly: Vec2[], step = 10): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let k = 0; k < n; k++) pts.push(lerp(a, b, k / n));
  }
  // Innenraster
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  for (let x = minX + step / 2; x < maxX; x += step)
    for (let y = minY + step / 2; y < maxY; y += step) {
      const p = { x, y };
      if (pointInPolygon(p, poly, 0)) pts.push(p);
    }
  return pts;
}

const roomBoxes = new WeakMap<Room, { x0: number; y0: number; x1: number; y1: number }>();
function roomBox(r: Room) {
  let b = roomBoxes.get(r);
  if (!b) {
    const xs = r.polygon.map((p) => p.x);
    const ys = r.polygon.map((p) => p.y);
    b = { x0: Math.min(...xs) - 1, y0: Math.min(...ys) - 1, x1: Math.max(...xs) + 1, y1: Math.max(...ys) + 1 };
    roomBoxes.set(r, b);
  }
  return b;
}

export function roomAt(rooms: Room[], p: Vec2): Room | undefined {
  for (const r of rooms) {
    const b = roomBox(r);
    if (p.x < b.x0 || p.x > b.x1 || p.y < b.y0 || p.y > b.y1) continue;
    if (pointInPolygon(p, r.polygon, 0.5)) return r;
  }
  return undefined;
}

/** Deckenhöhe an einem Punkt (Dachschrägen + Raumhöhe). */
export function ceilingAt(apt: Apartment, p: Vec2, room?: Room): number {
  const r = room ?? roomAt(apt.rooms, p);
  let h = r ? r.ceilingHeight : 250;
  for (const s of apt.slopes) {
    if (r && !s.roomIds.includes(r.id)) continue;
    h = Math.min(h, slopeHeightAt(s, p));
  }
  return h;
}

function wallPieces(apt: Apartment) {
  const pieces: { wall: Wall; poly: Vec2[] }[] = [];
  for (const w of apt.walls) {
    for (const [t0, t1] of wallSolidIntervals(w, apt.openings, true)) pieces.push({ wall: w, poly: wallSegmentPolygon(w, t0, t1) });
  }
  return pieces;
}

const OPENING_LABEL: Record<Opening['kind'], string> = {
  door: 'Tür',
  entranceDoor: 'Wohnungstür',
  window: 'Fenster',
  balconyDoor: 'Balkontür',
  roofWindow: 'Dachfenster',
  passage: 'Durchgang',
};

function openingName(apt: Apartment, o: Opening): string {
  const names = (o.rooms ?? []).map((id) => apt.rooms.find((r) => r.id === id)?.name).filter(Boolean);
  const label = OPENING_LABEL[o.kind];
  if (o.kind === 'door' && names.length) return `${label} zum ${names[names.length - 1]}`.replace('zum Küche', 'zur Küche').replace('zum Badezimmer', 'zum Bad');
  if (names.length) return `${label} (${names.join(' / ')})`;
  return label;
}

export interface ValidateOptions {
  /** Raster-Erreichbarkeitsanalyse aller Türen (teurer, nicht während des Ziehens). */
  walkability?: boolean;
}

export function validate(apt: Apartment, items: FurnitureItem[], settings: ProjectSettings, opts: ValidateOptions = { walkability: true }): ValidationResult {
  const issues: Issue[] = [];
  const push = (i: Omit<Issue, 'id'>) => issues.push({ ...i, id: `${i.itemId}:${i.kind}:${i.otherId ?? ''}:${issues.length}` });
  const roomOf = new Map<string, string | undefined>();

  const furnSolids: Solid[] = items.map((it) => ({
    id: it.id,
    name: it.name,
    parts: footprintParts(it),
    z0: it.z,
    z1: it.z + it.height,
    symbol: it.symbol,
    isFixture: false,
    item: it,
  }));
  const fixtureSolids: Solid[] = apt.fixtures
    .filter((f: Fixture) => f.solid)
    .map((f) => ({ id: f.id, name: f.name, parts: footprintParts(f), z0: f.z, z1: f.z + f.height, symbol: f.symbol, isFixture: true }));
  const walls = wallPieces(apt);
  const wallById = new Map(apt.walls.map((w) => [w.id, w]));

  for (const s of furnSolids) {
    const it = s.item!;
    const floor = isFloorCovering(it);
    const center = { x: it.x, y: it.y };
    const room = roomAt(apt.rooms, center);
    roomOf.set(it.id, room?.id);

    // ---- Wände
    let hitsWall = false;
    {
      for (const wp of walls) {
        if (wp.wall.kind === 'railing' && s.z0 >= wp.wall.height) continue;
        for (const part of s.parts) {
          if (convexOverlapDepth(part, wp.poly) > TOL) {
            hitsWall = true;
            break;
          }
        }
        if (hitsWall) break;
      }
      if (hitsWall) push({ itemId: it.id, kind: 'wall', severity: 'error', message: `${it.name} kollidiert mit einer Wand.` });
    }

    // ---- Außerhalb / Treppenhaus
    if (!hitsWall) {
      let outside = false;
      let stair = false;
      outer: for (const part of s.parts) {
        for (const p of samplePolygon(part, 10)) {
          const r = roomAt(apt.rooms, p);
          if (!r) {
            outside = true;
            break outer;
          }
          if (!r.furnishable) stair = true;
        }
      }
      if (outside) push({ itemId: it.id, kind: 'outside', severity: 'error', message: `${it.name} steht (teilweise) außerhalb der Wohnung oder in einer Wandöffnung.` });
      else if (stair) push({ itemId: it.id, kind: 'stairwell', severity: 'error', message: `${it.name} steht im Treppenhaus (Gemeinschaftsfläche).` });
    }

    // ---- Türen, Fenster
    if (!floor) {
      for (const o of apt.openings) {
        const w = wallById.get(o.wallId);
        if (!w) continue;
        const g = openingGeometry(o, w);
        const name = openingName(apt, o);
        const isDoor = o.kind === 'door' || o.kind === 'entranceDoor' || o.kind === 'balconyDoor';
        if (isDoor) {
          if (s.z0 >= o.height) continue;
          let blocked = false;
          // Öffnung selbst
          if (s.parts.some((p) => convexOverlapDepth(p, g.polygon) > TOL)) blocked = true;
          // Schwenkbereich (konvexer Viertelkreis)
          const swing = doorSwingPolygon(o, w);
          if (!blocked && s.parts.some((p) => convexOverlapDepth(p, swing) > TOL)) blocked = true;
          if (blocked) {
            push({ itemId: it.id, kind: o.kind === 'balconyDoor' ? 'balconyDoor' : 'door', otherId: o.id, severity: 'error', message: `${it.name} blockiert die ${name}.` });
            continue;
          }
          // Durchgangszone auf beiden Seiten
          const depth = o.kind === 'balconyDoor' ? 70 : 50;
          for (const side of [1, -1] as const) {
            const zone = openingClearanceZone(o, w, side, depth);
            if (s.parts.some((p) => convexOverlapDepth(p, zone) > TOL)) {
              const sev = o.kind === 'balconyDoor' || side === o.swingSide ? 'error' : 'warning';
              push({
                itemId: it.id,
                kind: o.kind === 'balconyDoor' ? 'balconyDoor' : 'doorClearance',
                otherId: o.id,
                severity: sev,
                message: `${it.name} steht direkt vor der ${name} – der Durchgang ist eingeschränkt.`,
              });
              break;
            }
          }
        } else if (o.kind === 'window' || o.kind === 'roofWindow') {
          let zone: Vec2[];
          if (o.kind === 'roofWindow') {
            const slope = apt.slopes.find((sl) => (o.rooms ?? []).some((r) => sl.roomIds.includes(r)));
            const reach = slope ? slopeDistanceForHeight(slope, o.sill) + o.height * Math.cos(slope.pitchDeg * DEG) + 20 : 80;
            zone = openingClearanceZone(o, w, o.swingSide, reach);
          } else zone = openingClearanceZone(o, w, o.swingSide, 40);
          if (s.z1 > o.sill + 2 && s.z0 < o.sill + o.height && s.parts.some((p) => convexOverlapDepth(p, zone) > TOL)) {
            push({ itemId: it.id, kind: 'window', otherId: o.id, severity: 'warning', message: `${it.name} verdeckt das ${name} (Möbel ${Math.round(s.z1)} cm hoch, Brüstung ${o.sill} cm).` });
          }
        }
      }
    }

    // ---- Dachschrägen & Raumhöhe
    if (!floor) {
      const pts = s.parts.flat();
      let minCeil = Infinity;
      let affectedBySlope = false;
      let slopeEstimated = false;
      for (const p of pts) {
        const r = roomAt(apt.rooms, p) ?? room;
        const c = ceilingAt(apt, p, r);
        if (c < minCeil) minCeil = c;
        for (const sl of apt.slopes) {
          if (r && !sl.roomIds.includes(r.id)) continue;
          if (slopeHeightAt(sl, p) < Infinity) {
            affectedBySlope = true;
            if (sl.source === 'estimated') slopeEstimated = true;
          }
        }
      }
      const top = s.z1;
      const unsure = it.heightSource !== 'measured';
      if (minCeil < Infinity && top > minCeil + TOL) {
        push({
          itemId: it.id,
          kind: affectedBySlope ? 'slope' : 'ceiling',
          severity: 'error',
          message: affectedBySlope
            ? `${it.name} ist an dieser Position zu hoch für die Dachschräge (${Math.round(top)} cm Höhe, dort nur ${Math.round(minCeil)} cm frei).${unsure ? ' Hinweis: Möbelhöhe ist nicht gemessen.' : ''}`
            : `${it.name} ist höher als der Raum (${Math.round(top)} cm > ${Math.round(minCeil)} cm).`,
        });
      } else if (affectedBySlope) {
        const margin = minCeil - top;
        if (unsure || slopeEstimated) {
          const reasons = [unsure ? (it.heightSource === 'unknown' ? 'Höhe unbekannt' : 'Höhe ist ein Standardwert') : '', slopeEstimated ? 'Schrägen-Maße geschätzt' : '']
            .filter(Boolean)
            .join(', ');
          push({
            itemId: it.id,
            kind: 'slopeUncertain',
            severity: margin < 10 || it.heightSource === 'unknown' ? 'warning' : 'info',
            message: `${it.name} steht unter der Dachschräge (Reserve ${Math.round(margin)} cm). Prüfung unsicher: ${reasons}.`,
          });
        }
      }
    }
  }

  // ---- Überschneidungen & Laufwege
  const solidsForGaps = [...furnSolids, ...fixtureSolids];
  for (let i = 0; i < furnSolids.length; i++) {
    const a = furnSolids[i];
    const aFloor = isFloorCovering(a.item!);
    for (let j = 0; j < solidsForGaps.length; j++) {
      const b = solidsForGaps[j];
      if (b === a || (!b.isFixture && j <= i)) continue;
      const bFloor = b.item ? isFloorCovering(b.item) : false;
      if (aFloor || bFloor) continue;
      const tuck = (TUCKABLE.has(a.symbol) && TABLE_LIKE.has(b.symbol)) || (TUCKABLE.has(b.symbol) && TABLE_LIKE.has(a.symbol));
      const zo = zOverlap(a, b);
      const ov = partsOverlap(a.parts, b.parts);
      if (ov > TOL && zo > TOL) {
        if (tuck) continue;
        push({ itemId: a.id, otherId: b.id, kind: 'overlap', severity: 'error', message: `${a.name} überschneidet sich mit ${b.name}.` });
        if (!b.isFixture) push({ itemId: b.id, otherId: a.id, kind: 'overlap', severity: 'error', message: `${b.name} überschneidet sich mit ${a.name}.` });
        continue;
      }
      if (tuck || ov > TOL) continue;
      if (a.z0 > 40 || b.z0 > 40 || SMALL_FOR_WALKWAY.has(a.symbol) || SMALL_FOR_WALKWAY.has(b.symbol)) continue;
      if ((SEATING.has(a.symbol) && isLowTable(b)) || (SEATING.has(b.symbol) && isLowTable(a))) continue;
      if (a.symbol === 'radiator' || b.symbol === 'radiator') continue; // Abstand zur Heizung ist gewollt, kein Laufweg
      const bedLimit = a.symbol === 'bed' || b.symbol === 'bed' ? Math.min(50, settings.minWalkway) : settings.minWalkway;
      const res = passageGap(a.parts, b.parts, bedLimit);
      if (res) {
        const msg = (x: string, y: string) => `Zwischen ${x} und ${y} bleiben nur ${round(res, 0)} cm Laufweg (empfohlen ≥ ${settings.minWalkway} cm).`;
        push({ itemId: a.id, otherId: b.id, kind: 'walkway', severity: 'warning', message: msg(a.name, b.name) });
        if (!b.isFixture) push({ itemId: b.id, otherId: a.id, kind: 'walkway', severity: 'warning', message: msg(b.name, a.name) });
      }
    }
    // Laufweg zu Wänden
    if (!aFloor && a.z0 <= 40 && !SMALL_FOR_WALKWAY.has(a.symbol)) {
      for (const wp of walls) {
        if (wp.wall.kind === 'railing') continue;
        const res = passageGap(a.parts, [wp.poly], a.symbol === 'bed' ? Math.min(50, settings.minWalkway) : settings.minWalkway);
        if (res) {
          push({ itemId: a.id, kind: 'walkway', severity: 'warning', message: `Zwischen ${a.name} und der Wand bleiben nur ${round(res, 0)} cm Laufweg (empfohlen ≥ ${settings.minWalkway} cm).` });
          break;
        }
      }
    }
  }

  /** Punkt ist begehbar: in einem Raum und nicht in Wand/Möbel/Einbau. */
  function isFree(p: Vec2): boolean {
    if (!roomAt(apt.rooms, p)) return false;
    for (const wp of walls) if (pointInPolygon(p, wp.poly, 0)) return false;
    for (const so of solidsForGaps) {
      if (so.item && isFloorCovering(so.item)) continue;
      if (so.z0 > 40) continue;
      for (const part of so.parts) if (pointInPolygon(p, part, 0)) return false;
    }
    return true;
  }

  /**
   * Liefert die Spaltbreite, wenn zwischen zwei Objekten ein echter, zu enger Durchgang liegt:
   * 25 cm < Spalt < Mindestbreite, die Objekte stehen sich über ≥ 30 cm gegenüber, und der Spalt ist an
   * beiden Enden offen (keine Sackgasse/Nische) und liegt im selben Raum (nicht durch eine Wand getrennt).
   */
  function passageGap(pa: Vec2[][], pb: Vec2[][], limit = settings.minWalkway): number | null {
    let best: { d: number; p: Vec2; q: Vec2; A: Vec2[]; B: Vec2[] } | null = null;
    for (const A of pa)
      for (const B of pb) {
        const c = closestPoints(A, B);
        if (c.d < 0.01) return null;
        if (!best || c.d < best.d) best = { ...c, A, B };
      }
    if (!best || best.d <= 25 || best.d >= limit) return null;
    const dir = norm(sub(best.q, best.p));
    const t = perp(dir);
    const pa1 = best.A.map((x) => dot(x, t));
    const pb1 = best.B.map((x) => dot(x, t));
    const lo = Math.max(Math.min(...pa1), Math.min(...pb1));
    const hi = Math.min(Math.max(...pa1), Math.max(...pb1));
    if (hi - lo < 30) return null;
    const m = lerp(best.p, best.q, 0.5);
    // Unter Schrägen mit weniger als 1,50 m Höhe läuft man nicht – kein Laufweg
    if (ceilingAt(apt, lerp(best.p, best.q, 0.5)) < 150) return null;
    // Spalt muss durchgehend frei sein (nicht durch eine Wand getrennt)
    for (let k = 1; k < 10; k++) if (!isFree(lerp(best.p, best.q, k / 10))) return null;
    const mt = dot(m, t);
    const e1 = { x: m.x + t.x * (lo - mt - 25), y: m.y + t.y * (lo - mt - 25) };
    const e2 = { x: m.x + t.x * (hi - mt + 25), y: m.y + t.y * (hi - mt + 25) };
    if (!isFree(e1) || !isFree(e2)) return null;
    return best.d;
  }

  if (opts.walkability) for (const is of walkability(apt, solidsForGaps, walls, settings)) push(is);

  // ---- Heizkörper nicht zustellen (≥ 15 cm frei davor)
  for (const f of apt.fixtures.filter((x) => x.symbol === 'radiator')) {
    const gap = /nachtspeicher/i.test(f.name) ? 30 : 15;
    const zone = footprintParts({ ...f, y: f.y, depth: gap, x: f.x } as Fixture).map((part) => part);
    const n = rot({ x: 0, y: 1 }, f.rotation);
    const shift = f.depth / 2 + gap / 2;
    const front = zone.map((part) => part.map((p) => ({ x: p.x + n.x * shift, y: p.y + n.y * shift })));
    for (const it of items) {
      if (isFloorCovering(it) || it.z >= f.z + f.height) continue;
      if (footprintParts(it).some((pa) => front.some((fz) => convexOverlapDepth(pa, fz) > TOL)))
        push({ itemId: it.id, otherId: f.id, kind: 'radiator', severity: 'warning', message: `${it.name} steht direkt vor dem Heizkörper – mindestens ${gap} cm frei lassen${gap > 15 ? ' (Nachtspeicher: nichts darauf stellen, Luftauslass frei halten)' : ', sonst heizt er schlecht'}.` });
    }
  }

  // ---- Bewegungsflächen (DIN 18011 sinngemäß): vor Schränken, Kommoden, Regalen, Schreibtischen, neben dem Bett
  {
    const segs: { a: Vec2; b: Vec2; id?: string; tuck?: boolean }[] = [];
    for (const r of apt.rooms) r.polygon.forEach((p, i) => segs.push({ a: p, b: r.polygon[(i + 1) % r.polygon.length] }));
    for (const so of solidsForGaps) {
      if (so.item && isFloorCovering(so.item)) continue;
      if (so.z0 > 100) continue;
      for (const part of so.parts) part.forEach((p, i) => segs.push({ a: p, b: part[(i + 1) % part.length], id: so.id, tuck: TUCKABLE.has(so.symbol) }));
    }
    const ray = (from: Vec2, dir: Vec2, selfId: string, ignoreTuck: boolean) => {
      let best = Infinity;
      for (const sg of segs) {
        if (sg.id === selfId || (ignoreTuck && sg.tuck)) continue;
        const t = raySegment({ x: from.x + dir.x * 0.5, y: from.y + dir.y * 0.5 }, dir, sg.a, sg.b);
        if (t != null && t < best) best = t;
      }
      return best + 0.5;
    };
    const edgeClear = (it: FurnitureItem, local: Vec2, halfLen: number, along: Vec2, ignoreTuck: boolean) => {
      const n = rot(local, it.rotation);
      const t = rot(along, it.rotation);
      const c = { x: it.x + n.x * (Math.abs(local.x) ? it.width / 2 : it.depth / 2), y: it.y + n.y * (Math.abs(local.x) ? it.width / 2 : it.depth / 2) };
      let m = Infinity;
      for (const f of [-0.6, 0, 0.6]) m = Math.min(m, ray({ x: c.x + t.x * halfLen * f, y: c.y + t.y * halfLen * f }, n, it.id, ignoreTuck));
      return m;
    };
    const RULES: Record<string, { min: number; rec: number; label: string }> = {
      wardrobe: { min: 70, rec: 90, label: 'vor dem Schrank' },
      dresser: { min: 60, rec: 80, label: 'vor der Kommode' },
      shelf: { min: 50, rec: 70, label: 'vor dem Regal' },
      desk: { min: 70, rec: 100, label: 'für den Stuhl vor dem Schreibtisch' },
      studioDesk: { min: 70, rec: 100, label: 'für den Stuhl vor dem Tisch' },
    };
    for (const it of items) {
      if (it.z > 40 || isFloorCovering(it)) continue;
      const rule = RULES[it.symbol];
      if (rule) {
        const d = edgeClear(it, { x: 0, y: 1 }, it.width / 2, { x: 1, y: 0 }, it.symbol === 'desk' || it.symbol === 'studioDesk');
        if (d < rule.min) push({ itemId: it.id, kind: 'clearance', severity: 'warning', message: `${it.name}: nur ${round(d, 0)} cm frei ${rule.label} (mindestens ${rule.min} cm, besser ${rule.rec} cm).` });
        else if (d < rule.rec) push({ itemId: it.id, kind: 'clearance', severity: 'info', message: `${it.name}: ${round(d, 0)} cm frei ${rule.label} – ausreichend, empfohlen sind ${rule.rec} cm.` });
      }
      if (it.symbol === 'bed') {
        const l = edgeClear(it, { x: -1, y: 0 }, it.depth / 2, { x: 0, y: 1 }, false);
        const r = edgeClear(it, { x: 1, y: 0 }, it.depth / 2, { x: 0, y: 1 }, false);
        const best = Math.max(l, r);
        if (best < 50) push({ itemId: it.id, kind: 'clearance', severity: 'warning', message: `${it.name}: an keiner Längsseite 50 cm frei zum Aufstehen und Bettenmachen (max. ${round(best, 0)} cm).` });
        else if (Math.min(l, r) < 30 && best < 70) push({ itemId: it.id, kind: 'clearance', severity: 'info', message: `${it.name}: nur eine Längsseite gut zugänglich (${round(best, 0)} cm).` });
      }
    }
  }

  const byItem = new Map<string, Issue[]>();
  const worst = new Map<string, Severity>();
  const rank: Record<Severity, number> = { error: 3, warning: 2, info: 1 };
  for (const is of issues) {
    const list = byItem.get(is.itemId) ?? [];
    list.push(is);
    byItem.set(is.itemId, list);
    const w = worst.get(is.itemId);
    if (!w || rank[is.severity] > rank[w]) worst.set(is.itemId, is.severity);
  }
  return { issues, byItem, worst, roomOf };
}

export const GLOBAL_ITEM = 'global';
const walkBase = new WeakMap<Apartment, Uint8Array>();

/**
 * Erreichbarkeit: Rasteranalyse (5 cm) mit Abstandstransformation. Eine Person benötigt einen
 * Korridor von mindestens (minWalkway - 10) cm Breite. Von der Wohnungstür aus muss jede Tür erreichbar sein.
 */
function walkability(apt: Apartment, solids: Solid[], walls: { wall: Wall; poly: Vec2[] }[], settings: ProjectSettings): Omit<Issue, 'id'>[] {
  const out: Omit<Issue, 'id'>[] = [];
  const CELL = 5;
  const pts = apt.rooms.flatMap((r) => r.polygon);
  if (!pts.length) return out;
  const minX = Math.min(...pts.map((p) => p.x)) - 20;
  const minY = Math.min(...pts.map((p) => p.y)) - 20;
  const maxX = Math.max(...pts.map((p) => p.x)) + 20;
  const maxY = Math.max(...pts.map((p) => p.y)) + 20;
  const W = Math.ceil((maxX - minX) / CELL);
  const H = Math.ceil((maxY - minY) / CELL);
  const wallById = new Map(apt.walls.map((w) => [w.id, w]));
  const doorPolys = apt.openings
    .filter((o) => o.kind === 'door' || o.kind === 'entranceDoor' || o.kind === 'balconyDoor' || o.kind === 'passage')
    .map((o) => ({ o, poly: wallById.get(o.wallId) ? openingGeometry(o, wallById.get(o.wallId)!).polygon : [] }))
    .filter((d) => d.poly.length);

  const fill = (poly: Vec2[], val: number) => fillPolygonRaster(free, W, H, minX, minY, CELL, poly, val);
  // Räume/Wände/Türen ändern sich beim Möbelrücken nicht → Grundraster je Wohnung zwischenspeichern
  let base = walkBase.get(apt);
  if (!base || base.length !== W * H) {
    base = new Uint8Array(W * H);
    for (const r of apt.rooms) fillPolygonRaster(base, W, H, minX, minY, CELL, r.polygon, 1);
    for (const w of walls) fillPolygonRaster(base, W, H, minX, minY, CELL, w.poly, 0);
    for (const d of doorPolys) fillPolygonRaster(base, W, H, minX, minY, CELL, d.poly, 1);
    walkBase.set(apt, base);
  }
  const free = base.slice();
  for (const s of solids) {
    if (s.item && isFloorCovering(s.item)) continue;
    if (s.z0 > 40) continue;
    for (const part of s.parts) fill(part, 0);
  }
  // Chamfer-Abstandstransformation (3-4), Einheit: CELL/3
  const INF = 1e9;
  const dt = new Float64Array(W * H);
  for (let k = 0; k < W * H; k++) dt[k] = free[k] ? INF : 0;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (!dt[k]) continue;
      let v0 = dt[k];
      if (i > 0) v0 = Math.min(v0, dt[k - 1] + 3);
      if (j > 0) {
        v0 = Math.min(v0, dt[k - W] + 3);
        if (i > 0) v0 = Math.min(v0, dt[k - W - 1] + 4);
        if (i < W - 1) v0 = Math.min(v0, dt[k - W + 1] + 4);
      }
      dt[k] = v0;
    }
  for (let j = H - 1; j >= 0; j--)
    for (let i = W - 1; i >= 0; i--) {
      const k = j * W + i;
      if (!dt[k]) continue;
      let v0 = dt[k];
      if (i < W - 1) v0 = Math.min(v0, dt[k + 1] + 3);
      if (j < H - 1) {
        v0 = Math.min(v0, dt[k + W] + 3);
        if (i < W - 1) v0 = Math.min(v0, dt[k + W + 1] + 4);
        if (i > 0) v0 = Math.min(v0, dt[k + W - 1] + 4);
      }
      dt[k] = v0;
    }
  const radius = Math.max(15, (settings.minWalkway - 10) / 2); // cm
  const walk = (k: number) => (dt[k] / 3) * CELL >= radius;

  const entrance = doorPolys.find((d) => d.o.kind === 'entranceDoor') ?? doorPolys[0];
  if (!entrance) return out;
  const cellOf = (p: Vec2) => {
    const i = Math.floor((p.x - minX) / CELL), j = Math.floor((p.y - minY) / CELL);
    return i >= 0 && j >= 0 && i < W && j < H ? j * W + i : -1;
  };
  const seedC = openingGeometry(entrance.o, wallById.get(entrance.o.wallId)!).center;
  const seed = cellOf(seedC);
  const reached = new Uint8Array(W * H);
  if (seed < 0 || !walk(seed)) {
    out.push({ itemId: GLOBAL_ITEM, kind: 'walkway', severity: 'error', message: 'Die Wohnungstür ist zugestellt – dort bleibt kein ausreichender Laufweg.' });
    return out;
  }
  const queue = [seed];
  reached[seed] = 1;
  while (queue.length) {
    const k = queue.pop()!;
    const i = k % W, j = (k - i) / W;
    const nb = [i > 0 ? k - 1 : -1, i < W - 1 ? k + 1 : -1, j > 0 ? k - W : -1, j < H - 1 ? k + W : -1];
    for (const n of nb) if (n >= 0 && !reached[n] && walk(n)) { reached[n] = 1; queue.push(n); }
  }
  for (const d of doorPolys) {
    if (d === entrance) continue;
    const c = openingGeometry(d.o, wallById.get(d.o.wallId)!).center;
    const k = cellOf(c);
    let ok = false;
    // Suche im Umkreis der Türmitte (Wanddicke) nach erreichten Zellen
    const R = Math.ceil((wallById.get(d.o.wallId)!.thickness / 2 + 10) / CELL);
    const i0 = k % W, j0 = (k - i0) / W;
    for (let dj = -R; dj <= R && !ok; dj++) for (let di = -R; di <= R && !ok; di++) {
      const kk = (j0 + dj) * W + (i0 + di);
      if (kk >= 0 && kk < W * H && reached[kk]) ok = true;
    }
    if (!ok) {
      const names = (d.o.rooms ?? []).map((id) => apt.rooms.find((r) => r.id === id)?.name).filter(Boolean).join(' / ');
      out.push({ itemId: GLOBAL_ITEM, otherId: d.o.id, kind: 'walkway', severity: 'error', message: `Kein ausreichend breiter Laufweg (≥ ${round(radius * 2, 0)} cm) zur ${OPENING_LABEL[d.o.kind]} ${names ? `(${names})` : ''} – Möbel versperren den Weg.` });
    }
  }
  return out;
}
