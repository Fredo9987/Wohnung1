import { memo, useMemo } from 'react';
import * as THREE from 'three';
import type { Fixture, FurnitureItem, SymbolKind } from '../model/types';
import { M } from './build';
import { shade } from '../render/symbols';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Part = { kind: 'box' | 'cyl' | 'sphere' | 'cone'; pos: [number, number, number]; size: [number, number, number]; color: string; rot?: [number, number, number]; opacity?: number };

/**
 * Möbel aus einfachen Grundkörpern, lokal in cm: x = Breite (−w/2…w/2), y = Höhe ab Unterkante (0…h),
 * z = Tiefe (−d/2…d/2, Vorderseite +z). Alle Maße folgen exakt width/depth/height des Möbels.
 */
export function parts3d(symbol: SymbolKind, w: number, d: number, h: number, color: string, params: Record<string, number | string | boolean> = {}): Part[] {
  const P: Part[] = [];
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, c = color, opacity?: number) => P.push({ kind: 'box', pos: [x, y + sy / 2, z], size: [sx, sy, sz], color: c, opacity });
  const cyl = (x: number, y: number, z: number, r: number, hh: number, c = color) => P.push({ kind: 'cyl', pos: [x, y + hh / 2, z], size: [r, hh, r], color: c });
  const legs = (inset: number, lh: number, r = 2, c = shade(color, -0.35)) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(sx * (w / 2 - inset), 0, sz * (d / 2 - inset), r, lh, c);
  };
  const dark = shade(color, -0.18);
  switch (symbol) {
    case 'sofa':
    case 'armchair': {
      const seatH = Math.min(45, h * 0.52);
      const arm = Math.min(18, w * 0.14);
      box(0, 0, 0, w, seatH - 10, d, dark);
      box(0, seatH - 10, 6, w - 2 * arm, 10, d - 22, color);
      box(0, 0, -d / 2 + 10, w, h, 20, dark);
      for (const s of [-1, 1]) box(s * (w / 2 - arm / 2), 0, 0, arm, Math.min(h, seatH + 18), d, dark);
      break;
    }
    case 'cornerSofa': {
      const seat = Math.min(Number(params.seatDepth ?? 95), d);
      const right = (params.chaise ?? 'right') === 'right';
      const chaiseW = Math.min(w * 0.42, 100);
      const seatH = 42;
      box(0, 0, -d / 2 + seat / 2, w, seatH - 10, seat, dark);
      box(0, seatH - 10, -d / 2 + seat / 2 + 5, w - 20, 10, seat - 22, color);
      const cx = right ? w / 2 - chaiseW / 2 : -w / 2 + chaiseW / 2;
      box(cx, 0, -d / 2 + seat + (d - seat) / 2, chaiseW, seatH - 10, d - seat, dark);
      box(cx, seatH - 10, -d / 2 + seat + (d - seat) / 2 - 4, chaiseW - 10, 10, d - seat - 8, color);
      box(0, 0, -d / 2 + 10, w, h, 20, dark);
      box(right ? -w / 2 + 9 : w / 2 - 9, 0, -d / 2 + seat / 2, 18, seatH + 18, seat, dark);
      break;
    }
    case 'bed': {
      const mw = Number(params.mattressWidth ?? w - 10);
      const ml = Number(params.mattressLength ?? d - 10);
      const frameH = 30;
      box(0, 0, 0, w, frameH, d, shade(color, -0.1));
      box(0, frameH, (d - ml) / 2 - 3, mw, 20, ml - 2, '#f7f5f0');
      const pillows = mw >= 120 ? 2 : 1;
      const pw = (mw - 12 - (pillows - 1) * 6) / pillows;
      for (let i = 0; i < pillows; i++) box(-mw / 2 + 6 + pw / 2 + i * (pw + 6), frameH + 20, -ml / 2 + (d - ml) / 2 + 20, pw, 12, 34, '#ffffff');
      box(0, frameH + 20, (d - ml) / 2 + 22, mw - 2, 6, ml - 52, shade(color, 0.35));
      box(0, 0, -d / 2 + 3, w, h, 6, shade(color, -0.25));
      break;
    }
    case 'wardrobe':
    case 'dresser':
    case 'nightstand':
    case 'lowboard':
    case 'kitchenRun':
    case 'fridge':
    case 'wallCabinet':
    case 'box':
    case 'catShelf':
    case 'washer': {
      const plinth = symbol === 'catShelf' || symbol === 'wallCabinet' || symbol === 'box' ? 0 : Math.min(8, h * 0.08);
      if (plinth) box(0, 0, -1, w - 4, plinth, d - 6, shade(color, -0.4));
      box(0, plinth, 0, w, h - plinth, d, color);
      const doors = Number(params.doors ?? params.drawers ?? (symbol === 'wardrobe' ? Math.max(1, Math.round(w / 50)) : symbol === 'kitchenRun' ? Math.max(1, Math.round(w / 60)) : 1));
      for (let i = 1; i < doors; i++) box(-w / 2 + (w * i) / doors, plinth + 2, d / 2 + 0.3, 0.6, h - plinth - 4, 0.6, shade(color, -0.3));
      if (symbol === 'kitchenRun') box(0, h - 4, 1, w, 4, d + 2, '#6e6a66');
      if (symbol === 'dresser' || symbol === 'nightstand') {
        const n = symbol === 'nightstand' ? 2 : 3;
        for (let i = 1; i < n; i++) box(0, plinth + ((h - plinth) * i) / n, d / 2 + 0.3, w - 4, 0.6, 0.6, shade(color, -0.3));
      }
      break;
    }
    case 'shelf': {
      const cols = Number(params.columns ?? Math.max(1, Math.round(w / 38)));
      const rows = Math.max(1, Math.round(h / 36));
      const t = 2;
      box(-w / 2 + t / 2, 0, 0, t, h, d);
      box(w / 2 - t / 2, 0, 0, t, h, d);
      for (let i = 0; i <= rows; i++) box(0, Math.min(h - t, (h * i) / rows), 0, w, t, d);
      for (let i = 1; i < cols; i++) box(-w / 2 + (w * i) / cols, 0, 0, t, h, d);
      box(0, 0, -d / 2 + 0.5, w, h, 1, shade(color, -0.1));
      break;
    }
    case 'desk':
    case 'studioDesk':
    case 'diningTable':
    case 'balconyTable': {
      box(0, h - 3, 0, w, 3, d);
      legs(4, h - 3);
      if (symbol === 'desk' && params.monitor) {
        const n = params.dual ? 2 : 1;
        const mw = Math.min(60, (w - 30) / n);
        for (let i = 0; i < n; i++) {
          const mx = -((n * mw + (n - 1) * 6) / 2) + mw / 2 + i * (mw + 6);
          box(mx, h + 10, -d / 2 + 14, mw, 34, 2.5, '#1d1f22');
          box(mx, h, -d / 2 + 14, 4, 12, 4, '#3a3c40');
        }
        box(0, h, 6, 44, 1.5, 14, shade(color, 0.3));
      }
      if (symbol === 'studioDesk') {
        box(0, h - 20, 4, w * 0.6, 3, 22, '#26282c');
        box(-w / 2 + 14, h, -d / 2 + 14, 18, 26, 20, '#24262a');
        box(w / 2 - 14, h, -d / 2 + 14, 18, 26, 20, '#24262a');
        box(0, h + 10, -d / 2 + 12, 60, 34, 2.5, '#1d1f22');
      }
      break;
    }
    case 'roundTable': {
      const r = Math.min(w, d) / 2;
      cyl(0, h - 3, 0, r, 3);
      cyl(0, 0, 0, Math.max(2.5, r * 0.08), h - 3, shade(color, -0.3));
      cyl(0, 0, 0, r * 0.45, 2, shade(color, -0.3));
      break;
    }
    case 'chair': {
      const seatH = 45;
      box(0, seatH - 4, 3, w - 4, 4, d - 10);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(sx * (w / 2 - 4), 0, 3 + sz * (d / 2 - 9), 3, seatH - 4, 3, shade(color, -0.3));
      box(0, seatH - 4, -d / 2 + 3, w - 4, h - seatH + 4, 4, dark);
      break;
    }
    case 'officeChair': {
      const r = Math.min(w, d) / 2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        P.push({ kind: 'box', pos: [Math.cos(a) * r * 0.45, 3, Math.sin(a) * r * 0.45], size: [r * 0.9, 3, 4], color: '#2a2c30', rot: [0, -a, 0] });
      }
      cyl(0, 0, 0, 3, 42, '#3a3c40');
      box(0, 42, 2, r * 1.3, 8, r * 1.2, color);
      box(0, 50, -r * 0.6, r * 1.2, Math.max(20, h - 52), 6, dark);
      break;
    }
    case 'tv': {
      const stand = params.stand !== false;
      const panelH = stand ? h - 8 : h;
      box(0, stand ? 8 : 0, -d / 2 + 5, w, panelH, 4, '#16171a');
      if (stand) {
        box(0, 0, 0, w * 0.3, 2, d * 0.7, '#2b2d31');
        box(0, 2, -d / 2 + 5, 6, 8, 3, '#2b2d31');
      }
      break;
    }
    case 'rug':
      box(0, 0, 0, w, Math.max(0.8, h), d);
      break;
    case 'roundRug':
      cyl(0, 0, 0, Math.min(w, d) / 2, Math.max(0.8, h));
      break;
    case 'plant': {
      const r = Math.min(w, d) / 2;
      const pot = Math.min(35, h * 0.28);
      P.push({ kind: 'cyl', pos: [0, pot / 2, 0], size: [r * 0.55, pot, r * 0.55], color: '#b98f6a' });
      P.push({ kind: 'sphere', pos: [0, pot + (h - pot) * 0.55, 0], size: [r, (h - pot) * 0.55, r], color });
      P.push({ kind: 'sphere', pos: [r * 0.25, pot + (h - pot) * 0.8, -r * 0.1], size: [r * 0.7, (h - pot) * 0.25, r * 0.7], color: shade(color, 0.12) });
      break;
    }
    case 'floorLamp': {
      const r = Math.min(w, d) / 2;
      cyl(0, 0, 0, r * 0.7, 2, '#3a3c40');
      cyl(0, 2, 0, 1.2, h - 30, '#3a3c40');
      P.push({ kind: 'cone', pos: [0, h - 15, 0], size: [r, 30, r], color: shade(color, 0.3) });
      break;
    }
    case 'lounger':
      box(0, 0, 0, w, h * 0.8, d * 0.7, color);
      box(0, h * 0.5, -d / 2 + d * 0.15, w, h, d * 0.3, shade(color, -0.1));
      break;
    case 'catTree': {
      cyl(-w * 0.2, 0, -d * 0.15, 5, h, '#c8a878');
      cyl(w * 0.2, 0, d * 0.12, 5, h * 0.65, '#c8a878');
      box(0, 0, 0, w, 3, d, dark);
      box(-w * 0.15, h * 0.45, -d * 0.1, w * 0.6, 3, d * 0.6, color);
      box(w * 0.15, h * 0.65 - 3, d * 0.1, w * 0.55, 3, d * 0.55, color);
      box(-w * 0.15, h - 12, -d * 0.1, w * 0.6, 12, d * 0.6, color);
      break;
    }
    case 'catBed':
      cyl(0, 0, 0, Math.min(w, d) / 2, h, color);
      break;
    case 'litterBox':
      box(0, 0, 0, w, h, d, color);
      break;
    case 'keyboard':
      box(0, 0, 0, w * 0.9, h - 12, 4, '#2a2c30');
      box(0, h - 12, 0, w, 12, d, '#202124');
      box(0, h - 2, d * 0.15, w - 10, 2, d * 0.5, '#f2f2ee');
      break;
    case 'speaker':
      cyl(0, 0, 0, 3, Math.max(0, h - 30), '#2a2c30');
      box(0, Math.max(0, h - 30), 0, w, Math.min(30, h), d, '#202124');
      break;
    case 'guitar':
      P.push({ kind: 'sphere', pos: [0, 30, 0], size: [w * 0.45, 25, 8], color });
      box(0, 50, 0, 5, Math.max(10, h - 55), 3, shade(color, -0.4));
      break;
    case 'sink':
    case 'stove':
      box(0, 0, 0, w, Math.max(1, h), d, color);
      break;
    case 'toilet':
      box(0, 0, -d / 2 + 9, w, 75, 18, color);
      P.push({ kind: 'cyl', pos: [0, 20, 6], size: [w / 2, 40, d * 0.35], color });
      break;
    case 'washbasin':
      box(0, h - 15, 0, w, 15, d, color);
      break;
    case 'bathtub':
      box(0, 0, 0, w, h, d, color);
      box(0, h - 0.5, 0, w - 12, 1, d - 12, '#dfe8ee');
      break;
    case 'shower':
      box(0, 0, 0, w, 4, d, color);
      break;
    case 'radiator': {
      const n = Math.max(3, Math.round(w / 6));
      for (let i = 0; i < n; i++) box(-w / 2 + (w * (i + 0.5)) / n, 0, 0, (w / n) * 0.7, h, d, color);
      break;
    }
    case 'stairs': {
      const steps = Math.max(2, Math.round(d / 27));
      for (let i = 0; i < steps; i++) box(0, -(i + 1) * 18, -d / 2 + (d * (i + 0.5)) / steps, w, 4, d / steps, shade(color, -i * 0.03));
      break;
    }
    default:
      box(0, 0, 0, w, h, d, color);
  }
  return P;
}

const BASE = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
  sphere: new THREE.SphereGeometry(1, 14, 10),
  cone: new THREE.ConeGeometry(1, 1, 16, 1, true),
};
const geoCache = new Map<string, THREE.BufferGeometry>();

/** Alle Teile eines Möbels zu EINER Geometrie mit Vertex-Farben zusammenfassen (1 Draw-Call je Möbel). */
export function itemGeometry(symbol: SymbolKind, w: number, d: number, h: number, color: string, params?: Record<string, number | string | boolean>): THREE.BufferGeometry {
  const key = JSON.stringify([symbol, w, d, h, color, params ?? null]);
  const hit = geoCache.get(key);
  if (hit) return hit;
  const parts = parts3d(symbol, w, d, h, color, params);
  const geos: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (const p of parts) {
    const g = BASE[p.kind].clone().toNonIndexed();
    m.compose(new THREE.Vector3(p.pos[0] * M, p.pos[1] * M, p.pos[2] * M), q.setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))), new THREE.Vector3(p.size[0] * M, p.size[1] * M, p.size[2] * M));
    g.applyMatrix4(m);
    g.deleteAttribute('uv');
    c.set(p.color);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false) ?? new THREE.BufferGeometry();
  geos.forEach((g) => g.dispose());
  if (geoCache.size > 400) geoCache.clear();
  geoCache.set(key, merged);
  return merged;
}

const matCache = new Map<string, THREE.Material>();
function itemMaterial(state: 'selected' | 'error' | 'warning' | null | undefined) {
  const key = state ?? 'none';
  let m = matCache.get(key);
  if (!m) {
    const emissive = state === 'selected' ? '#5b6cff' : state === 'error' ? '#ff2040' : state === 'warning' ? '#ff9a00' : '#000000';
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, emissive, emissiveIntensity: state ? 0.35 : 0 });
    matCache.set(key, m);
  }
  return m;
}

const plainCache = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string) {
  let m = plainCache.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
    plainCache.set(color, m);
  }
  return m;
}

export const FurnitureMesh = memo(function FurnitureMesh({ it, state, onDown, shadows }: { it: FurnitureItem | Fixture; state?: 'selected' | 'error' | 'warning' | null; onDown?: (e: unknown) => void; shadows?: boolean }) {
  const params = 'params' in it ? it.params : undefined;
  const geo = useMemo(() => itemGeometry(it.symbol, it.width, it.depth, it.height, it.color, params), [it.symbol, it.width, it.depth, it.height, it.color, params]);
  return (
    <mesh
      geometry={geo}
      material={itemMaterial(state)}
      position={[it.x * M, it.z * M, it.y * M]}
      rotation={[0, (-it.rotation * Math.PI) / 180, 0]}
      onPointerDown={onDown as never}
      castShadow={shadows}
      receiveShadow={shadows}
      userData={{ itemId: it.id }}
    />
  );
});
