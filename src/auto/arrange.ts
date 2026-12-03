import type { Apartment, FurnitureItem, ProjectSettings, Room, Vec2 } from '../model/types';
import { add, convexOverlapDepth, mul, norm, perp, pointInPolygon, polygonArea, rotate, sub, v } from '../geometry/geom';
import { footprintParts } from '../checks/footprint';
import { ceilingAt, isFloorCovering, roomAt, validate } from '../checks/validate';
import { wellbeing } from '../checks/score';

/**
 * „Automatisch einrichten“: probiert für die gewählten Möbel eines Raums tausende Anordnungen
 * (an Wänden entlang und frei im Raum) und gibt die besten Vorschläge nach Wohlfühl-Check zurück.
 * Reine Funktionen – läuft im Web Worker.
 */

export interface ArrangeInput {
  apt: Apartment;
  items: FurnitureItem[];
  settings: ProjectSettings;
  roomId: string;
  /** Möbel, die neu platziert werden dürfen (alle anderen bleiben, wo sie sind). */
  moveIds: string[];
  seed?: number;
  budgetMs?: number;
  count?: number;
}

export interface Proposal {
  items: FurnitureItem[];
  total: number;
  errors: number;
  warnings: number;
  categories: {
    key: string;
    emoji: string;
    title: string;
    score: number | null;
  }[];
  tried: number;
}

// Möbel, die sinnvoll nur mit dem Rücken zur Wand stehen
const WALL_ONLY = new Set(['sofa', 'cornerSofa', 'bed', 'wardrobe', 'dresser', 'shelf', 'lowboard', 'desk', 'studioDesk', 'keyboard', 'nightstand', 'catShelf', 'tv']);
// hängen an einem anderen Möbel (TV auf Lowboard, Stühle am Tisch)
const TABLES = new Set(['diningTable', 'roundTable', 'desk', 'studioDesk', 'balconyTable']);

interface Pose {
  x: number;
  y: number;
  rot: number;
}
interface Member {
  id: string;
  /** Lage relativ zum Basis-Möbel (lokal, ungedreht) */
  dx: number;
  dy: number;
  drot: number;
}
interface Group {
  base: FurnitureItem;
  members: Member[];
  area: number;
  cands: Pose[];
  orig: Pose;
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rotFor = (n: Vec2) => Math.round((Math.atan2(-n.x, n.y) * 180) / Math.PI + 360) % 360;

function placed(it: FurnitureItem, p: Pose): FurnitureItem {
  return { ...it, x: p.x, y: p.y, rotation: p.rot };
}

/** Lage aller Gruppen-Mitglieder für eine Basis-Pose. */
function groupItems(g: Group, p: Pose, byId: Map<string, FurnitureItem>): FurnitureItem[] {
  const out = [placed(g.base, p)];
  for (const m of g.members) {
    const it = byId.get(m.id)!;
    const o = rotate(v(m.dx, m.dy), p.rot);
    out.push({
      ...it,
      x: p.x + o.x,
      y: p.y + o.y,
      rotation: (p.rot + m.drot + 360) % 360,
    });
  }
  return out;
}

const parts = (items: FurnitureItem[]) => items.filter((i) => !isFloorCovering(i) && i.z < 100).flatMap((i) => footprintParts(i));

function overlaps(a: Vec2[][], b: Vec2[][]) {
  for (const p of a) for (const q of b) if (convexOverlapDepth(p, q) > 0.5) return true;
  return false;
}

function insideRoom(room: Room, items: FurnitureItem[]) {
  for (const it of items) {
    const tol = isFloorCovering(it) ? 3 : 1.5;
    for (const part of footprintParts(it)) for (const c of part) if (!pointInPolygon(c, room.polygon, tol)) return false;
  }
  return true;
}

function headroomOk(apt: Apartment, room: Room, items: FurnitureItem[]) {
  for (const it of items) {
    if (it.height + it.z < 120) continue;
    const need = Math.min(it.height + it.z, 230);
    for (const part of footprintParts(it)) for (const c of part) if (ceilingAt(apt, c, room) < need) return false;
  }
  return true;
}

/** Gruppen bilden: TV/Deko auf Möbeln und Stühle am Tisch wandern mit. */
const edgeDist = (it: FurnitureItem, b: FurnitureItem) => {
  const loc = rotate(sub(v(it.x, it.y), v(b.x, b.y)), -b.rotation);
  return Math.hypot(Math.max(0, Math.abs(loc.x) - b.width / 2), Math.max(0, Math.abs(loc.y) - b.depth / 2));
};
const RUG_PREF = ['diningTable', 'roundTable', 'sofa', 'cornerSofa', 'bed', 'armchair', 'desk'];

function buildGroups(items: FurnitureItem[], moveIds: Set<string>, rugs: FurnitureItem[]): FurnitureItem[][] {
  const solid = items.filter((i) => moveIds.has(i.id) && !i.locked && !isFloorCovering(i));
  const parent = new Map<string, string>();
  // Teppich wandert mit dem Möbel, das auf ihm steht (Couchtisch vor Sofa vor Bett …)
  for (const rug of rugs) {
    const on = solid.filter((b) => footprintParts(rug).some((p) => pointInPolygon(v(b.x, b.y), p, 0)));
    on.sort((a, b) => (RUG_PREF.indexOf(a.symbol) + 99) % 99 - ((RUG_PREF.indexOf(b.symbol) + 99) % 99));
    if (on[0]) parent.set(rug.id, on[0].id);
  }
  const moving = [...solid, ...rugs.filter((r) => parent.has(r.id))];
  for (const it of solid) {
    let best: FurnitureItem | null = null;
    if (it.z > 20) {
      // steht auf etwas
      for (const b of solid) {
        if (b === it || b.z > 5 || it.z < b.height - 8) continue;
        if (footprintParts(b).some((p) => pointInPolygon(v(it.x, it.y), p, 2))) best = b;
      }
    } else if (it.symbol === 'chair' || it.symbol === 'officeChair' || it.symbol === 'nightstand') {
      // Stühle bleiben am Tisch, Nachttische am Bett
      let bd = it.symbol === 'nightstand' ? 40 : 70;
      for (const b of solid) {
        if (it.symbol === 'nightstand' ? b.symbol !== 'bed' : !TABLES.has(b.symbol)) continue;
        // neu hinzugefügte Möbel liegen oft übereinander → nur echte Nachbarn koppeln
        if (Math.hypot(it.x - b.x, it.y - b.y) < 15 || (it.symbol === 'nightstand' && overlaps(footprintParts(it), footprintParts(b)))) continue;
        const d = edgeDist(it, b);
        if (d < bd) {
          bd = d;
          best = b;
        }
      }
    }
    if (best) parent.set(it.id, best.id);
  }
  const groups = new Map<string, FurnitureItem[]>();
  for (const it of moving) {
    let root = it.id;
    for (let k = 0; k < 4 && parent.has(root); k++) root = parent.get(root)!;
    const list = groups.get(root) ?? [];
    if (root === it.id) list.unshift(it);
    else list.push(it);
    groups.set(root, list);
  }
  return [...groups.values()];
}

/** Kandidaten-Posen: Rücken an jeder Raumkante entlang, für freie Möbel zusätzlich ein Raster. */
function candidates(room: Room, base: FurnitureItem, free: boolean): Pose[] {
  const out: Pose[] = [];
  const poly = room.polygon;
  const step = 15;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < base.width + 2) continue;
    const dir = norm(sub(b, a));
    let n = perp(dir);
    const mid = add(mul(add(a, b), 0.5), mul(n, 3));
    if (!pointInPolygon(mid, poly, 0)) n = mul(n, -1);
    const rot = rotFor(n);
    const hw = base.width / 2 + 1;
    const ts: number[] = [];
    for (let t = hw; t <= L - hw; t += step) ts.push(t);
    ts.push(L - hw);
    for (const t of ts) {
      const p = add(add(a, mul(dir, t)), mul(n, base.depth / 2 + 1));
      out.push({ x: Math.round(p.x), y: Math.round(p.y), rot });
    }
  }
  if (free) {
    const xs = poly.map((p) => p.x);
    const ys = poly.map((p) => p.y);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const x1 = Math.max(...xs);
    const y1 = Math.max(...ys);
    const g = 20;
    for (let x = x0 + g / 2; x < x1; x += g) for (let y = y0 + g / 2; y < y1; y += g) for (const rot of [0, 90, 180, 270]) out.push({ x: Math.round(x), y: Math.round(y), rot });
  }
  return out;
}

export function arrange(input: ArrangeInput, onProgress?: (p: number) => void): Proposal[] {
  const { apt, settings } = input;
  const room = apt.rooms.find((r) => r.id === input.roomId);
  if (!room) return [];
  const rnd = mulberry32(input.seed ?? 12345);
  const budget = input.budgetMs ?? 4000;
  const t0 = Date.now();
  const byId = new Map(input.items.map((i) => [i.id, i]));
  const moveSet = new Set(input.moveIds);

  // Möbel dieses Raums (für die schnelle Bewertung reicht der Raum)
  const inRoom = (it: FurnitureItem) => (it.roomId ?? roomAt(apt.rooms, v(it.x, it.y))?.id) === room.id;
  const rugs = input.items.filter((i) => isFloorCovering(i) && !i.locked && inRoom(i));
  const groupsRaw = buildGroups(input.items, moveSet, rugs);
  const groupIds = new Set(groupsRaw.flat().map((i) => i.id));
  const fixed = input.items.filter((i) => !groupIds.has(i.id));
  const fixedRoom = fixed.filter(inRoom);
  const fixedParts = [...parts(fixedRoom), ...apt.fixtures.filter((f) => f.solid && f.roomId === room.id && f.z < 100).flatMap((f) => footprintParts(f))];

  const groups: Group[] = groupsRaw.map((list) => {
    const base = list[0];
    const members = list.slice(1).map((m) => {
      const o = rotate(sub(v(m.x, m.y), v(base.x, base.y)), -base.rotation);
      return {
        id: m.id,
        dx: o.x,
        dy: o.y,
        drot: (m.rotation - base.rotation + 360) % 360,
      };
    });
    const g: Group = {
      base,
      members,
      area: list.reduce((a, i) => a + i.width * i.depth, 0),
      cands: [],
      orig: { x: base.x, y: base.y, rot: base.rotation },
    };
    // Kandidaten filtern: im Raum, genug Kopfhöhe, keine Kollision mit festen Möbeln/Einbauten
    const free = !WALL_ONLY.has(base.symbol);
    g.cands = candidates(room, base, free).filter((p) => {
      const its = groupItems(g, p, byId);
      return insideRoom(room, its) && headroomOk(apt, room, its) && !overlaps(parts(its), fixedParts);
    });
    return g;
  });
  groups.sort((a, b) => b.area - a.area);

  let tried = 0;
  const evalItems = (poses: (Pose | null)[]) => {
    const its = [...fixedRoom];
    groups.forEach((g, i) => {
      const p = poses[i];
      if (p) its.push(...groupItems(g, p, byId));
    });
    tried++;
    const res = validate(apt, its, settings, { walkability: false });
    const wb = wellbeing(apt, its, res);
    let errors = 0;
    let warnings = 0;
    for (const is of res.issues) {
      if (is.severity === 'error') errors++;
      else if (is.severity === 'warning') warnings++;
    }
    return {
      cost: errors * 400 + warnings * 30 - wb.total * 8,
      errors,
      warnings,
      total: wb.total,
    };
  };
  const collides = (poses: (Pose | null)[], gi: number, p: Pose) => {
    const mine = parts(groupItems(groups[gi], p, byId));
    for (let j = 0; j < groups.length; j++) {
      const q = poses[j];
      if (j === gi || !q) continue;
      if (overlaps(mine, parts(groupItems(groups[j], q, byId)))) return true;
    }
    return false;
  };
  const pickFeasible = (poses: (Pose | null)[], gi: number, k: number): Pose[] => {
    const c = groups[gi].cands;
    const out: Pose[] = [];
    for (let tries = 0; tries < k * 6 && out.length < k && c.length; tries++) {
      const p = c[Math.floor(rnd() * c.length)];
      if (!collides(poses, gi, p)) out.push(p);
    }
    return out;
  };

  const solutions: { poses: (Pose | null)[]; cost: number }[] = [];
  const restarts = Math.max(3, (input.count ?? 3) * 2);
  for (let r = 0; r < restarts; r++) {
    const deadline = t0 + (budget * (r + 1)) / restarts;
    // 1) gierig aufbauen
    const poses: (Pose | null)[] = groups.map(() => null);
    // erster Durchlauf startet von der jetzigen Einrichtung → mindestens eine behutsame Verbesserung
    if (r === 0) groups.forEach((g, gi) => (poses[gi] = g.orig));
    for (let gi = 0; gi < groups.length && r > 0; gi++) {
      const opts = pickFeasible(poses, gi, 14);
      let best: Pose | null = null;
      const scored: { p: Pose; c: number }[] = [];
      for (const p of opts) {
        poses[gi] = p;
        scored.push({ p, c: evalItems(poses).cost });
      }
      scored.sort((a, b) => a.c - b.c);
      if (scored.length) {
        // etwas Zufall für unterschiedliche Vorschläge
        const pick = scored[Math.min(scored.length - 1, Math.floor(rnd() * rnd() * 3))];
        best = pick.p;
      }
      poses[gi] = best ?? (collides(poses, gi, groups[gi].orig) ? null : groups[gi].orig);
    }
    // fehlende Gruppen (kein Platz) bleiben am alten Ort
    for (let gi = 0; gi < groups.length; gi++) if (!poses[gi]) poses[gi] = groups[gi].orig;
    // 2) verbessern: einzelne Möbel umsetzen oder zwei tauschen
    let cur = evalItems(poses).cost;
    let temp = 60;
    while (Date.now() < deadline) {
      const gi = Math.floor(rnd() * groups.length);
      const old = poses[gi];
      let next: Pose | null = null;
      if (rnd() < 0.35 && old) {
        // kleiner Schritt entlang der aktuellen Wand / Drehung
        const c = groups[gi].cands.filter((p) => Math.abs(p.x - old.x) + Math.abs(p.y - old.y) < 50 && !(p.x === old.x && p.y === old.y && p.rot === old.rot));
        if (c.length) next = c[Math.floor(rnd() * c.length)];
        if (next && collides(poses, gi, next)) next = null;
      } else next = pickFeasible(poses, gi, 1)[0] ?? null;
      if (!next) continue;
      poses[gi] = next;
      const c = evalItems(poses).cost;
      if (c <= cur || rnd() < Math.exp((cur - c) / temp)) cur = c;
      else poses[gi] = old;
      temp = Math.max(4, temp * 0.985);
    }
    solutions.push({ poses: poses.slice(), cost: cur });
    onProgress?.((r + 1) / restarts);
  }

  // 3) Finalisten mit vollständiger Prüfung (inkl. Begehbarkeit der ganzen Wohnung) bewerten
  const key = (s: { poses: (Pose | null)[] }) => s.poses.map((p) => (p ? `${Math.round(p.x / 30)},${Math.round(p.y / 30)},${p.rot}` : '-')).join('|');
  // die jetzige Einrichtung ist kein „Vorschlag“
  const seen = new Set<string>([key({ poses: groups.map((g) => g.orig) })]);
  const out: Proposal[] = [];
  for (const s of solutions.sort((a, b) => a.cost - b.cost)) {
    const k = key(s);
    if (seen.has(k)) continue;
    seen.add(k);
    const moved = new Map<string, FurnitureItem>();
    groups.forEach((g, i) => {
      for (const it of groupItems(g, s.poses[i]!, byId)) moved.set(it.id, { ...it, roomId: room.id });
    });
    const items = input.items.map((i) => moved.get(i.id) ?? i);
    const res = validate(apt, items, settings, { walkability: true });
    const wb = wellbeing(apt, items, res);
    out.push({
      items,
      total: wb.total,
      errors: res.issues.filter((i) => i.severity === 'error').length,
      warnings: res.issues.filter((i) => i.severity === 'warning').length,
      categories: wb.categories.map((c) => ({
        key: c.key,
        emoji: c.emoji,
        title: c.title,
        score: c.score,
      })),
      tried,
    });
  }
  out.sort((a, b) => a.errors - b.errors || b.total - a.total || a.warnings - b.warnings);
  // fehlerhafte Vorschläge nur, wenn es keine fehlerfreien gibt
  const clean = out.filter((p) => p.errors === 0);
  return (clean.length ? clean : out).slice(0, input.count ?? 3);
}

/** Möbel, die im Raum stehen und umgestellt werden können. */
export function movableInRoom(apt: Apartment, items: FurnitureItem[], roomId: string): FurnitureItem[] {
  return items.filter((it) => !it.locked && !isFloorCovering(it) && (it.roomId ?? roomAt(apt.rooms, v(it.x, it.y))?.id) === roomId);
}

export const roomAreaM2 = (r: Room) => polygonArea(r.polygon) / 10000;
