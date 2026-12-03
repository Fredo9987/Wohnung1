import type { Apartment, FurnitureItem, Opening, Room, Vec2 } from '../model/types';
import { add, dist, distPointSegment, dot, mul, norm, openingGeometry, pointInPolygon, polygonArea, rotate, sub, v, wallSegmentPolygon, wallSolidIntervals } from '../geometry/geom';
import { footprintParts } from './footprint';
import { ceilingAt, isFloorCovering, roomAt, type ValidationResult } from './validate';

/**
 * Wohlfühl-Check: bewertet eine Einrichtung nach gängigen Einrichtungsregeln
 * (Laufwege, Licht, Fernsehen, Schlafen, Arbeiten) und Feng-Shui-Grundsätzen.
 * Jede Regel liefert einen Befund ok / warn / bad mit verständlichem Text.
 */
export type Grade = 'ok' | 'warn' | 'bad';
export interface Finding {
  grade: Grade;
  text: string;
  itemId?: string;
}
export interface Category {
  key: string;
  emoji: string;
  title: string;
  score: number | null; // 0–10
  findings: Finding[];
}
export interface WellbeingResult {
  total: number; // 0–100
  label: string;
  categories: Category[];
}

const deg = (r: number) => (r * 180) / Math.PI;
const angleBetween = (a: Vec2, b: Vec2) => deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))));
const front = (it: FurnitureItem) => rotate(v(0, 1), it.rotation);
const center = (it: { x: number; y: number }) => v(it.x, it.y);

/** Himmelsrichtung einer Plan-Richtung (northDeg = Lage von Norden im Plan, im Uhrzeigersinn ab „oben“). */
export function compass(dir: Vec2, northDeg = 0): string {
  const a = (deg(Math.atan2(dir.x, -dir.y)) - northDeg + 720) % 360;
  return ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'][Math.round(a / 45) % 8];
}
const sunny = (c: string) => c.startsWith('Süd') || c === 'West' || c === 'Südwest';

interface WinInfo {
  o: Opening;
  c: Vec2;
  out: Vec2; // Richtung nach draußen
  name: string;
}

function roomWindows(apt: Apartment, room: Room): WinInfo[] {
  const out: WinInfo[] = [];
  for (const o of apt.openings) {
    if (!(o.kind === 'window' || o.kind === 'balconyDoor' || o.kind === 'roofWindow')) continue;
    if (!(o.rooms ?? []).includes(room.id)) continue;
    const w = apt.walls.find((x) => x.id === o.wallId);
    if (!w) continue;
    const g = openingGeometry(o, w);
    const dirOut = mul(g.swingN, -1);
    const c = compass(dirOut, apt.northDeg ?? 0);
    out.push({ o, c: g.center, out: dirOut, name: `${o.kind === 'balconyDoor' ? 'Balkontür' : o.kind === 'roofWindow' ? 'Dachfenster' : 'Fenster'} (${c})` });
  }
  return out;
}

function roomDoors(apt: Apartment, room: Room): Vec2[] {
  return apt.openings
    .filter((o) => (o.kind === 'door' || o.kind === 'entranceDoor') && (o.rooms ?? []).includes(room.id))
    .map((o) => openingGeometry(o, apt.walls.find((w) => w.id === o.wallId)!).center);
}

function wallDistance(room: Room, p: Vec2): number {
  let d = Infinity;
  room.polygon.forEach((a, i) => (d = Math.min(d, distPointSegment(p, a, room.polygon[(i + 1) % room.polygon.length]))));
  return d;
}

const isSeat = (it: FurnitureItem) => it.symbol === 'sofa' || it.symbol === 'cornerSofa' || it.symbol === 'armchair';
const isDiningTable = (it: FurnitureItem) => (it.symbol === 'diningTable' || it.symbol === 'roundTable') && it.height >= 65;

function cat(key: string, emoji: string, title: string, findings: Finding[]): Category {
  const pts = findings.map((f) => (f.grade === 'ok' ? 1 : f.grade === 'warn' ? 0.5 : 0));
  return { key, emoji, title, findings, score: pts.length ? Math.round((pts.reduce((a: number, b: number) => a + b, 0) / pts.length) * 100) / 10 : null };
}

/** Breiter Hauptweg (Raster, 5 cm): Gibt es einen Weg der Breite width zwischen zwei Öffnungen? */
export function routeWidthOk(apt: Apartment, items: FurnitureItem[], fromId: string, toId: string, width: number): boolean {
  const CELL = 5;
  const pts = apt.rooms.flatMap((r) => r.polygon);
  const minX = Math.min(...pts.map((p) => p.x)) - 20;
  const minY = Math.min(...pts.map((p) => p.y)) - 20;
  const W = Math.ceil((Math.max(...pts.map((p) => p.x)) + 20 - minX) / CELL);
  const H = Math.ceil((Math.max(...pts.map((p) => p.y)) + 20 - minY) / CELL);
  const free = new Uint8Array(W * H);
  const cellC = (i: number, j: number) => v(minX + (i + 0.5) * CELL, minY + (j + 0.5) * CELL);
  const fill = (poly: Vec2[], val: number) => {
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - minX) / CELL)), i1 = Math.min(W - 1, Math.ceil((Math.max(...xs) - minX) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(...ys) - minY) / CELL)), j1 = Math.min(H - 1, Math.ceil((Math.max(...ys) - minY) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (pointInPolygon(cellC(i, j), poly, 0)) free[j * W + i] = val;
  };
  for (const r of apt.rooms) fill(r.polygon, 1);
  for (const w of apt.walls) for (const [a, b] of wallSolidIntervals(w, apt.openings, true)) fill(wallSegmentPolygon(w, a, b), 0);
  const opPoly = (id: string) => {
    const o = apt.openings.find((x) => x.id === id);
    const w = o && apt.walls.find((x) => x.id === o.wallId);
    return o && w ? openingGeometry(o, w) : null;
  };
  for (const o of apt.openings) if (o.kind !== 'window' && o.kind !== 'roofWindow') {
    const g = opPoly(o.id);
    if (g) fill(g.polygon, 1);
  }
  for (const it of items) if (!isFloorCovering(it) && it.z <= 40) footprintParts(it).forEach((p) => fill(p, 0));
  for (const f of apt.fixtures) if (f.solid && f.z <= 40) footprintParts(f).forEach((p) => fill(p, 0));
  // Abstandstransformation (Chamfer 3-4)
  const dt = new Float64Array(W * H);
  for (let k = 0; k < W * H; k++) dt[k] = free[k] ? 1e9 : 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (!dt[k]) continue;
    let m = dt[k];
    if (i > 0) m = Math.min(m, dt[k - 1] + 3);
    if (j > 0) m = Math.min(m, dt[k - W] + 3, i > 0 ? dt[k - W - 1] + 4 : 1e9, i < W - 1 ? dt[k - W + 1] + 4 : 1e9);
    dt[k] = m;
  }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
    const k = j * W + i;
    if (!dt[k]) continue;
    let m = dt[k];
    if (i < W - 1) m = Math.min(m, dt[k + 1] + 3);
    if (j < H - 1) m = Math.min(m, dt[k + W] + 3, i < W - 1 ? dt[k + W + 1] + 4 : 1e9, i > 0 ? dt[k + W - 1] + 4 : 1e9);
    dt[k] = m;
  }
  const r = width / 2 - CELL / 2;
  const ok = (k: number) => (dt[k] / 3) * CELL >= r;
  const cellOf = (p: Vec2) => Math.floor((p.y - minY) / CELL) * W + Math.floor((p.x - minX) / CELL);
  const near = (p: Vec2, R: number) => {
    const res: number[] = [];
    const c0 = cellOf(p);
    const i0 = c0 % W, j0 = (c0 - i0) / W;
    const n = Math.ceil(R / CELL);
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      const k = (j0 + dj) * W + i0 + di;
      if (k >= 0 && k < W * H && ok(k)) res.push(k);
    }
    return res;
  };
  const a = opPoly(fromId), b = opPoly(toId);
  if (!a || !b) return true;
  const start = near(a.center, 60);
  const goal = new Set(near(b.center, 60));
  const seen = new Uint8Array(W * H);
  const q = [...start];
  start.forEach((k) => (seen[k] = 1));
  while (q.length) {
    const k = q.pop()!;
    if (goal.has(k)) return true;
    const i = k % W;
    for (const n of [i > 0 ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) if (n >= 0 && n < W * H && !seen[n] && ok(n)) { seen[n] = 1; q.push(n); }
  }
  return false;
}

export function wellbeing(apt: Apartment, items: FurnitureItem[], v0: ValidationResult): WellbeingResult {
  const roomOf = (it: FurnitureItem) => roomAt(apt.rooms, center(it));
  const sev = (it: FurnitureItem, kinds: string[]) => (v0.byItem.get(it.id) ?? []).filter((i) => kinds.includes(i.kind));

  // ---------------------------------------------------------------- Platz & Laufwege
  const flow: Finding[] = [];
  const global = v0.issues.filter((i) => i.itemId === 'global');
  if (global.length) global.forEach((g) => flow.push({ grade: 'bad', text: g.message }));
  else flow.push({ grade: 'ok', text: 'Alle Türen sind von der Wohnungstür aus bequem erreichbar.' });
  const walk = v0.issues.filter((i) => i.kind === 'walkway' && i.itemId !== 'global');
  const seenPairs = new Set<string>();
  for (const w of walk) {
    const key = [w.itemId, w.otherId].sort().join('|');
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    flow.push({ grade: 'warn', text: w.message, itemId: w.itemId });
  }
  for (const c of v0.issues.filter((i) => i.kind === 'clearance')) flow.push({ grade: c.severity === 'warning' ? 'bad' : 'warn', text: c.message, itemId: c.itemId });
  const living = apt.rooms.find((r) => r.type === 'living');
  const livingDoor = living && apt.openings.find((o) => o.kind === 'door' && (o.rooms ?? []).includes(living.id));
  const balconyDoor = apt.openings.find((o) => o.kind === 'balconyDoor');
  if (livingDoor && balconyDoor) {
    if (routeWidthOk(apt, items, livingDoor.id, balconyDoor.id, 90)) flow.push({ grade: 'ok', text: 'Hauptweg Tür → Balkon ist mindestens 90 cm breit.' });
    else if (routeWidthOk(apt, items, livingDoor.id, balconyDoor.id, 60)) flow.push({ grade: 'warn', text: 'Weg Tür → Balkon nur 60–90 cm breit (Hauptwege besser ≥ 90 cm).' });
    else flow.push({ grade: 'bad', text: 'Kein 60 cm breiter Weg von der Tür zum Balkon.' });
  }
  for (const r of apt.rooms.filter((x) => ['living', 'bedroom', 'office'].includes(x.type))) {
    const area = polygonArea(r.polygon);
    const used = items.filter((it) => !isFloorCovering(it) && it.z < 100 && roomOf(it)?.id === r.id).reduce((a, it) => a + it.width * it.depth, 0);
    const freeShare = 1 - used / area;
    const pct = Math.round(freeShare * 100);
    flow.push({ grade: freeShare >= 0.45 ? 'ok' : freeShare >= 0.33 ? 'warn' : 'bad', text: `${r.name}: ${pct} % freie Bodenfläche${freeShare >= 0.45 ? ' – luftig' : freeShare >= 0.33 ? ' – gut genutzt, aber voll' : ' – wirkt zugestellt'}.` });
  }

  // ---------------------------------------------------------------- Dachschrägen
  const slope: Finding[] = [];
  for (const it of items) {
    const s = sev(it, ['slope']);
    if (s.length) slope.push({ grade: 'bad', text: s[0].message, itemId: it.id });
  }
  for (const it of items) {
    if (isFloorCovering(it)) continue;
    const minC = Math.min(...footprintParts(it).flat().map((p) => ceilingAt(apt, p)));
    if (minC < 200 && it.z + it.height < minC - 5 && !sev(it, ['slope']).length) slope.push({ grade: 'ok', text: `${it.name} nutzt die Schräge sinnvoll (${Math.round(it.z + it.height)} cm hoch, dort ${Math.round(minC)} cm frei).`, itemId: it.id });
  }
  const unsure = v0.issues.filter((i) => i.kind === 'slopeUncertain' && i.severity === 'warning');
  for (const u of unsure) slope.push({ grade: 'warn', text: u.message, itemId: u.itemId });
  if (!slope.length) slope.push({ grade: 'ok', text: 'Keine Möbel kollidieren mit Dachschrägen.' });

  // ---------------------------------------------------------------- Licht, Fenster & Heizung
  const light: Finding[] = [];
  for (const it of items) {
    for (const s of sev(it, ['window', 'radiator', 'balconyDoor'])) light.push({ grade: s.kind === 'balconyDoor' || s.severity === 'error' ? 'bad' : 'warn', text: s.message, itemId: it.id });
  }
  if (!light.length) light.push({ grade: 'ok', text: 'Fenster, Balkontür und Heizkörper sind frei.' });
  const plants = items.filter((i) => i.symbol === 'plant');
  light.push(plants.length >= 2 ? { grade: 'ok', text: `${plants.length} Pflanzen – gut für Luft und Atmosphäre.` } : plants.length === 1 ? { grade: 'warn', text: 'Nur eine Pflanze – zwei bis drei bringen mehr Leben in die Wohnung.' } : { grade: 'warn', text: 'Keine Pflanzen – Grün verbessert Luft und Wohlgefühl.' });
  if (living) {
    const lamps = items.filter((i) => i.symbol === 'floorLamp' && roomOf(i)?.id === living.id);
    light.push(lamps.length ? { grade: 'ok', text: 'Zusätzliches warmes Licht im Wohnzimmer (Steh-/Leselampe).' } : { grade: 'warn', text: 'Im Wohnzimmer fehlt eine Steh- oder Leselampe für gemütliches Abendlicht.' });
  }

  // ---------------------------------------------------------------- Fernsehen
  const tv: Finding[] = [];
  for (const t of items.filter((i) => i.symbol === 'tv')) {
    const room = roomOf(t);
    if (!room) continue;
    const tf = front(t);
    const seats = items.filter((s) => isSeat(s) && roomOf(s)?.id === room.id);
    let best: { s: FurnitureItem; d: number } | null = null;
    for (const s of seats) {
      const toTv = sub(center(t), center(s));
      if (angleBetween(front(s), toTv) < 55 && angleBetween(tf, mul(toTv, -1)) < 55) {
        const d = dist(center(t), center(s));
        if (!best || d < best.d) best = { s, d };
      }
    }
    const named = t.name.match(/(\d{2,3})\s*(?:″|"|Zoll)/);
    const diagIn = named ? Number(named[1]) : t.width / 0.8716 / 2.54;
    if (!best) {
      tv.push({ grade: 'bad', text: `${t.name}: Kein Sofa/Sessel schaut direkt auf den Fernseher.`, itemId: t.id });
      continue;
    }
    tv.push({ grade: 'ok', text: `${best.s.name} schaut direkt auf den ${t.name}.`, itemId: t.id });
    const ratio = best.d / (diagIn * 2.54);
    const idealIn = Math.round(best.d / 2.54 / 1.6);
    if (ratio > 2.6) tv.push({ grade: 'warn', text: `Abstand ${(best.d / 100).toFixed(1).replace('.', ',')} m – für ${Math.round(diagIn)}″ eher weit. Ideal wären ca. ${idealIn}″.`, itemId: t.id });
    else if (ratio < 1.1) tv.push({ grade: 'warn', text: `Abstand ${(best.d / 100).toFixed(1).replace('.', ',')} m – für ${Math.round(diagIn)}″ sehr nah.`, itemId: t.id });
    else tv.push({ grade: 'ok', text: `Sitzabstand ${(best.d / 100).toFixed(1).replace('.', ',')} m passt zu ${Math.round(diagIn)}″ (ideal ca. 1,2–2,5 × Bilddiagonale).`, itemId: t.id });
    // Fenster aus Sicht des Zuschauers
    const view = norm(sub(center(t), center(best.s)));
    for (const w of roomWindows(apt, room)) {
      const toWin = sub(w.c, center(best.s));
      const a = angleBetween(view, toWin);
      const sun = sunny(w.name.match(/\((.*)\)/)?.[1] ?? '');
      if (a < 40) tv.push({ grade: sun ? 'warn' : 'ok', text: `${w.name} liegt im Blickfeld neben/hinter dem Fernseher – kein Spiegeln, aber Gegenlicht${sun ? ': Plissee oder Vorhang einplanen' : ''}.`, itemId: t.id });
      else if (a > 130) tv.push({ grade: sun ? 'bad' : 'warn', text: `${w.name} liegt im Rücken der Zuschauer – Sonne spiegelt sich im Bildschirm.`, itemId: t.id });
      else tv.push({ grade: 'ok', text: `${w.name} seitlich zum Fernseher – ideal.`, itemId: t.id });
    }
  }
  if (!items.some((i) => i.symbol === 'tv')) tv.push({ grade: 'warn', text: 'Kein Fernseher geplant.' });

  // ---------------------------------------------------------------- Schlafen
  const sleep: Finding[] = [];
  for (const b of items.filter((i) => i.symbol === 'bed')) {
    const room = roomOf(b);
    if (!room) continue;
    const f = front(b);
    const head = add(center(b), mul(f, -b.depth / 2));
    sleep.push(wallDistance(room, head) <= 12 ? { grade: 'ok', text: 'Kopfteil an einer festen Wand – gibt Geborgenheit (Feng Shui).', itemId: b.id } : { grade: 'warn', text: 'Kopfteil steht frei im Raum – an einer Wand schläft man ruhiger.', itemId: b.id });
    const hc = ceilingAt(apt, head, room);
    sleep.push(hc >= 200 ? { grade: 'ok', text: 'Am Kopfende volle Raumhöhe – kein Kopfstoßen beim Aufsetzen.', itemId: b.id } : hc >= 150 ? { grade: 'warn', text: `Kopfende unter der Schräge (${Math.round(hc)} cm) – beim Aufsetzen aufpassen.`, itemId: b.id } : { grade: 'bad', text: `Kopfende unter niedriger Schräge (${Math.round(hc)} cm).`, itemId: b.id });
    for (const d of roomDoors(apt, room)) {
      const loc = rotate(sub(d, center(b)), -b.rotation);
      if (Math.abs(loc.x) < b.width / 2 && loc.y > b.depth / 2) sleep.push({ grade: 'bad', text: 'Fußende zeigt direkt auf die Tür („Sargposition“ im Feng Shui).', itemId: b.id });
      else if (angleBetween(f, sub(d, head)) <= 110) sleep.push({ grade: 'ok', text: 'Tür ist vom Bett aus im Blick, aber nicht in einer Linie – Feng-Shui-„Kommandoposition“.', itemId: b.id });
      else sleep.push({ grade: 'warn', text: 'Tür liegt hinter dem Kopf – vom Bett aus nicht im Blick.', itemId: b.id });
    }
    const winBehind = roomWindows(apt, room).some((w) => dist(w.c, head) < 70);
    if (winBehind) sleep.push({ grade: 'warn', text: 'Fenster direkt hinter dem Kopf – Zugluft und Licht am Morgen.', itemId: b.id });
    const cl = sev(b, ['clearance']);
    sleep.push(cl.some((c) => c.severity === 'warning') ? { grade: 'bad', text: cl[0].message, itemId: b.id } : { grade: 'ok', text: 'Bett ist von der Seite gut zugänglich.', itemId: b.id });
  }
  if (!items.some((i) => i.symbol === 'bed')) sleep.push({ grade: 'bad', text: 'Kein Bett geplant.' });

  // ---------------------------------------------------------------- Arbeiten
  const work: Finding[] = [];
  const desks = items.filter((i) => i.symbol === 'desk' || i.symbol === 'studioDesk');
  for (const d of desks) {
    const room = roomOf(d);
    if (!room) continue;
    const look = mul(front(d), -1);
    const seat = add(center(d), mul(front(d), d.depth / 2 + 35));
    const wins = roomWindows(apt, room).filter((w) => w.o.kind !== 'roofWindow');
    if (wins.length) {
      const w = wins.reduce((a, b) => (dist(a.c, seat) < dist(b.c, seat) ? a : b));
      const a = angleBetween(look, sub(w.c, seat));
      work.push(a < 45 ? { grade: 'warn', text: `${d.name}: Blick direkt ins Fenster – schöne Aussicht, aber Gegenlicht auf den Bildschirm.`, itemId: d.id } : a > 135 ? { grade: 'bad', text: `${d.name}: Fenster im Rücken – spiegelt im Bildschirm.`, itemId: d.id } : { grade: 'ok', text: `${d.name}: Tageslicht kommt von der Seite – ideal für Bildschirmarbeit.`, itemId: d.id });
    }
    const doors = roomDoors(apt, room);
    if (doors.length) {
      const a = angleBetween(look, sub(doors[0], seat));
      work.push(a <= 100 ? { grade: 'ok', text: `${d.name}: Tür im Blick (Feng Shui: Kommandoposition).`, itemId: d.id } : { grade: 'warn', text: `${d.name}: Rücken zur Tür – im Feng Shui unruhig; ein Spiegel kann helfen.`, itemId: d.id });
    }
  }
  work.push(desks.length >= 2 ? { grade: 'ok', text: `${desks.length} Arbeitsplätze – für zwei Personen ideal.` } : desks.length === 1 ? { grade: 'warn', text: 'Nur ein Arbeitsplatz für zwei Personen.' } : { grade: 'bad', text: 'Kein Schreibtisch geplant.' });

  // ---------------------------------------------------------------- Wohlfühlen & Feng Shui
  const fs: Finding[] = [];
  for (const s of items.filter(isSeat)) {
    const room = roomOf(s);
    if (!room || room.type !== 'living') continue;
    const back = add(center(s), mul(front(s), -s.depth / 2));
    fs.push(wallDistance(room, back) <= 20 ? { grade: 'ok', text: `${s.name}: Rücken an der Wand – geborgen und entspannt.`, itemId: s.id } : { grade: 'warn', text: `${s.name} steht frei – ein Sideboard dahinter gibt Halt.`, itemId: s.id });
    const doors = roomDoors(apt, room);
    if (doors.length) {
      const a = angleBetween(front(s), sub(doors[0], center(s)));
      fs.push(a <= 110 ? { grade: 'ok', text: `${s.name}: Tür ist im Blick (man sieht, wer hereinkommt).`, itemId: s.id } : { grade: 'warn', text: `${s.name}: Tür liegt im Rücken – im Feng Shui weniger entspannend.`, itemId: s.id });
    }
  }
  const tables = items.filter(isDiningTable);
  const seatsAtTable = items.filter((c) => (c.symbol === 'chair' || c.symbol === 'officeChair') && tables.some((t) => dist(center(c), center(t)) < Math.max(t.width, t.depth) / 2 + 45) && roomOf(c)?.type !== 'balcony' && roomOf(c)?.type !== 'office').length;
  const indoorTable = tables.some((t) => roomOf(t)?.type === 'living' || roomOf(t)?.type === 'kitchen');
  fs.push(indoorTable && seatsAtTable >= 2 ? { grade: 'ok', text: `Esstisch drinnen mit ${seatsAtTable} Plätzen – gemeinsames Essen am Tisch.` } : items.some((i) => i.catalogId === 'coffee-lift') ? { grade: 'warn', text: 'Kein Esstisch drinnen – gegessen wird am Lift-Couchtisch oder auf dem Balkon.' } : { grade: 'warn', text: 'Kein Esstisch drinnen.' });
  const flur = apt.rooms.find((r) => r.type === 'hall');
  const entrance = apt.openings.find((o) => o.kind === 'entranceDoor');
  if (flur && entrance) {
    const ec = openingGeometry(entrance, apt.walls.find((w) => w.id === entrance.wallId)!).center;
    const crowded = items.filter((it) => !isFloorCovering(it) && roomOf(it)?.id === flur.id && dist(center(it), ec) < 100);
    fs.push(crowded.length ? { grade: 'warn', text: 'Direkt hinter der Wohnungstür steht etwas – der Eingang wirkt eng (Feng Shui: Energie kann nicht einfließen).' } : { grade: 'ok', text: 'Eingangsbereich ist frei – einladender erster Eindruck.' });
  }
  const rugs = items.filter((i) => i.symbol === 'rug' || i.symbol === 'roundRug');
  fs.push(rugs.length ? { grade: 'ok', text: 'Teppich schafft eine warme, ruhige Zone.' } : { grade: 'warn', text: 'Ein Teppich im Wohnzimmer macht es wohnlicher und leiser.' });

  // ---------------------------------------------------------------- Alltag & Stauraum
  const daily: Finding[] = [];
  const wardrobeW = items.filter((i) => i.symbol === 'wardrobe' && i.height >= 150).reduce((a, i) => a + i.width, 0);
  daily.push(wardrobeW >= 200 ? { grade: 'ok', text: `${(wardrobeW / 100).toFixed(1).replace('.', ',')} m Schrankfront – genug Kleiderstauraum für zwei.` } : wardrobeW >= 130 ? { grade: 'warn', text: `Nur ${(wardrobeW / 100).toFixed(1).replace('.', ',')} m Schrankfront für zwei Personen – Keller/Kniestock mitnutzen.` } : { grade: 'bad', text: 'Sehr wenig Kleiderstauraum.' });
  daily.push(items.some((i) => i.catalogId === 'espresso-station') ? { grade: 'ok', text: 'Kaffeestation mit Siebträger hat einen festen Platz.' } : { grade: 'warn', text: 'Siebträger + Mühle haben noch keinen Platz (geplant: Flur).' });
  daily.push(items.some((i) => i.catalogId === 'sofa-bed' || (i.symbol === 'bed' && roomOf(i)?.type !== 'bedroom')) ? { grade: 'ok', text: 'Schlafplatz für Gäste vorhanden.' } : { grade: 'warn', text: 'Kein Gästebett – Luftmatratze einplanen.' });
  daily.push(items.some((i) => roomOf(i)?.type === 'balcony' && (i.symbol === 'balconyTable' || i.symbol === 'chair' || i.symbol === 'lounger')) ? { grade: 'ok', text: 'Balkon ist zum Sitzen eingerichtet.' } : { grade: 'warn', text: 'Balkon noch leer – zwei Stühle und ein Bistrotisch passen.' });

  const categories = [
    cat('flow', '🚶', 'Platz & Laufwege', flow),
    cat('slope', '🏠', 'Dachschrägen', slope),
    cat('light', '☀️', 'Licht, Fenster & Heizung', light),
    cat('tv', '📺', 'Fernsehen', tv),
    cat('sleep', '🛏️', 'Schlafen', sleep),
    cat('work', '💻', 'Arbeiten', work),
    cat('fs', '☯️', 'Wohlfühlen & Feng Shui', fs),
    cat('daily', '🧺', 'Alltag & Stauraum', daily),
  ];
  const weights: Record<string, number> = { flow: 1.5, slope: 1.3, light: 1, tv: 0.8, sleep: 1.2, work: 0.9, fs: 1, daily: 0.8 };
  let sum = 0;
  let wsum = 0;
  for (const c of categories) if (c.score != null) {
    sum += c.score * weights[c.key];
    wsum += weights[c.key];
  }
  const total = wsum ? Math.round((sum / wsum) * 10) : 0;
  const label = total >= 85 ? 'Wohlfühl-Oase ✨' : total >= 72 ? 'Sehr gut' : total >= 58 ? 'Gut – mit Luft nach oben' : 'Verbesserungsbedarf';
  return { total, label, categories };
}

