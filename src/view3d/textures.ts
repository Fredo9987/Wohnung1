import * as THREE from 'three';

/**
 * Prozedurale Texturen (Canvas) nach den Exposé-Fotos – kein Download nötig.
 * UV-Einheit = 1 Meter; repeat bestimmt, wie viele Meter eine Kachel abdeckt.
 */
const cache = new Map<string, THREE.Texture>();

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function make(key: string, w: number, h: number, metersX: number, metersY: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return new THREE.Texture();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  draw(c, rng(key.length * 9973 + w));
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metersX, 1 / metersY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

/** Helles Eichen-Laminat (wie auf den Fotos): Dielen 1,20 × 0,19 m. */
export function oakFloor() {
  return make('oak', 1024, 1024, 2.4, 1.9, (c, r) => {
    const rows = 10;
    const ph = 1024 / rows;
    for (let i = 0; i < rows; i++) {
      const off = r() * 512;
      for (let k = -1; k < 3; k++) {
        const x = off + k * 512;
        const tone = 0.92 + r() * 0.16;
        const base = [214 * tone, 178 * tone, 128 * tone];
        c.fillStyle = `rgb(${base.map((v) => Math.min(255, v | 0)).join(',')})`;
        c.fillRect(x, i * ph, 512, ph);
        for (let g = 0; g < 14; g++) {
          c.strokeStyle = `rgba(120,80,40,${0.05 + r() * 0.08})`;
          c.lineWidth = 0.6 + r() * 1.2;
          c.beginPath();
          const y0 = i * ph + r() * ph;
          c.moveTo(x, y0);
          c.bezierCurveTo(x + 170, y0 + (r() - 0.5) * 8, x + 340, y0 + (r() - 0.5) * 8, x + 512, y0 + (r() - 0.5) * 6);
          c.stroke();
        }
        c.fillStyle = 'rgba(90,60,30,0.35)';
        c.fillRect(x, i * ph, 1.5, ph);
      }
      c.fillStyle = 'rgba(90,60,30,0.35)';
      c.fillRect(0, i * ph, 1024, 1.5);
    }
  });
}

/** Wand-/Bodenfliesen. */
export function tiles(key: string, color: string, grout: string, sizeX: number, sizeY: number) {
  return make(`tiles-${key}`, 256, Math.round((256 * sizeY) / sizeX), sizeX, sizeY, (c, r) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(0,0,0,${r() * 0.025})`;
      c.fillRect(r() * 256, r() * 256, 30, 30);
    }
    c.strokeStyle = grout;
    c.lineWidth = 3;
    c.strokeRect(0, 0, 256, (256 * sizeY) / sizeX);
  });
}

/** Sandfarbene Sechseck-Fliesen vom Balkon. */
export function hexTiles() {
  return make('hex', 512, 512, 0.9, 0.9, (c) => {
    c.fillStyle = '#e8d7b5';
    c.fillRect(0, 0, 512, 512);
    c.strokeStyle = 'rgba(120,100,70,0.55)';
    c.lineWidth = 3;
    const R = 64;
    const hgt = Math.sqrt(3) * R;
    for (let row = -1; row < 6; row++)
      for (let col = -1; col < 6; col++) {
        const cx = col * 1.5 * R;
        const cy = row * hgt + (col % 2 ? hgt / 2 : 0);
        c.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k;
          const x = cx + R * Math.cos(a);
          const y = cy + R * Math.sin(a);
          if (k) c.lineTo(x, y);
          else c.moveTo(x, y);
        }
        c.closePath();
        c.stroke();
      }
  });
}

/** Holz-Sichtschutz mit dunklen Fugen (Balkongeländer). */
export function woodSlats() {
  return make('slats', 256, 512, 1, 1, (c, r) => {
    const n = 7;
    const sh = 512 / n;
    for (let i = 0; i < n; i++) {
      const t = 0.85 + r() * 0.25;
      c.fillStyle = `rgb(${(196 * t) | 0},${(140 * t) | 0},${(78 * t) | 0})`;
      c.fillRect(0, i * sh, 256, sh - 10);
      c.fillStyle = '#3a3633';
      c.fillRect(0, i * sh + sh - 10, 256, 10);
      for (let g = 0; g < 6; g++) {
        c.fillStyle = `rgba(90,55,25,${0.08 + r() * 0.1})`;
        c.fillRect(0, i * sh + r() * (sh - 12), 256, 1.5);
      }
    }
  });
}

/** Holzdecke über dem Balkon. */
export function woodCeiling() {
  return make('woodceil', 512, 256, 1.2, 0.6, (c, r) => {
    for (let i = 0; i < 8; i++) {
      const t = 0.8 + r() * 0.3;
      c.fillStyle = `rgb(${(170 * t) | 0},${(105 * t) | 0},${(55 * t) | 0})`;
      c.fillRect(i * 64, 0, 62, 256);
    }
  });
}

/** Rote Dachziegel. */
export function roofTiles() {
  return make('roof', 256, 256, 0.6, 0.6, (c, r) => {
    for (let row = 0; row < 8; row++)
      for (let col = 0; col < 8; col++) {
        const t = 0.85 + r() * 0.25;
        c.fillStyle = `rgb(${(178 * t) | 0},${(72 * t) | 0},${(48 * t) | 0})`;
        const x = col * 32 + (row % 2 ? 16 : 0);
        c.fillRect(x, row * 32, 31, 30);
        c.fillStyle = 'rgba(60,20,10,0.35)';
        c.fillRect(x, row * 32 + 26, 31, 4);
      }
  });
}

/** Rasen. */
export function grass() {
  return make('grass', 256, 256, 4, 4, (c, r) => {
    c.fillStyle = '#6f9a4f';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const t = r();
      c.fillStyle = `rgba(${40 + t * 60},${90 + t * 70},${30 + t * 30},0.5)`;
      c.fillRect(r() * 256, r() * 256, 2, 3 + r() * 4);
    }
  });
}
