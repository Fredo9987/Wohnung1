import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { activeItems, useStore } from '../store/useStore';
import type { Vec2 } from '../model/types';
import { wallSegmentPolygon } from '../geometry/geom';
import { baseboards, buildWalls, ceilingGeometry, floorGeometry, slopeGeometries } from '../view3d/build';
import { itemGeometry } from '../view3d/Furniture3D';
import { hexTiles, oakFloor, tiles } from '../view3d/textures';
import { labelPoint } from '../render/planData';
import { buildGrid, cellOf, flowDir, flowField, isFree, isWall, lineFree, randomCellIn, scaleApartment, scaleItems, nearestFree, cellCenter, type Grid } from './world';
import { shotDamage, shotsNeeded, weaponStats, HEADSHOT_BONUS, SHOP, WAVE_BONUS, WEAPONS, WEAPON_ORDER, ZOMBIES, initialHud, loadHighscore, saveHighscore, useGameMode, useHud, waveSpec, type WeaponId, type ZombieKind } from './rules';
import { initAudio, isMuted, setMuted, sfxCoin, sfxEmpty, sfxGroan, sfxHit, sfxHurt, sfxReload, sfxShot, sfxWave } from './audio';

const M = 0.01;
const EYE = 160;
const MAX_Z = 24;
const isMobile = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/* ───────────────────────── Eingabe & Spielzustand (veränderlich, außerhalb von React) ───────────────────────── */

const input = { mx: 0, my: 0, lookX: 0, lookY: 0, fire: false, keys: new Set<string>(), reload: false, switchTo: null as WeaponId | null, cycle: 0 };

type Zombie = {
  id: number;
  kind: ZombieKind;
  x: number;
  y: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  size: number;
  phase: number;
  hit: number;
  cd: number;
  dead: number;
  rise: number;
  groan: number;
  shirt: THREE.Color;
  skin: THREE.Color;
};

type Particle = { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; c: THREE.Color; s: number; rot: number };

interface World {
  grid: Grid;
  spawns: { name: string; poly: Vec2[] }[];
  start: Vec2;
}

const G = {
  world: null as World | null,
  dist: null as Int32Array | null,
  flowT: 0,
  px: 0,
  py: 0,
  yaw: 0,
  pitch: 0,
  bob: 0,
  hp: 100,
  armor: 0,
  coins: 0,
  kills: 0,
  score: 0,
  wave: 0,
  phase: 'start' as 'start' | 'wave' | 'pause' | 'over',
  countdown: 0,
  spawned: 0,
  total: 0,
  spawnT: 0,
  spawnSide: 0,
  zombies: [] as Zombie[],
  nextId: 1,
  owned: new Set<WeaponId>(['pistole']),
  ammo: {} as Record<WeaponId, { mag: number; reserve: number }>,
  weapon: 'pistole' as WeaponId,
  cd: 0,
  reloadT: 0,
  reloadMax: 1,
  triggerHeld: false,
  recoil: 0,
  switchT: 0,
  flash: 0,
  hurtAt: 0,
  hitAt: 0,
  headAt: 0,
  banner: '',
  bannerT: 0,
  paused: false,
  shopOpen: false,
  particles: [] as Particle[],
  tracers: [] as { a: THREE.Vector3; b: THREE.Vector3; life: number }[],
  hudT: 0,
};

function resetGame() {
  const w = G.world!;
  Object.assign(G, {
    px: w.start.x,
    py: w.start.y,
    yaw: 0,
    pitch: 0,
    hp: 100,
    armor: 0,
    coins: 0,
    kills: 0,
    score: 0,
    wave: 0,
    phase: 'pause',
    countdown: 4,
    spawned: 0,
    total: 0,
    spawnT: 0,
    zombies: [],
    owned: new Set<WeaponId>(['pistole']),
    ammo: Object.fromEntries(WEAPON_ORDER.map((id) => [id, { mag: WEAPONS[id].mag, reserve: WEAPONS[id].reserve }])),
    weapon: 'pistole',
    cd: 0,
    reloadT: 0,
    recoil: 0,
    banner: 'Mach dich bereit …',
    bannerT: 4,
    paused: false,
    shopOpen: false,
    particles: [],
    tracers: [],
  });
  // in Blickrichtung zum Wohnzimmer schauen
  G.yaw = Math.PI;
  G.dist = flowField(w.grid, { x: G.px, y: G.py }, G.dist ?? undefined);
  pushHud(true);
}

function pushHud(force = false) {
  const a = G.ammo[G.weapon] ?? { mag: 0, reserve: 0 };
  const alive = G.zombies.filter((z) => z.dead === 0).length;
  const next = {
    phase: G.phase,
    wave: G.wave,
    left: G.phase === 'wave' ? G.total - G.spawned + alive : 0,
    hp: Math.max(0, Math.round(G.hp)),
    armor: Math.round(G.armor),
    coins: G.coins,
    kills: G.kills,
    score: G.score,
    weapon: G.weapon,
    owned: WEAPON_ORDER.filter((id) => G.owned.has(id)),
    mag: a.mag,
    reserve: a.reserve,
    reloading: G.reloadT > 0,
    countdown: Math.ceil(G.countdown),
    banner: G.bannerT > 0 ? G.banner : '',
    hurtAt: G.hurtAt,
    hitAt: G.hitAt,
    headAt: G.headAt,
    shopOpen: G.shopOpen,
    paused: G.paused,
  };
  const cur = useHud.getState();
  let changed = force;
  for (const k of Object.keys(next) as (keyof typeof next)[]) {
    const v = next[k];
    if (Array.isArray(v) ? v.join() !== (cur[k] as string[]).join() : v !== cur[k]) {
      changed = true;
      break;
    }
  }
  if (changed) useHud.setState(next);
}

function banner(text: string, t = 2.5) {
  G.banner = text;
  G.bannerT = t;
}

/* ───────────────────────── Spiellogik ───────────────────────── */

function startWave() {
  G.wave += 1;
  const spec = waveSpec(G.wave, isMobile());
  G.phase = 'wave';
  G.total = spec.total;
  G.spawned = 0;
  G.spawnT = 1;
  G.shopOpen = false;
  const need = shotsNeeded(G.wave);
  banner(`Welle ${G.wave} · ${need.head}× Kopf oder ${need.body}× Körper`, 2.8);
  sfxWave();
}

function spawnZombie() {
  const w = G.world!;
  const spec = waveSpec(G.wave, isMobile());
  // abwechselnd Balkon / Wohnungstür, nicht direkt neben dem Spieler
  for (let k = 0; k < 2; k++) {
    G.spawnSide = (G.spawnSide + 1) % w.spawns.length;
    const sp = w.spawns[G.spawnSide];
    const p = randomCellIn(w.grid, sp.poly, G.dist);
    if (!p || Math.hypot(p.x - G.px, p.y - G.py) < 300) continue;
    const kind = spec.kind(Math.random());
    const def = ZOMBIES[kind];
    const shirts = kind === 'brute' ? ['#3a3a3a', '#4a2f2f'] : kind === 'runner' ? ['#b8473e', '#c27a2c'] : ['#5a6e8c', '#8c5a5a', '#7a6a4a', '#4f7a6a', '#6a5a8c'];
    G.zombies.push({
      id: G.nextId++,
      kind,
      x: p.x,
      y: p.y,
      yaw: Math.atan2(G.px - p.x, G.py - p.y),
      hp: def.hp,
      maxHp: def.hp,
      speed: def.speed * spec.speedScale * (0.9 + Math.random() * 0.2),
      damage: def.damage,
      size: def.size,
      phase: Math.random() * 6,
      hit: 0,
      cd: 0.6,
      dead: 0,
      rise: sp.name === 'Balkon' ? 0 : 0.6,
      groan: 1 + Math.random() * 4,
      shirt: new THREE.Color(shirts[Math.floor(Math.random() * shirts.length)]),
      skin: new THREE.Color(kind === 'runner' ? '#93c25e' : kind === 'brute' ? '#4f8a47' : '#6fae5a'),
    });
    G.spawned++;
    return;
  }
}

function burst(p: THREE.Vector3, colors: THREE.Color[], n: number, speed: number, size = 0.09) {
  for (let i = 0; i < n; i++) {
    if (G.particles.length > 240) G.particles.shift();
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random()));
    const max = 0.5 + Math.random() * 0.6;
    G.particles.push({ p: p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3)), v, life: max, max, c: colors[i % colors.length], s: size * (0.7 + Math.random() * 0.6), rot: Math.random() * 6 });
  }
}

function killZombie(z: Zombie, head: boolean) {
  z.dead = 0.0001;
  const def = ZOMBIES[z.kind];
  const coins = def.coins + (head ? HEADSHOT_BONUS : 0);
  G.coins += coins;
  G.score += coins * 10;
  G.kills++;
  sfxCoin();
}

function raySphere(o: THREE.Vector3, d: THREE.Vector3, c: THREE.Vector3, r: number): number | null {
  const ox = o.x - c.x;
  const oy = o.y - c.y;
  const oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const h = b * b - cc;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t > 0 ? t : null;
}

const tmpC = new THREE.Vector3();
function shoot(origin: THREE.Vector3, dir: THREE.Vector3, muzzle: THREE.Vector3) {
  const def = WEAPONS[G.weapon];
  const grid = G.world!.grid;
  let anyHit = false;
  let head = false;
  for (let k = 0; k < def.pellets; k++) {
    const spread = ((def.spreadDeg + (Math.hypot(input.mx, input.my) > 0.2 || input.keys.size ? def.spreadDeg * 0.6 : 0)) * Math.PI) / 180;
    const d = dir.clone();
    if (spread > 0) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * Math.tan(spread);
      const up = Math.abs(d.y) < 0.99 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const u = new THREE.Vector3().crossVectors(d, up).normalize();
      const v = new THREE.Vector3().crossVectors(u, d).normalize();
      d.addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).normalize();
    }
    // Wand / Boden / Decke
    let wallT = 40;
    for (let t = 0.1; t < 40; t += 0.07) {
      const x = origin.x + d.x * t;
      const y = origin.y + d.y * t;
      const z = origin.z + d.z * t;
      const i = cellOf(grid, x / M, z / M);
      const ceil = i >= 0 ? grid.ceil[i] * M : 2.5;
      if (y < 0.01 || (ceil > 0 && y > ceil) || isWall(grid, x / M, z / M)) {
        wallT = t;
        break;
      }
    }
    let best: { z: Zombie; t: number; head: boolean } | null = null;
    for (const z of G.zombies) {
      if (z.dead) continue;
      const s = z.size;
      const yOff = z.rise < 1 ? (z.rise - 1) * 1.1 : 0;
      const zx = z.x * M;
      const zz = z.y * M;
      const th = raySphere(origin, d, tmpC.set(zx, 1.62 * s + yOff, zz), 0.22 * s);
      if (th !== null && th < wallT && (!best || th < best.t)) best = { z, t: th, head: true };
      for (const hy of [0.4, 0.8, 1.15]) {
        const tb = raySphere(origin, d, tmpC.set(zx, hy * s + yOff, zz), 0.29 * s);
        if (tb !== null && tb < wallT && (!best || tb < best.t)) best = { z, t: tb, head: false };
      }
    }
    const end = origin.clone().addScaledVector(d, best ? best.t : wallT);
    if (k < 3) G.tracers.push({ a: muzzle.clone(), b: end, life: 0.06 });
    if (best) {
      anyHit = true;
      head ||= best.head;
      const z = best.z;
      z.hp -= shotDamage(G.weapon, G.wave, best.head);
      z.hit = 0.1;
      // Rückstoß
      z.x += d.x * (def.pellets > 1 ? 6 : 10) / z.size;
      z.y += d.z * (def.pellets > 1 ? 6 : 10) / z.size;
      if (!isFree(grid, z.x, z.y)) {
        z.x -= d.x * 10;
        z.y -= d.z * 10;
      }
      burst(end, [z.skin, new THREE.Color('#3f6b33')], best.head ? 6 : 3, 1.6, 0.06);
      if (z.hp <= 0) killZombie(z, best.head);
    } else {
      burst(end, [new THREE.Color('#d9d3c8'), new THREE.Color('#a8a198')], 4, 1.2, 0.04);
    }
  }
  if (anyHit) {
    G.hitAt = performance.now();
    if (head) G.headAt = G.hitAt;
    sfxHit(head);
  }
}

function tryReload() {
  const a = G.ammo[G.weapon];
  const def = WEAPONS[G.weapon];
  if (G.reloadT > 0 || a.mag >= def.mag || a.reserve <= 0) return;
  G.reloadT = G.reloadMax = weaponStats(G.weapon, G.wave).reload;
  sfxReload(G.reloadT);
}

function selectWeapon(id: WeaponId) {
  if (!G.owned.has(id) || id === G.weapon) return;
  G.weapon = id;
  G.reloadT = 0;
  G.switchT = 0.35;
  G.cd = 0.25;
}

export function buy(id: string): boolean {
  const item = SHOP.find((s) => s.id === id);
  if (!item || G.coins < item.price) return false;
  if ((id === 'schrot' || id === 'gewehr') && G.owned.has(id)) return false;
  if (id === 'medikit' && G.hp >= 100) return false;
  G.coins -= item.price;
  if (id === 'schrot' || id === 'gewehr') {
    G.owned.add(id);
    G.ammo[id] = { mag: WEAPONS[id].mag, reserve: WEAPONS[id].reserve };
    selectWeapon(id);
  } else if (id === 'ammo-schrot') G.ammo.schrot.reserve += 12;
  else if (id === 'ammo-gewehr') G.ammo.gewehr.reserve += 60;
  else if (id === 'medikit') G.hp = Math.min(100, G.hp + 50);
  else if (id === 'weste') G.armor = Math.min(100, G.armor + 50);
  sfxCoin();
  pushHud(true);
  return true;
}

export function setShop(open: boolean) {
  if (open && G.phase !== 'pause') return;
  G.shopOpen = open;
  pushHud(true);
}
export function skipCountdown() {
  if (G.phase === 'pause') {
    G.countdown = 0;
    G.shopOpen = false;
  }
}
export function setPaused(p: boolean) {
  if (G.phase === 'over' || G.phase === 'start') return;
  G.paused = p;
  pushHud(true);
}
export function startGame() {
  initAudio();
  resetGame();
}

function damagePlayer(n: number) {
  if (G.armor > 0) {
    const absorbed = Math.min(G.armor, n * 0.5);
    G.armor -= absorbed;
    n -= absorbed;
  }
  G.hp -= n;
  G.hurtAt = performance.now();
  sfxHurt();
  if (G.hp <= 0) {
    G.hp = 0;
    G.phase = 'over';
    G.score += G.wave * 100;
    saveHighscore(G.score, G.wave);
    if (document.pointerLockElement) document.exitPointerLock();
    pushHud(true);
  }
}

function update(dt: number, camera: THREE.Camera) {
  const w = G.world!;
  const grid = w.grid;
  // Umschauen
  G.yaw -= input.lookX;
  G.pitch = Math.max(-1.35, Math.min(1.35, G.pitch - input.lookY));
  input.lookX = 0;
  input.lookY = 0;

  if (G.phase === 'start' || G.phase === 'over' || G.paused) return;

  G.bannerT -= dt;
  // Bewegung
  let mx = input.mx;
  let my = input.my;
  const k = input.keys;
  if (k.has('KeyW') || k.has('ArrowUp')) my -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) my += 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  const sprint = k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(input.mx, input.my) > 0.95;
  const speed = (sprint ? 520 : 360) * dt;
  const fx = -Math.sin(G.yaw);
  const fy = -Math.cos(G.yaw);
  const rx = Math.cos(G.yaw);
  const ry = -Math.sin(G.yaw);
  const dx = (rx * mx - fx * my) * speed;
  const dy = (ry * mx - fy * my) * speed;
  if (isFree(grid, G.px + dx, G.py)) G.px += dx;
  if (isFree(grid, G.px, G.py + dy)) G.py += dy;
  if (Math.hypot(mx, my) > 0.1) G.bob += dt * (sprint ? 13 : 9);

  // Wegfindung der Zombies auf den Spieler
  G.flowT -= dt;
  if (G.flowT <= 0) {
    G.dist = flowField(grid, { x: G.px, y: G.py }, G.dist ?? undefined);
    G.flowT = 0.25;
  }

  // Waffe
  const def = WEAPONS[G.weapon];
  const ammo = G.ammo[G.weapon];
  G.cd -= dt;
  G.switchT = Math.max(0, G.switchT - dt);
  G.recoil = Math.max(0, G.recoil - dt * 6);
  G.flash = Math.max(0, G.flash - dt);
  if (G.reloadT > 0) {
    G.reloadT -= dt;
    if (G.reloadT <= 0) {
      const need = def.mag - ammo.mag;
      const take = Math.min(need, ammo.reserve);
      ammo.mag += take;
      if (Number.isFinite(ammo.reserve)) ammo.reserve -= take;
      G.reloadT = 0;
    }
  }
  if (input.reload) {
    input.reload = false;
    tryReload();
  }
  if (input.switchTo) {
    selectWeapon(input.switchTo);
    input.switchTo = null;
  }
  if (input.cycle) {
    const owned = WEAPON_ORDER.filter((id) => G.owned.has(id));
    const i = owned.indexOf(G.weapon);
    selectWeapon(owned[(i + input.cycle + owned.length) % owned.length]);
    input.cycle = 0;
  }
  const pressed = input.fire && !G.triggerHeld;
  G.triggerHeld = input.fire;
  if ((def.auto ? input.fire : pressed) && G.cd <= 0 && G.reloadT <= 0 && G.switchT <= 0 && !G.shopOpen) {
    if (ammo.mag <= 0) {
      if (ammo.reserve > 0) tryReload();
      else if (pressed) sfxEmpty();
    } else {
      ammo.mag--;
      G.cd = 1 / weaponStats(G.weapon, G.wave).rate;
      G.recoil = Math.min(1, G.recoil + (G.weapon === 'schrot' ? 1 : G.weapon === 'gewehr' ? 0.35 : 0.6));
      G.flash = 0.05;
      sfxShot(G.weapon);
      const origin = new THREE.Vector3();
      camera.getWorldPosition(origin);
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      const muzzle = origin.clone().add(new THREE.Vector3(0.17, -0.14, -0.72).applyQuaternion(camera.quaternion));
      shoot(origin, dir, muzzle);
      G.pitch = Math.min(1.35, G.pitch + (G.weapon === 'schrot' ? 0.03 : 0.008));
      if (ammo.mag === 0 && ammo.reserve > 0) G.cd = Math.max(G.cd, 0.15);
    }
  }

  // Wellen
  if (G.phase === 'pause') {
    if (!G.shopOpen) G.countdown -= dt;
    if (G.countdown <= 0) startWave();
  } else if (G.phase === 'wave') {
    const spec = waveSpec(G.wave, isMobile());
    const alive = G.zombies.filter((z) => z.dead === 0).length;
    G.spawnT -= dt;
    if (G.spawned < G.total && G.spawnT <= 0 && alive < spec.maxAlive) {
      spawnZombie();
      G.spawnT = spec.interval * (0.7 + Math.random() * 0.6);
    }
    if (G.spawned >= G.total && alive === 0 && !G.zombies.length) {
      const bonus = WAVE_BONUS(G.wave);
      G.coins += bonus;
      G.score += bonus * 10 + 100;
      G.phase = 'pause';
      G.countdown = 15;
      banner(`Welle ${G.wave} geschafft! +${bonus} 🪙`, 3.5);
      sfxCoin();
    }
  }

  // Zombies
  const zs = G.zombies;
  for (const z of zs) {
    z.hit = Math.max(0, z.hit - dt);
    if (z.dead) {
      z.dead += dt;
      continue;
    }
    if (z.rise < 1) {
      z.rise = Math.min(1, z.rise + dt / 0.9);
      continue;
    }
    z.cd -= dt;
    const tx = G.px - z.x;
    const ty = G.py - z.y;
    const d = Math.hypot(tx, ty);
    let vx = 0;
    let vy = 0;
    if (d < 62 * z.size) {
      if (z.cd <= 0) {
        damagePlayer(z.damage);
        z.cd = 1.0;
      }
    } else {
      let dir: Vec2 | null = null;
      if (d < 1400 && lineFree(grid, z, { x: G.px, y: G.py })) dir = { x: tx / d, y: ty / d };
      else dir = (G.dist && flowDir(grid, G.dist, z.x, z.y)) || { x: tx / d, y: ty / d };
      vx = dir.x * z.speed * 100;
      vy = dir.y * z.speed * 100;
    }
    // Abstand zu anderen Zombies
    for (const o of zs) {
      if (o === z || o.dead) continue;
      const ox = z.x - o.x;
      const oy = z.y - o.y;
      const od = Math.hypot(ox, oy);
      const min = 48 * (z.size + o.size) * 0.5;
      if (od > 0.01 && od < min) {
        vx += (ox / od) * (min - od) * 4;
        vy += (oy / od) * (min - od) * 4;
      }
    }
    const nx = z.x + vx * dt;
    const ny = z.y + vy * dt;
    if (isFree(grid, nx, z.y)) z.x = nx;
    if (isFree(grid, z.x, ny)) z.y = ny;
    const want = Math.atan2(tx, ty);
    let dyaw = want - z.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    z.yaw += dyaw * Math.min(1, dt * 6);
    z.phase += dt * (Math.hypot(vx, vy) / 100) * 4.2;
    z.groan -= dt;
    if (z.groan <= 0) {
      z.groan = 3 + Math.random() * 6;
      const rel = Math.atan2(tx, ty) - Math.atan2(-Math.sin(G.yaw), -Math.cos(G.yaw));
      sfxGroan(-Math.sin(rel), Math.max(0, 1 - d / 1600), z.kind === 'brute' ? 0.7 : z.kind === 'runner' ? 1.3 : 1);
    }
  }
  // Tote zerfallen in Würfel
  for (const z of zs) {
    if (z.dead > 0.35) {
      const c = new THREE.Vector3(z.x * M, 0.9 * z.size, z.y * M);
      burst(c, [z.skin, z.shirt, new THREE.Color('#3b3f5c')], 22, 2.6, 0.11 * z.size);
    }
  }
  G.zombies = zs.filter((z) => z.dead <= 0.35);

  // Partikel
  for (const p of G.particles) {
    p.life -= dt;
    p.v.y -= 9.8 * dt;
    p.p.addScaledVector(p.v, dt);
    if (p.p.y < p.s / 2) {
      p.p.y = p.s / 2;
      p.v.y *= -0.3;
      p.v.x *= 0.6;
      p.v.z *= 0.6;
    }
    p.rot += dt * 6;
  }
  G.particles = G.particles.filter((p) => p.life > 0);
  for (const t of G.tracers) t.life -= dt;
  G.tracers = G.tracers.filter((t) => t.life > 0);
}

/* ───────────────────────── 3D ───────────────────────── */

function mergeAll(geos: THREE.BufferGeometry[], keep: string[] = []) {
  if (!geos.length) return null;
  const norm = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && !keep.includes(k)) n.deleteAttribute(k);
    if (!n.getAttribute('normal')) n.computeVertexNormals();
    return n;
  });
  return mergeGeometries(norm, false);
}

function WorldMesh({ apt, items }: { apt: ReturnType<typeof scaleApartment>; items: ReturnType<typeof scaleItems> }) {
  const parts = useMemo(() => {
    const w = buildWalls(apt);
    const floors: Record<string, THREE.BufferGeometry[]> = { wood: [], tile: [], hex: [], plain: [] };
    for (const r of apt.rooms) {
      const g = floorGeometry(r);
      if (!g) continue;
      const key = ['living', 'bedroom', 'office', 'hall'].includes(r.type) ? 'wood' : r.type === 'balcony' ? 'hex' : r.type === 'stairwell' ? 'plain' : 'tile';
      floors[key].push(g);
    }
    // Boden in den Türdurchgängen (Schwellen)
    for (const o of apt.openings) {
      if (!['door', 'entranceDoor', 'balconyDoor', 'passage'].includes(o.kind)) continue;
      const wl = apt.walls.find((x) => x.id === o.wallId);
      if (!wl) continue;
      const g = floorGeometry({ ...apt.rooms[0], polygon: wallSegmentPolygon(wl, o.offset - o.width / 2, o.offset + o.width / 2) });
      if (g) floors[o.kind === 'entranceDoor' ? 'plain' : 'wood'].push(g);
    }
    const furn = items.map((it) => {
      const g = itemGeometry(it.symbol, it.width, it.depth, it.height, it.color, 'params' in it ? it.params : undefined).clone();
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(it.x * M, it.z * M, it.y * M), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (-it.rotation * Math.PI) / 180, 0)), new THREE.Vector3(1, 1, 1)));
      return g;
    });
    return {
      walls: mergeAll([...w.solid, ...apt.slopes.flatMap((s) => slopeGeometries(apt, s))]),
      railing: mergeAll(w.railing),
      frames: mergeAll([...w.frames, ...baseboards(apt)]),
      glass: mergeAll(w.glass.map((g) => g.geo)),
      ceil: mergeAll(apt.rooms.filter((r) => r.type !== 'balcony').map(ceilingGeometry).filter(Boolean) as THREE.BufferGeometry[]),
      wood: mergeAll(floors.wood, ['uv']),
      tile: mergeAll(floors.tile, ['uv']),
      hex: mergeAll(floors.hex, ['uv']),
      plain: mergeAll(floors.plain),
      furn: mergeAll(furn, ['color']),
    };
  }, [apt, items]);
  const mats = useMemo(
    () => ({
      wall: new THREE.MeshLambertMaterial({ color: '#ece6dc', side: THREE.DoubleSide }),
      railing: new THREE.MeshLambertMaterial({ color: '#9a6b3e', side: THREE.DoubleSide }),
      frame: new THREE.MeshLambertMaterial({ color: '#f4f2ee' }),
      glass: new THREE.MeshBasicMaterial({ color: '#7f95b8', transparent: true, opacity: 0.25, depthWrite: false }),
      ceil: new THREE.MeshLambertMaterial({ color: '#f3f0ea', side: THREE.DoubleSide }),
      wood: new THREE.MeshLambertMaterial({ map: oakFloor() }),
      tile: new THREE.MeshLambertMaterial({ map: tiles('game', '#e6e2da', '#bdb6aa', 0.3, 0.3) }),
      hex: new THREE.MeshLambertMaterial({ map: hexTiles() }),
      plain: new THREE.MeshLambertMaterial({ color: '#b9b3a9' }),
      furn: new THREE.MeshLambertMaterial({ vertexColors: true }),
    }),
    [],
  );
  return (
    <group>
      {parts.walls && <mesh geometry={parts.walls} material={mats.wall} />}
      {parts.railing && <mesh geometry={parts.railing} material={mats.railing} />}
      {parts.frames && <mesh geometry={parts.frames} material={mats.frame} />}
      {parts.glass && <mesh geometry={parts.glass} material={mats.glass} />}
      {parts.ceil && <mesh geometry={parts.ceil} material={mats.ceil} />}
      {parts.wood && <mesh geometry={parts.wood} material={mats.wood} />}
      {parts.tile && <mesh geometry={parts.tile} material={mats.tile} />}
      {parts.hex && <mesh geometry={parts.hex} material={mats.hex} />}
      {parts.plain && <mesh geometry={parts.plain} material={mats.plain} />}
      {parts.furn && <mesh geometry={parts.furn} material={mats.furn} />}
      {/* Boden weit unten, damit es vom Balkon nicht ins Nichts geht */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[10, -6, 10]}>
        <planeGeometry args={[200, 200]} />
        <meshLambertMaterial color="#26331f" />
      </mesh>
    </group>
  );
}

// Zombie-Bauteile: [Name, Größe, Drehpunkt, Versatz unter dem Drehpunkt]
const Z_PARTS = [
  { key: 'legL', size: [0.17, 0.78, 0.19], pivot: [-0.11, 0.78, 0], off: -0.39 },
  { key: 'legR', size: [0.17, 0.78, 0.19], pivot: [0.11, 0.78, 0], off: -0.39 },
  { key: 'torso', size: [0.5, 0.62, 0.28], pivot: [0, 1.09, 0], off: 0 },
  { key: 'head', size: [0.38, 0.38, 0.38], pivot: [0, 1.6, 0], off: 0 },
  { key: 'armL', size: [0.13, 0.62, 0.15], pivot: [-0.33, 1.36, 0], off: -0.31 },
  { key: 'armR', size: [0.13, 0.62, 0.15], pivot: [0.33, 1.36, 0], off: -0.31 },
  { key: 'eyes', size: [0.27, 0.06, 0.02], pivot: [0, 1.64, 0.195], off: 0 },
] as const;

function GameScene({ world, apt, items }: { world: World; apt: ReturnType<typeof scaleApartment>; items: ReturnType<typeof scaleItems> }) {
  const { camera } = useThree();
  const zRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const partRef = useRef<THREE.InstancedMesh>(null);
  const tracerRef = useRef<THREE.InstancedMesh>(null);
  const weapons = useRef<Record<string, THREE.Group | null>>({});
  const vm = useRef<THREE.Group>(null);
  const flashRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const geos = useMemo(() => Z_PARTS.map((p) => new THREE.BoxGeometry(...p.size).translate(0, p.off, 0)), []);
  const zMat = useMemo(() => new THREE.MeshLambertMaterial(), []);
  const eyeMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff4030' }), []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), root: new THREE.Matrix4(), part: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color(), white: new THREE.Color('#ffffff'), legs: new THREE.Color('#3b3f5c') }), []);

  useEffect(() => {
    camera.near = 0.03;
    (camera as THREE.PerspectiveCamera).fov = isMobile() ? 78 : 74;
    camera.updateProjectionMatrix();
  }, [camera]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    update(dt, camera);
    // Kamera
    const bobY = Math.sin(G.bob) * 2.2;
    camera.position.set(G.px * M, (EYE + bobY) * M, G.py * M);
    camera.rotation.set(G.pitch, G.yaw, 0, 'YXZ');

    // Zombies zeichnen
    const { m, root, part, q, e, v, s, c, white, legs } = tmp;
    for (let pi = 0; pi < Z_PARTS.length; pi++) {
      const mesh = zRefs.current[pi];
      if (!mesh) continue;
      const P = Z_PARTS[pi];
      let n = 0;
      for (const z of G.zombies) {
        if (n >= MAX_Z) break;
        const walk = Math.sin(z.phase);
        const yOff = z.rise < 1 ? (z.rise - 1) * 1.1 : 0;
        const fall = z.dead ? Math.min(1, z.dead / 0.3) : 0;
        root.compose(v.set(z.x * M, yOff - fall * 0.3, z.y * M), q.setFromEuler(e.set(-fall * 1.2, z.yaw, 0, 'YXZ')), s.setScalar(z.size));
        let rx = 0;
        if (P.key === 'legL') rx = walk * 0.6;
        else if (P.key === 'legR') rx = -walk * 0.6;
        else if (P.key === 'armL') rx = -1.35 + Math.sin(z.phase * 0.5 + 1) * 0.15;
        else if (P.key === 'armR') rx = -1.45 + Math.sin(z.phase * 0.5) * 0.15;
        const sway = P.key === 'torso' || P.key === 'head' || P.key === 'eyes' ? Math.sin(z.phase * 0.5) * 0.06 : 0;
        part.compose(v.set(P.pivot[0], P.pivot[1] + Math.abs(walk) * 0.03, P.pivot[2]), q.setFromEuler(e.set(rx, 0, sway, 'XYZ')), s.setScalar(1));
        m.multiplyMatrices(root, part);
        mesh.setMatrixAt(n, m);
        if (P.key !== 'eyes') {
          c.copy(P.key === 'torso' ? z.shirt : P.key.startsWith('leg') ? legs : z.skin);
          if (z.hit > 0) c.lerp(white, 0.7);
          mesh.setColorAt(n, c);
        }
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    // Partikel
    const pm = partRef.current;
    if (pm) {
      let n = 0;
      for (const p of G.particles) {
        const sc = p.s * Math.min(1, p.life / (p.max * 0.4));
        m.compose(p.p, q.setFromEuler(e.set(p.rot, p.rot * 0.7, 0)), s.setScalar(sc));
        pm.setMatrixAt(n, m);
        pm.setColorAt(n, p.c);
        n++;
      }
      pm.count = n;
      pm.instanceMatrix.needsUpdate = true;
      if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
    }
    // Leuchtspuren
    const tm = tracerRef.current;
    if (tm) {
      let n = 0;
      for (const t of G.tracers) {
        const len = t.a.distanceTo(t.b);
        v.addVectors(t.a, t.b).multiplyScalar(0.5);
        q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t.b.clone().sub(t.a).normalize());
        m.compose(v, q, s.set(0.012, 0.012, len));
        tm.setMatrixAt(n++, m);
      }
      tm.count = n;
      tm.instanceMatrix.needsUpdate = true;
    }
    // Waffe vor der Kamera
    const g = vm.current;
    if (g) {
      g.position.copy(camera.position);
      g.quaternion.copy(camera.quaternion);
      const moving = Math.hypot(input.mx, input.my) > 0.1 || input.keys.size > 0;
      const reload = G.reloadT > 0 ? Math.sin((1 - G.reloadT / G.reloadMax) * Math.PI) : 0;
      g.translateX(0.17 + (moving ? Math.cos(G.bob * 0.5) * 0.012 : 0));
      g.translateY(-0.16 - reload * 0.12 - G.switchT * 0.5 + (moving ? Math.abs(Math.sin(G.bob * 0.5)) * 0.012 : 0));
      g.translateZ(-0.36 + G.recoil * 0.06);
      g.rotateX(G.recoil * 0.22 - reload * 0.6);
      for (const id of WEAPON_ORDER) {
        const wg = weapons.current[id];
        if (wg) wg.visible = id === G.weapon;
      }
      g.visible = G.phase !== 'over';
    }
    if (flashRef.current) flashRef.current.visible = G.flash > 0;
    if (lightRef.current) {
      lightRef.current.position.copy(camera.position);
      lightRef.current.intensity = G.flash > 0 ? 3 : 0;
    }
    // HUD ~12× pro Sekunde
    G.hudT -= dt;
    if (G.hudT <= 0) {
      G.hudT = 0.08;
      pushHud();
    }
  });

  return (
    <>
      <color attach="background" args={['#1b2236']} />
      <fog attach="fog" args={['#1b2236', 12, 45]} />
      <hemisphereLight args={['#dfe6f5', '#c8b9a4', 1.35]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[-6, 10, -4]} intensity={0.9} color="#ffe2bd" />
      <pointLight ref={lightRef} color="#ffc070" intensity={0} distance={6} decay={1.5} />
      <WorldMesh apt={apt} items={items} />
      {Z_PARTS.map((p, i) => (
        <instancedMesh key={p.key} ref={(el) => void (zRefs.current[i] = el)} args={[geos[i], p.key === 'eyes' ? eyeMat : zMat, MAX_Z]} frustumCulled={false} />
      ))}
      <instancedMesh ref={partRef} args={[new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 260]} frustumCulled={false} />
      <instancedMesh ref={tracerRef} args={[new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.8 }), 12]} frustumCulled={false} />
      <Viewmodel groupRef={vm} weapons={weapons} flashRef={flashRef} />
      <SpawnMarkers world={world} />
    </>
  );
}

/** Dezente rote Lichtpunkte an den Eingängen (Balkon/Wohnungstür). */
function SpawnMarkers({ world }: { world: World }) {
  return (
    <>
      {world.spawns.map((s) => {
        const c = labelPoint(s.poly);
        return <pointLight key={s.name} position={[c.x * M, 1.8, c.y * M]} color="#ff5a3c" intensity={1.2} distance={5} decay={1.6} />;
      })}
    </>
  );
}

function box(size: [number, number, number], pos: [number, number, number], color: string, rot: [number, number, number] = [0, 0, 0]) {
  return { size, pos, color, rot };
}
const WEAPON_PARTS: Record<WeaponId, ReturnType<typeof box>[]> = {
  pistole: [box([0.055, 0.065, 0.24], [0, 0, -0.1], '#4a4f58'), box([0.05, 0.03, 0.26], [0, 0.045, -0.11], '#626873'), box([0.05, 0.13, 0.06], [0, -0.085, 0.0], '#2d3036', [0.25, 0, 0]), box([0.08, 0.09, 0.1], [0, -0.1, 0.03], '#e0b58f')],
  schrot: [
    box([0.05, 0.05, 0.62], [0, 0.02, -0.34], '#2b2e33'),
    box([0.06, 0.06, 0.18], [0, -0.03, -0.3], '#7a5531'),
    box([0.07, 0.09, 0.22], [0, -0.01, -0.02], '#3a3d42'),
    box([0.06, 0.1, 0.26], [0, -0.05, 0.18], '#6b4a2f', [-0.15, 0, 0]),
    box([0.08, 0.09, 0.1], [0, -0.08, 0.04], '#e0b58f'),
    box([0.08, 0.08, 0.1], [-0.03, -0.06, -0.3], '#e0b58f'),
  ],
  gewehr: [
    box([0.07, 0.09, 0.42], [0, 0, -0.12], '#2e3a2c'),
    box([0.035, 0.035, 0.3], [0, 0.02, -0.48], '#1f2226'),
    box([0.05, 0.15, 0.07], [0, -0.11, -0.12], '#1f2226', [0.2, 0, 0]),
    box([0.06, 0.09, 0.2], [0, -0.03, 0.17], '#2e3a2c'),
    box([0.03, 0.04, 0.12], [0, 0.07, -0.08], '#1f2226'),
    box([0.08, 0.09, 0.1], [0, -0.09, 0.02], '#e0b58f'),
    box([0.08, 0.08, 0.1], [-0.02, -0.07, -0.3], '#e0b58f'),
  ],
};

function Viewmodel({ groupRef, weapons, flashRef }: { groupRef: React.RefObject<THREE.Group | null>; weapons: React.RefObject<Record<string, THREE.Group | null>>; flashRef: React.RefObject<THREE.Mesh | null> }) {
  const mats = useMemo(() => new Map<string, THREE.Material>(), []);
  const mat = (c: string) => {
    let m = mats.get(c);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: c });
      mats.set(c, m);
    }
    return m;
  };
  // Tiefenpuffer vor der Waffe leeren → Waffe steckt nie in der Wand
  const clearer = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    m.renderOrder = 998;
    m.frustumCulled = false;
    m.onBeforeRender = (r) => r.clearDepth();
    return m;
  }, []);
  return (
    <group ref={groupRef}>
      <primitive object={clearer} />
      <group scale={0.5}>
      {WEAPON_ORDER.map((id) => (
        <group key={id} ref={(el) => void (weapons.current[id] = el)}>
          {WEAPON_PARTS[id].map((p, i) => (
            <mesh key={i} position={p.pos} rotation={p.rot} material={mat(p.color)} renderOrder={999} frustumCulled={false}>
              <boxGeometry args={p.size} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh ref={flashRef} position={[0, 0.02, -0.62]} renderOrder={1000} frustumCulled={false} visible={false}>
        <octahedronGeometry args={[0.07, 0]} />
        <meshBasicMaterial color="#ffd27a" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      </group>
    </group>
  );
}

/* ───────────────────────── Bedienung ───────────────────────── */

function useKeyboardMouse(canvasWrap: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      input.keys.add(e.code);
      if (e.code === 'KeyR') input.reload = true;
      if (e.code === 'Digit1') input.switchTo = 'pistole';
      if (e.code === 'Digit2') input.switchTo = 'schrot';
      if (e.code === 'Digit3') input.switchTo = 'gewehr';
      if (e.code === 'KeyQ') input.cycle = 1;
      if (e.code === 'KeyB') setShop(!G.shopOpen);
      if (e.code === 'Enter') skipCountdown();
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => input.keys.delete(e.code);
    const move = (e: MouseEvent) => {
      if (!document.pointerLockElement) return;
      input.lookX += e.movementX * 0.0022;
      input.lookY += e.movementY * 0.0022;
    };
    const md = (e: MouseEvent) => {
      if (e.button === 0 && document.pointerLockElement) input.fire = true;
    };
    const mu = (e: MouseEvent) => {
      if (e.button === 0) input.fire = false;
    };
    const wheel = (e: WheelEvent) => {
      if (document.pointerLockElement) input.cycle = e.deltaY > 0 ? 1 : -1;
    };
    const lock = () => {
      const locked = !!document.pointerLockElement;
      useHud.setState({ locked });
      if (!locked) {
        input.fire = false;
        input.keys.clear();
        if (!G.shopOpen && G.phase !== 'over') setPaused(true);
      } else setPaused(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('mousemove', move);
    window.addEventListener('mousedown', md);
    window.addEventListener('mouseup', mu);
    window.addEventListener('wheel', wheel, { passive: true });
    document.addEventListener('pointerlockchange', lock);
    const blur = () => input.keys.clear();
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mousedown', md);
      window.removeEventListener('mouseup', mu);
      window.removeEventListener('wheel', wheel);
      document.removeEventListener('pointerlockchange', lock);
      window.removeEventListener('blur', blur);
    };
  }, [canvasWrap]);
}

function lockPointer() {
  if (isMobile()) return;
  const el = document.querySelector('[data-game-canvas]') as HTMLElement | null;
  try {
    const r = el?.requestPointerLock?.() as unknown as Promise<void> | undefined;
    r?.catch?.(() => {});
  } catch {
    /* nicht unterstützt */
  }
}

function TouchControls() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joy = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  const hud = useHud();
  const R = 52;
  const btn = 'pointer-events-auto flex items-center justify-center rounded-full bg-white/20 text-white backdrop-blur active:bg-white/40 select-none';
  return (
    <>
      {/* Blickfeld: rechte Bildschirmhälfte wischen */}
      <div
        className="absolute inset-y-0 right-0 w-[60%] touch-none"
        onPointerDown={(e) => {
          look.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const l = look.current;
          if (!l || l.id !== e.pointerId) return;
          input.lookX += (e.clientX - l.x) * 0.0055;
          input.lookY += (e.clientY - l.y) * 0.0055;
          l.x = e.clientX;
          l.y = e.clientY;
        }}
        onPointerUp={() => (look.current = null)}
        onPointerCancel={() => (look.current = null)}
      />
      {/* Joystick */}
      <div
        className="absolute bottom-8 left-6 h-32 w-32 touch-none rounded-full bg-white/15 backdrop-blur"
        onPointerDown={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          joy.current = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
          try {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            /* egal */
          }
        }}
        onPointerMove={(e) => {
          const j = joy.current;
          if (!j || j.id !== e.pointerId) return;
          let dx = e.clientX - j.cx;
          let dy = e.clientY - j.cy;
          const l = Math.hypot(dx, dy);
          if (l > R) {
            dx = (dx / l) * R;
            dy = (dy / l) * R;
          }
          input.mx = dx / R;
          input.my = dy / R;
          setKnob({ x: dx, y: dy });
        }}
        onPointerUp={() => {
          joy.current = null;
          input.mx = input.my = 0;
          setKnob({ x: 0, y: 0 });
        }}
        onPointerCancel={() => {
          joy.current = null;
          input.mx = input.my = 0;
          setKnob({ x: 0, y: 0 });
        }}
      >
        <div className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-white/60" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
      </div>
      {/* Feuer & Co. */}
      <div className="pointer-events-none absolute bottom-8 right-5 flex items-end gap-3">
        <div className="flex flex-col gap-3">
          <button type="button" className={`${btn} h-12 w-12 text-[20px]`} onPointerDown={() => (input.cycle = 1)} aria-label="Waffe wechseln">
            ⇄
          </button>
          <button type="button" className={`${btn} h-12 w-12 text-[20px]`} onPointerDown={() => (input.reload = true)} aria-label="Nachladen">
            ↻
          </button>
        </div>
        <button
          type="button"
          className={`${btn} h-24 w-24 bg-red-500/50 text-[34px] active:bg-red-500/70`}
          onPointerDown={(e) => {
            input.fire = true;
            try {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            } catch {
              /* egal */
            }
          }}
          onPointerUp={() => (input.fire = false)}
          onPointerCancel={() => (input.fire = false)}
          aria-label="Schießen"
        >
          🎯
        </button>
      </div>
      {hud.phase !== 'over' && (
        <button type="button" className={`${btn} absolute right-3 top-14 h-10 w-10 text-[16px]`} onClick={() => setPaused(true)} aria-label="Pause">
          ❚❚
        </button>
      )}
    </>
  );
}

/* ───────────────────────── Anzeige ───────────────────────── */

function Hud({ onExit }: { onExit: () => void }) {
  const h = useHud();
  const now = performance.now();
  const hurt = Math.max(0, 1 - (now - h.hurtAt) / 500);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 100);
    return () => clearInterval(t);
  }, []);
  const hitRecent = now - h.hitAt < 150;
  const headRecent = now - h.headAt < 200;
  const def = WEAPONS[h.weapon];
  const mobile = isMobile();
  return (
    <div className="pointer-events-none absolute inset-0 select-none font-mono text-white" style={{ textShadow: '0 2px 6px rgba(0,0,0,0.7)' }}>
      {/* Treffer-Vignette */}
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at center, transparent 45%, rgba(200,0,0,${0.55 * hurt}) 100%)` }} />
      {h.hp > 0 && h.hp < 30 && <div className="absolute inset-0 animate-pulse" style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(160,0,0,0.35) 100%)' }} />}
      {/* Fadenkreuz */}
      {h.phase !== 'over' && (
        <div className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2">
          <div className="absolute left-1/2 top-0 h-2.5 w-[2px] -translate-x-1/2 bg-white/90" />
          <div className="absolute bottom-0 left-1/2 h-2.5 w-[2px] -translate-x-1/2 bg-white/90" />
          <div className="absolute left-0 top-1/2 h-[2px] w-2.5 -translate-y-1/2 bg-white/90" />
          <div className="absolute right-0 top-1/2 h-[2px] w-2.5 -translate-y-1/2 bg-white/90" />
          {hitRecent && <div className={`absolute inset-[-6px] rotate-45 border-2 ${headRecent ? 'border-red-400' : 'border-white'}`} style={{ clipPath: 'polygon(0 0,30% 0,30% 30%,0 30%,0 70%,30% 70%,30% 100%,0 100%,0 0,100% 0,100% 30%,70% 30%,70% 70%,100% 70%,100% 100%,70% 100%,70% 70%)' }} />}
        </div>
      )}
      {/* oben */}
      <div className="absolute left-3 top-3 flex items-center gap-3 text-[15px] font-bold">
        <span className="rounded-lg bg-black/35 px-2.5 py-1">🧟 Welle {Math.max(1, h.wave)}{h.phase === 'wave' ? ` · noch ${h.left}` : ''}</span>
        <span className="rounded-lg bg-black/35 px-2.5 py-1">🪙 {h.coins}</span>
        {!mobile && <span className="rounded-lg bg-black/35 px-2.5 py-1">💀 {h.kills}</span>}
      </div>
      <button type="button" className="pointer-events-auto absolute right-3 top-3 rounded-lg bg-black/45 px-3 py-1.5 text-[13px] font-bold" onClick={onExit}>
        ✕ Beenden
      </button>
      {/* Banner */}
      {h.banner && (
        <div key={h.banner} className="fade-up absolute left-1/2 top-[20%] w-[92vw] max-w-[760px] -translate-x-1/2 text-center text-[28px] font-black leading-tight tracking-wide text-[#ffdf6b] sm:text-[40px]">
          {h.banner}
        </div>
      )}
      {/* unten links: Leben */}
      <div className={`absolute ${mobile ? 'left-44 bottom-10' : 'bottom-5 left-5'} w-[200px]`}>
        <div className="mb-1 text-[13px] font-bold">❤️ {h.hp}{h.armor > 0 ? `  🦺 ${h.armor}` : ''}</div>
        <div className="h-3 overflow-hidden rounded-full bg-black/40">
          <div className="h-full rounded-full transition-all" style={{ width: `${h.hp}%`, background: h.hp < 30 ? '#ef4444' : '#4ade80' }} />
        </div>
        {h.armor > 0 && (
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/40">
            <div className="h-full rounded-full bg-sky-400" style={{ width: `${h.armor}%` }} />
          </div>
        )}
      </div>
      {/* unten rechts: Waffe */}
      <div className={`absolute ${mobile ? 'bottom-36 right-5' : 'bottom-5 right-5'} text-right`}>
        <div className="text-[13px] font-bold opacity-90">
          {def.emoji} {def.name}
          {!mobile && h.owned.length > 1 ? `  (${h.owned.map((id) => WEAPON_ORDER.indexOf(id) + 1).join('/')})` : ''}
        </div>
        <div className="text-[30px] font-black leading-none">
          {h.reloading ? <span className="text-[18px] text-yellow-300">lädt nach …</span> : <>{h.mag}<span className="text-[18px] opacity-70"> / {Number.isFinite(h.reserve) ? h.reserve : '∞'}</span></>}
        </div>
        {h.mag === 0 && !h.reloading && h.reserve <= 0 && <div className="text-[12px] text-red-300">keine Munition – im Shop kaufen</div>}
      </div>
    </div>
  );
}

function Shop() {
  const h = useHud();
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-[460px] rounded-2xl bg-[#1d2233]/95 p-4 font-mono text-white shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-[20px] font-black">🛒 Shop</div>
          <div className="text-[16px] font-bold">🪙 {h.coins}</div>
        </div>
        <div className="grid gap-2">
          {SHOP.map((s) => {
            const owned = (s.id === 'schrot' || s.id === 'gewehr') && h.owned.includes(s.id as WeaponId);
            const lockedAmmo = (s.id === 'ammo-schrot' && !h.owned.includes('schrot')) || (s.id === 'ammo-gewehr' && !h.owned.includes('gewehr'));
            const can = !owned && !lockedAmmo && h.coins >= s.price;
            return (
              <button key={s.id} type="button" disabled={!can} onClick={() => buy(s.id)} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${can ? 'bg-white/10 hover:bg-white/20 active:scale-[0.98]' : 'bg-white/5 opacity-45'}`}>
                <span className="text-[24px]">{s.emoji}</span>
                <span className="flex-1">
                  <span className="block text-[14px] font-bold">{s.name}</span>
                  <span className="block text-[11.5px] opacity-75">{owned ? 'schon gekauft' : lockedAmmo ? 'erst die Waffe kaufen' : s.desc}</span>
                </span>
                <span className="text-[14px] font-bold text-[#ffdf6b]">{s.price} 🪙</span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex gap-2">
          <button type="button" className="flex-1 rounded-xl bg-white/15 py-2.5 font-bold" onClick={() => { setShop(false); lockPointer(); }}>
            Zurück
          </button>
          <button type="button" className="flex-1 rounded-xl bg-[#e2483d] py-2.5 font-bold" onClick={() => { skipCountdown(); setShop(false); lockPointer(); }}>
            Nächste Welle ▶
          </button>
        </div>
      </div>
    </div>
  );
}

function Overlays({ onExit }: { onExit: () => void }) {
  const h = useHud();
  const [muted, setM] = useState(isMuted());
  const hs = loadHighscore();
  const mobile = isMobile();
  const card = 'pointer-events-auto w-full max-w-[440px] rounded-2xl bg-[#1d2233]/95 p-5 text-center font-mono text-white shadow-2xl';
  const primary = 'mt-4 w-full rounded-xl bg-[#e2483d] py-3 text-[17px] font-black active:scale-[0.98]';
  const start = () => {
    startGame();
    lockPointer();
  };
  if (h.phase === 'start')
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
        <div className={card}>
          <div className="text-[40px]">🧟‍♂️🏠</div>
          <div className="text-[24px] font-black">Zombies im Dachgeschoss</div>
          <p className="mt-2 text-[13px] leading-relaxed opacity-85">Deine Wohnung – doppelt so groß. Die Zombies kommen über den Balkon und durch die Wohnungstür. Überlebe so viele Wellen wie möglich, sammle Münzen und kauf dir bessere Waffen.</p>
          <div className="mt-3 rounded-xl bg-white/5 p-3 text-left text-[12px] leading-relaxed opacity-85">
            {mobile ? (
              <>
                🕹️ links: laufen (ganz raus = rennen)
                <br />👆 rechts wischen: umschauen
                <br />🎯 schießen · ↻ nachladen · ⇄ Waffe wechseln
              </>
            ) : (
              <>
                WASD laufen · Shift rennen · Maus zielen
                <br />Linksklick schießen · R nachladen · 1/2/3 oder Q/Mausrad Waffe
                <br />B Shop (zwischen den Wellen) · Enter nächste Welle · Esc Pause
              </>
            )}
          </div>
          {hs.score > 0 && <div className="mt-3 text-[13px] text-[#ffdf6b]">🏆 Rekord: {hs.score} Punkte (Welle {hs.wave})</div>}
          <button type="button" className={primary} onClick={start}>
            Spiel starten
          </button>
          <div className="mt-3 flex gap-2">
            <button type="button" className="flex-1 rounded-xl bg-white/10 py-2 text-[13px]" onClick={() => { setMuted(!muted); setM(!muted); }}>
              {muted ? '🔇 Ton aus' : '🔊 Ton an'}
            </button>
            <button type="button" className="flex-1 rounded-xl bg-white/10 py-2 text-[13px]" onClick={onExit}>
              ← Zurück zum Planer
            </button>
          </div>
        </div>
      </div>
    );
  if (h.phase === 'over')
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#300]/60 p-4">
        <div className={card}>
          <div className="text-[40px]">💀</div>
          <div className="text-[26px] font-black">Erwischt!</div>
          <div className="mt-2 text-[15px]">
            Welle <b>{h.wave}</b> · <b>{h.kills}</b> Zombies · <b>{h.score}</b> Punkte
          </div>
          {h.score >= hs.score && h.score > 0 && <div className="mt-1 text-[14px] font-bold text-[#ffdf6b]">🏆 Neuer Rekord!</div>}
          <button type="button" className={primary} onClick={start}>
            Nochmal
          </button>
          <button type="button" className="mt-2 w-full rounded-xl bg-white/10 py-2 text-[13px]" onClick={onExit}>
            ← Zurück zum Planer
          </button>
        </div>
      </div>
    );
  if (h.shopOpen) return <Shop />;
  if (h.paused)
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
        <div className={card}>
          <div className="text-[24px] font-black">Pause</div>
          <button type="button" className={primary} onClick={() => { setPaused(false); lockPointer(); }}>
            Weiterspielen
          </button>
          <div className="mt-3 flex gap-2">
            <button type="button" className="flex-1 rounded-xl bg-white/10 py-2 text-[13px]" onClick={() => { setMuted(!muted); setM(!muted); }}>
              {muted ? '🔇 Ton aus' : '🔊 Ton an'}
            </button>
            <button type="button" className="flex-1 rounded-xl bg-white/10 py-2 text-[13px]" onClick={onExit}>
              ✕ Beenden
            </button>
          </div>
        </div>
      </div>
    );
  if (h.phase === 'pause' && h.wave > 0)
    return (
      <div className="pointer-events-none absolute inset-x-0 top-[34%] z-20 flex flex-col items-center gap-2 font-mono text-white">
        <div className="text-[15px] font-bold" style={{ textShadow: '0 2px 6px #000' }}>
          Nächste Welle in {h.countdown} s
        </div>
        <div className="pointer-events-auto flex gap-2">
          <button type="button" className="rounded-xl bg-[#2f6fdf] px-4 py-2 text-[14px] font-black shadow-lg" onClick={() => { if (document.pointerLockElement) document.exitPointerLock(); setShop(true); }}>
            🛒 Shop{mobile ? '' : ' (B)'}
          </button>
          <button type="button" className="rounded-xl bg-[#e2483d] px-4 py-2 text-[14px] font-black shadow-lg" onClick={() => { skipCountdown(); lockPointer(); }}>
            Los ▶{mobile ? '' : ' (Enter)'}
          </button>
        </div>
      </div>
    );
  return null;
}

/* ───────────────────────── Einstieg ───────────────────────── */

export default function Game() {
  const apt0 = useStore((s) => s.project.apartment);
  const items0 = useStore(activeItems);
  const wrap = useRef<HTMLDivElement>(null);
  // Welt einmal beim Start einfrieren (keine Bearbeitung im Spiel)
  const [{ apt, items, world }] = useState(() => {
    const apt = scaleApartment(apt0);
    const items = [...apt.fixtures, ...scaleItems(items0)] as ReturnType<typeof scaleItems>;
    const grid = buildGrid(apt, items);
    const spawns: World['spawns'] = [];
    const balcony = apt.rooms.find((r) => r.type === 'balcony');
    if (balcony) {
      // vordere Hälfte des Balkons (am Geländer)
      const ys = balcony.polygon.map((p) => p.y);
      const xs = balcony.polygon.map((p) => p.x);
      const y0 = Math.min(...ys);
      const y1 = y0 + (Math.max(...ys) - y0) * 0.45;
      spawns.push({ name: 'Balkon', poly: [{ x: Math.min(...xs), y: y0 }, { x: Math.max(...xs), y: y0 }, { x: Math.max(...xs), y: y1 }, { x: Math.min(...xs), y: y1 }] });
    }
    const stair = apt.rooms.find((r) => r.type === 'stairwell');
    if (stair) spawns.push({ name: 'Wohnungstür', poly: stair.polygon });
    const hall = apt.rooms.find((r) => r.type === 'hall') ?? apt.rooms[0];
    const c = labelPoint(hall.polygon);
    let si = cellOf(grid, c.x, c.y);
    if (si >= 0 && !grid.free[si]) si = nearestFree(grid, si);
    const start = si >= 0 ? cellCenter(grid, si) : c;
    return { apt, items, world: { grid, spawns, start } as World };
  });
  useEffect(() => {
    G.world = world;
    (window as unknown as { __game?: unknown }).__game = { G, input }; // Test-/Debug-Zugriff
    useHud.setState(initialHud());
    G.phase = 'start';
    return () => {
      G.world = null;
      input.fire = false;
      input.keys.clear();
      input.mx = input.my = 0;
      if (document.pointerLockElement) document.exitPointerLock();
    };
  }, [world]);
  useKeyboardMouse(wrap);
  const exit = () => {
    if (document.pointerLockElement) document.exitPointerLock();
    useGameMode.getState().set(false);
  };
  const mobile = isMobile();
  const maxDpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5);
  const phase = useHud((s) => s.phase);
  const paused = useHud((s) => s.paused);
  const shopOpen = useHud((s) => s.shopOpen);
  const locked = useHud((s) => s.locked);
  const playing = phase !== 'start' && phase !== 'over' && !paused && !shopOpen;
  return (
    <div ref={wrap} className="fixed inset-0 z-[100] touch-none select-none overflow-hidden bg-[#1b2236]" onContextMenu={(e) => e.preventDefault()}>
      <div data-game-canvas className="absolute inset-0" onClick={() => playing && !locked && lockPointer()}>
        <Canvas dpr={[1, maxDpr]} gl={{ antialias: !mobile, powerPreference: 'high-performance' }} camera={{ fov: 75, near: 0.03, far: 120 }}>
          <GameScene world={world} apt={apt} items={items} />
        </Canvas>
      </div>
      {phase !== 'start' && <Hud onExit={exit} />}
      {mobile && playing && <TouchControls />}
      {!mobile && playing && !locked && (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 text-center font-mono text-[14px] font-bold text-white" style={{ textShadow: '0 2px 6px #000' }}>
          Klicken, um zu zielen 🖱️
        </div>
      )}
      <Overlays onExit={exit} />
    </div>
  );
}
