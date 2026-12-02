import type { SymbolKind } from '../model/types';

/**
 * Möbelsymbole in der Draufsicht als neutrale Zeichenprimitive (lokale Koordinaten in cm,
 * Mittelpunkt = 0/0, Vorderseite zeigt nach +y). Dieselben Primitive werden für Konva (Bildschirm)
 * und SVG-Export verwendet. Strichstärken sind Bildschirm-Pixel (nicht skalierend).
 */
export type Prim =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; fill?: string; stroke?: string; sw?: number; dash?: number[]; op?: number }
  | { t: 'circle'; x: number; y: number; r: number; fill?: string; stroke?: string; sw?: number; dash?: number[]; op?: number }
  | { t: 'line'; pts: number[]; stroke?: string; sw?: number; dash?: number[]; closed?: boolean; fill?: string; op?: number };

export interface SymbolOptions {
  color: string;
  dark: boolean;
  params?: Record<string, number | string | boolean>;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.padEnd(6, '0');
  const n = parseInt(f.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Farbe aufhellen (amt > 0) oder abdunkeln (amt < 0), amt in -1..1. */
export function shade(hex: string, amt: number): string {
  const [r, g, b] = hexToRgb(hex.startsWith('#') ? hex : '#888888');
  const f = (c: number) => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function symbolPrims(kind: SymbolKind, w: number, d: number, o: SymbolOptions): Prim[] {
  const c = o.color;
  const line = o.dark ? 'rgba(255,255,255,0.55)' : 'rgba(40,40,40,0.55)';
  const strong = o.dark ? 'rgba(255,255,255,0.8)' : 'rgba(30,30,30,0.85)';
  const x0 = -w / 2;
  const y0 = -d / 2;
  const base = (r = 3, fill = c): Prim => ({ t: 'rect', x: x0, y: y0, w, h: d, r, fill, stroke: strong, sw: 1.2 });
  const p = o.params ?? {};
  const out: Prim[] = [];

  switch (kind) {
    case 'sofa': {
      const back = Math.min(22, d * 0.25);
      const arm = Math.min(20, w * 0.12);
      out.push(base(6, shade(c, -0.12)));
      out.push({ t: 'rect', x: x0 + arm, y: y0 + back, w: w - 2 * arm, h: d - back - 2, r: 4, fill: c, stroke: line, sw: 1 });
      const seats = Number(p.seats ?? Math.max(1, Math.round((w - 2 * arm) / 65)));
      const sw = (w - 2 * arm) / seats;
      for (let i = 1; i < seats; i++) out.push({ t: 'line', pts: [x0 + arm + i * sw, y0 + back + 3, x0 + arm + i * sw, d / 2 - 5], stroke: line, sw: 1 });
      if (p.sleeper) out.push({ t: 'line', pts: [x0 + arm + 6, y0 + back + 6, w / 2 - arm - 6, y0 + back + 6], stroke: line, sw: 1, dash: [4, 3] });
      break;
    }
    case 'cornerSofa': {
      const seat = Number(p.seatDepth ?? 95);
      const back = 22;
      const arm = 18;
      const right = (p.chaise ?? 'right') === 'right';
      // L-Form: Rückenlehne entlang der Oberkante, Récamiere nach unten auf einer Seite.
      const chaiseW = Math.min(w * 0.42, 100);
      const cx = right ? w / 2 - chaiseW : x0;
      const poly = right
        ? [x0, y0, w / 2, y0, w / 2, d / 2, w / 2 - chaiseW, d / 2, w / 2 - chaiseW, y0 + seat, x0, y0 + seat]
        : [x0, y0, w / 2, y0, w / 2, y0 + seat, x0 + chaiseW, y0 + seat, x0 + chaiseW, d / 2, x0, d / 2];
      out.push({ t: 'line', pts: poly, closed: true, fill: shade(c, -0.12), stroke: strong, sw: 1.2 });
      // Sitzflächen
      const sx0 = right ? x0 + arm : x0 + chaiseW;
      const sx1 = right ? w / 2 - chaiseW : w / 2 - arm;
      out.push({ t: 'rect', x: sx0, y: y0 + back, w: sx1 - sx0, h: seat - back - 2, r: 3, fill: c, stroke: line, sw: 1 });
      out.push({ t: 'rect', x: cx + (right ? 0 : arm), y: y0 + back, w: chaiseW - arm, h: d - back - 2, r: 3, fill: c, stroke: line, sw: 1 });
      const n = Math.max(1, Math.round((sx1 - sx0) / 65));
      for (let i = 1; i < n; i++) {
        const xx = sx0 + ((sx1 - sx0) * i) / n;
        out.push({ t: 'line', pts: [xx, y0 + back + 3, xx, y0 + seat - 6], stroke: line, sw: 1 });
      }
      break;
    }
    case 'armchair': {
      out.push(base(8, shade(c, -0.12)));
      const arm = Math.min(14, w * 0.18);
      out.push({ t: 'rect', x: x0 + arm, y: y0 + 18, w: w - 2 * arm, h: d - 20, r: 5, fill: c, stroke: line, sw: 1 });
      break;
    }
    case 'bed': {
      const mw = Number(p.mattressWidth ?? w - 10);
      const ml = Number(p.mattressLength ?? d - 10);
      const head = Number(p.headboard ?? 5);
      out.push(base(3, shade(c, -0.08)));
      const mx = -mw / 2;
      const my = y0 + Math.max(head, (d - ml) / 2);
      const linen = o.dark ? '#dcdcd8' : '#fbfaf7';
      out.push({ t: 'rect', x: mx, y: my, w: mw, h: Math.min(ml, d - (my - y0)), r: 4, fill: linen, stroke: line, sw: 1 });
      const pillows = mw >= 120 ? 2 : 1;
      const pw = (mw - 12 - (pillows - 1) * 6) / pillows;
      for (let i = 0; i < pillows; i++) out.push({ t: 'rect', x: mx + 6 + i * (pw + 6), y: my + 6, w: pw, h: 32, r: 6, fill: '#ffffff', stroke: line, sw: 1 });
      // Bettdecke
      out.push({ t: 'rect', x: mx + 2, y: my + 48, w: mw - 4, h: Math.max(20, ml - 52), r: 4, fill: shade(c, 0.35), stroke: line, sw: 1 });
      out.push({ t: 'line', pts: [mx + 2, my + 62, mx + mw - 2, my + 62], stroke: line, sw: 1 });
      if (mw >= 120) out.push({ t: 'line', pts: [0, my + 62, 0, my + ml - 4], stroke: line, sw: 0.8, dash: [3, 3] });
      break;
    }
    case 'wardrobe': {
      out.push(base(1));
      const doors = Number(p.doors ?? Math.max(1, Math.round(w / 50)));
      for (let i = 1; i < doors; i++) out.push({ t: 'line', pts: [x0 + (w * i) / doors, d / 2 - 1, x0 + (w * i) / doors, d / 2 - 8], stroke: line, sw: 1 });
      out.push({ t: 'line', pts: [x0 + 4, -2, w / 2 - 4, -2], stroke: line, sw: 1, dash: [6, 4] });
      out.push({ t: 'line', pts: [x0, d / 2 - 1, w / 2, d / 2 - 1], stroke: strong, sw: 2 });
      break;
    }
    case 'dresser':
    case 'nightstand': {
      out.push(base(2));
      const drawers = kind === 'nightstand' ? 1 : Number(p.drawers ?? 3);
      const cols = w > 100 ? 2 : 1;
      for (let i = 1; i < cols; i++) out.push({ t: 'line', pts: [x0 + (w * i) / cols, y0 + 3, x0 + (w * i) / cols, d / 2 - 3], stroke: line, sw: 1 });
      for (let i = 0; i < cols; i++) {
        const cxm = x0 + (w * (i + 0.5)) / cols;
        out.push({ t: 'line', pts: [cxm - Math.min(10, w / cols / 4), d / 2 - 4, cxm + Math.min(10, w / cols / 4), d / 2 - 4], stroke: strong, sw: 1.5 });
      }
      if (drawers <= 1 && kind === 'nightstand') out.push({ t: 'circle', x: 0, y: -2, r: Math.min(w, d) * 0.22, fill: shade(c, 0.4), stroke: line, sw: 0.8 });
      break;
    }
    case 'desk':
    case 'studioDesk': {
      out.push(base(2));
      if (kind === 'studioDesk') {
        out.push({ t: 'rect', x: x0 + 8, y: y0 + 2, w: w - 16, h: 18, r: 1, fill: shade(c, -0.25), stroke: line, sw: 1 });
        out.push({ t: 'rect', x: -w * 0.3, y: 4, w: w * 0.6, h: 22, r: 1, fill: shade(c, 0.25), stroke: line, sw: 1 });
        for (let i = 0; i < 12; i++) out.push({ t: 'line', pts: [-w * 0.3 + (w * 0.6 * i) / 12, 4, -w * 0.3 + (w * 0.6 * i) / 12, 18], stroke: line, sw: 0.6 });
        out.push({ t: 'rect', x: x0 + 4, y: y0 + 4, w: 18, h: 18, r: 2, fill: '#24262a', stroke: line, sw: 1 });
        out.push({ t: 'rect', x: w / 2 - 22, y: y0 + 4, w: 18, h: 18, r: 2, fill: '#24262a', stroke: line, sw: 1 });
      } else if (p.monitor) {
        const mons = p.dual ? 2 : 1;
        const mw = Math.min(60, (w - 30) / mons);
        for (let i = 0; i < mons; i++) {
          const mx = -((mons * mw + (mons - 1) * 6) / 2) + i * (mw + 6);
          out.push({ t: 'rect', x: mx, y: y0 + 8, w: mw, h: 5, r: 1, fill: '#25272b', stroke: line, sw: 1 });
        }
        out.push({ t: 'rect', x: -22, y: 6, w: 44, h: 14, r: 2, fill: shade(c, 0.35), stroke: line, sw: 0.8 });
      }
      break;
    }
    case 'officeChair': {
      const r = Math.min(w, d) / 2;
      out.push({ t: 'circle', x: 0, y: 0, r: r * 0.95, fill: 'transparent', stroke: line, sw: 0.8, dash: [3, 3] });
      out.push({ t: 'rect', x: -r * 0.62, y: -r * 0.55, w: r * 1.24, h: r * 1.2, r: r * 0.3, fill: c, stroke: strong, sw: 1.2 });
      out.push({ t: 'rect', x: -r * 0.6, y: -r * 0.9, w: r * 1.2, h: r * 0.3, r: r * 0.12, fill: shade(c, -0.2), stroke: strong, sw: 1 });
      break;
    }
    case 'tv': {
      out.push({ t: 'rect', x: x0, y: y0 + d * 0.15, w, h: Math.max(3, d * 0.22), r: 1, fill: c, stroke: strong, sw: 1.2 });
      if (p.stand !== false) out.push({ t: 'rect', x: -w * 0.18, y: y0 + d * 0.35, w: w * 0.36, h: d * 0.5, r: 2, fill: shade(c, 0.2), stroke: line, sw: 1 });
      out.push({ t: 'line', pts: [x0 + 4, y0 + d * 0.15 + 1, w / 2 - 4, y0 + d * 0.15 + 1], stroke: 'rgba(120,170,255,0.8)', sw: 1 });
      break;
    }
    case 'lowboard': {
      out.push(base(2));
      const doors = Number(p.doors ?? 3);
      for (let i = 1; i < doors; i++) out.push({ t: 'line', pts: [x0 + (w * i) / doors, y0 + 3, x0 + (w * i) / doors, d / 2 - 3], stroke: line, sw: 1 });
      out.push({ t: 'line', pts: [x0, d / 2 - 1, w / 2, d / 2 - 1], stroke: strong, sw: 1.8 });
      break;
    }
    case 'diningTable':
    case 'balconyTable': {
      out.push(base(kind === 'balconyTable' ? 8 : 3));
      out.push({ t: 'rect', x: x0 + 5, y: y0 + 5, w: w - 10, h: d - 10, r: 2, fill: 'transparent', stroke: line, sw: 0.8 });
      break;
    }
    case 'roundTable': {
      const r = Math.min(w, d) / 2;
      out.push({ t: 'circle', x: 0, y: 0, r, fill: c, stroke: strong, sw: 1.2 });
      out.push({ t: 'circle', x: 0, y: 0, r: r * 0.8, fill: 'transparent', stroke: line, sw: 0.8 });
      break;
    }
    case 'chair': {
      out.push({ t: 'rect', x: x0 + 2, y: y0 + 8, w: w - 4, h: d - 10, r: 5, fill: c, stroke: strong, sw: 1.2 });
      out.push({ t: 'rect', x: x0, y: y0, w, h: 9, r: 3, fill: shade(c, -0.2), stroke: strong, sw: 1 });
      break;
    }
    case 'shelf': {
      out.push(base(1));
      const cols = Number(p.columns ?? Math.max(1, Math.round(w / 38)));
      for (let i = 1; i < cols; i++) out.push({ t: 'line', pts: [x0 + (w * i) / cols, y0, x0 + (w * i) / cols, d / 2], stroke: line, sw: 1 });
      out.push({ t: 'line', pts: [x0, y0, w / 2, d / 2], stroke: line, sw: 0.6, dash: [2, 3] });
      out.push({ t: 'line', pts: [x0, d / 2, w / 2, y0], stroke: line, sw: 0.6, dash: [2, 3] });
      break;
    }
    case 'rug': {
      out.push({ t: 'rect', x: x0, y: y0, w, h: d, r: 2, fill: c, stroke: line, sw: 1, op: 0.75 });
      out.push({ t: 'rect', x: x0 + 8, y: y0 + 8, w: w - 16, h: d - 16, r: 2, fill: 'transparent', stroke: shade(c, -0.25), sw: 1, dash: [6, 4] });
      break;
    }
    case 'roundRug': {
      const r = Math.min(w, d) / 2;
      out.push({ t: 'circle', x: 0, y: 0, r, fill: c, stroke: line, sw: 1, op: 0.75 });
      out.push({ t: 'circle', x: 0, y: 0, r: r - 10, fill: 'transparent', stroke: shade(c, -0.25), sw: 1, dash: [6, 4] });
      break;
    }
    case 'plant': {
      const r = Math.min(w, d) / 2;
      out.push({ t: 'circle', x: 0, y: 0, r: r * 0.55, fill: '#a7896b', stroke: strong, sw: 1 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        out.push({ t: 'circle', x: Math.cos(a) * r * 0.5, y: Math.sin(a) * r * 0.5, r: r * 0.45, fill: shade(c, (i % 3) * 0.1 - 0.05), stroke: line, sw: 0.7, op: 0.92 });
      }
      out.push({ t: 'circle', x: 0, y: 0, r: r * 0.3, fill: shade(c, 0.15), stroke: line, sw: 0.7 });
      break;
    }
    case 'floorLamp': {
      const r = Math.min(w, d) / 2;
      out.push({ t: 'circle', x: 0, y: 0, r, fill: shade(c, 0.5), stroke: strong, sw: 1, op: 0.9 });
      out.push({ t: 'circle', x: 0, y: 0, r: r * 0.35, fill: c, stroke: line, sw: 1 });
      out.push({ t: 'line', pts: [-r, 0, r, 0], stroke: line, sw: 0.7 });
      out.push({ t: 'line', pts: [0, -r, 0, r], stroke: line, sw: 0.7 });
      break;
    }
    case 'lounger': {
      out.push(base(6, shade(c, -0.1)));
      out.push({ t: 'rect', x: x0 + 4, y: y0 + 4, w: w - 8, h: d * 0.3, r: 4, fill: shade(c, 0.2), stroke: line, sw: 1 });
      for (let i = 1; i < 6; i++) out.push({ t: 'line', pts: [x0 + 4, y0 + d * 0.3 + i * ((d * 0.7) / 6), w / 2 - 4, y0 + d * 0.3 + i * ((d * 0.7) / 6)], stroke: line, sw: 0.7 });
      break;
    }
    case 'catTree': {
      out.push(base(4, shade(c, -0.1)));
      const r = Math.min(w, d) * 0.26;
      out.push({ t: 'circle', x: -w * 0.18, y: -d * 0.15, r, fill: c, stroke: line, sw: 1 });
      out.push({ t: 'circle', x: w * 0.18, y: d * 0.12, r: r * 0.9, fill: shade(c, 0.2), stroke: line, sw: 1 });
      out.push({ t: 'circle', x: 0, y: 0, r: Math.min(w, d) * 0.08, fill: '#c8a878', stroke: line, sw: 1 });
      break;
    }
    case 'catBed': {
      const r = Math.min(w, d) / 2;
      out.push({ t: 'circle', x: 0, y: 0, r, fill: shade(c, -0.1), stroke: strong, sw: 1 });
      out.push({ t: 'circle', x: 0, y: 2, r: r * 0.68, fill: shade(c, 0.3), stroke: line, sw: 1 });
      break;
    }
    case 'litterBox': {
      out.push(base(10));
      out.push({ t: 'rect', x: -w * 0.22, y: d / 2 - 8, w: w * 0.44, h: 6, r: 3, fill: shade(c, -0.3), stroke: line, sw: 1 });
      break;
    }
    case 'catShelf': {
      out.push(base(3));
      out.push({ t: 'line', pts: [x0 + 4, 0, w / 2 - 4, 0], stroke: line, sw: 0.8, dash: [3, 3] });
      break;
    }
    case 'keyboard': {
      out.push(base(2, '#26282c'));
      const kx = x0 + 6;
      const kw = w - 12;
      out.push({ t: 'rect', x: kx, y: y0 + d * 0.4, w: kw, h: d * 0.5, r: 1, fill: '#f5f5f2', stroke: line, sw: 0.8 });
      const keys = Math.round(kw / 2.3);
      for (let i = 1; i < keys; i += 1) if (i % 2 === 0) out.push({ t: 'line', pts: [kx + (kw * i) / keys, y0 + d * 0.4, kx + (kw * i) / keys, y0 + d * 0.9], stroke: 'rgba(0,0,0,0.25)', sw: 0.5 });
      break;
    }
    case 'speaker': {
      out.push(base(2, '#26282c'));
      out.push({ t: 'circle', x: 0, y: d * 0.1, r: Math.min(w, d) * 0.3, fill: '#3a3d42', stroke: 'rgba(255,255,255,0.4)', sw: 0.8 });
      break;
    }
    case 'guitar': {
      out.push({ t: 'circle', x: 0, y: d * 0.18, r: Math.min(w, d) * 0.32, fill: c, stroke: strong, sw: 1 });
      out.push({ t: 'circle', x: 0, y: -d * 0.08, r: Math.min(w, d) * 0.24, fill: c, stroke: strong, sw: 1 });
      out.push({ t: 'rect', x: -2.5, y: y0, w: 5, h: d * 0.45, r: 1, fill: shade(c, -0.4), stroke: line, sw: 0.8 });
      break;
    }
    case 'box': {
      out.push(base(2));
      out.push({ t: 'line', pts: [x0, y0, w / 2, d / 2], stroke: line, sw: 0.6 });
      out.push({ t: 'line', pts: [x0, d / 2, w / 2, y0], stroke: line, sw: 0.6 });
      break;
    }
    // ---------------- Einbauten
    case 'kitchenRun': {
      out.push(base(1, o.dark ? '#5b5e63' : '#e6e3dc'));
      out.push({ t: 'line', pts: [x0, d / 2 - 4, w / 2, d / 2 - 4], stroke: line, sw: 1 });
      const n = Math.max(1, Math.round(w / 60));
      for (let i = 1; i < n; i++) out.push({ t: 'line', pts: [x0 + (w * i) / n, d / 2 - 4, x0 + (w * i) / n, d / 2], stroke: line, sw: 1 });
      break;
    }
    case 'sink': {
      out.push({ t: 'rect', x: x0, y: y0, w, h: d, r: 4, fill: c, stroke: strong, sw: 1 });
      out.push({ t: 'rect', x: x0 + 5, y: y0 + 6, w: w * 0.55, h: d - 12, r: 5, fill: shade(c, -0.15), stroke: line, sw: 1 });
      out.push({ t: 'circle', x: x0 + 5 + w * 0.275, y: 0, r: 2.5, fill: line });
      break;
    }
    case 'stove': {
      out.push({ t: 'rect', x: x0, y: y0, w, h: d, r: 3, fill: c, stroke: strong, sw: 1 });
      const rr = Math.min(w, d) * 0.17;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push({ t: 'circle', x: sx * w * 0.24, y: sy * d * 0.24, r: rr, fill: 'transparent', stroke: 'rgba(255,255,255,0.7)', sw: 1 });
      break;
    }
    case 'fridge': {
      out.push(base(1, o.dark ? '#6a6e74' : '#f2f1ee'));
      out.push({ t: 'line', pts: [x0, y0, w / 2, d / 2], stroke: line, sw: 0.7 });
      out.push({ t: 'line', pts: [x0, d / 2, w / 2, y0], stroke: line, sw: 0.7 });
      break;
    }
    case 'toilet': {
      out.push({ t: 'rect', x: x0, y: y0, w, h: d * 0.3, r: 3, fill: c, stroke: strong, sw: 1 });
      out.push({ t: 'line', pts: ellipse(0, y0 + d * 0.62, w * 0.46, d * 0.37), closed: true, fill: c, stroke: strong, sw: 1 });
      out.push({ t: 'line', pts: ellipse(0, y0 + d * 0.62, w * 0.3, d * 0.25), closed: true, fill: 'transparent', stroke: line, sw: 0.8 });
      break;
    }
    case 'washbasin': {
      out.push({ t: 'rect', x: x0, y: y0, w, h: d, r: 4, fill: c, stroke: strong, sw: 1 });
      out.push({ t: 'line', pts: ellipse(0, 3, w * 0.36, d * 0.32), closed: true, fill: 'transparent', stroke: line, sw: 1 });
      break;
    }
    case 'shower': {
      out.push(base(1));
      out.push({ t: 'line', pts: [x0, y0, w / 2, d / 2], stroke: line, sw: 0.8 });
      out.push({ t: 'line', pts: [x0, d / 2, w / 2, y0], stroke: line, sw: 0.8 });
      break;
    }
    case 'bathtub': {
      out.push(base(6));
      out.push({ t: 'rect', x: x0 + 6, y: y0 + 6, w: w - 12, h: d - 12, r: d * 0.3, fill: shade(c === '#ffffff' ? '#e8eef2' : c, 0), stroke: line, sw: 1 });
      out.push({ t: 'circle', x: x0 + 16, y: 0, r: 2.5, fill: line });
      break;
    }
    case 'washer': {
      out.push(base(2));
      out.push({ t: 'circle', x: 0, y: 3, r: Math.min(w, d) * 0.3, fill: 'transparent', stroke: line, sw: 1.2 });
      break;
    }
    case 'wallCabinet': {
      out.push({ t: 'rect', x: x0, y: y0, w, h: d, r: 0, fill: 'transparent', stroke: line, sw: 1, dash: [5, 4] });
      out.push({ t: 'line', pts: [x0, y0, w / 2, d / 2], stroke: line, sw: 0.6, dash: [5, 4] });
      break;
    }
    case 'radiator': {
      out.push(base(2, o.dark ? '#5a5d63' : '#f4f3ef'));
      const n = Math.max(3, Math.round(w / 8));
      for (let i = 1; i < n; i++) out.push({ t: 'line', pts: [x0 + (w * i) / n, y0 + 2, x0 + (w * i) / n, d / 2 - 2], stroke: line, sw: 0.7 });
      out.push({ t: 'rect', x: x0, y: d / 2, w, h: 15, r: 0, fill: 'rgba(240,120,80,0.10)', stroke: 'rgba(240,120,80,0.5)', sw: 0.8, dash: [3, 3] });
      break;
    }
    case 'stairs': {
      out.push({ t: 'rect', x: x0, y: y0, w, h: d, r: 0, fill: c, stroke: strong, sw: 1 });
      const steps = Math.max(2, Math.round(d / 27));
      for (let i = 1; i < steps; i++) out.push({ t: 'line', pts: [x0, y0 + (d * i) / steps, w / 2, y0 + (d * i) / steps], stroke: line, sw: 0.8 });
      out.push({ t: 'line', pts: [0, d / 2 - 10, 0, y0 + 16], stroke: strong, sw: 1.2 });
      out.push({ t: 'line', pts: [-6, y0 + 26, 0, y0 + 16, 6, y0 + 26], stroke: strong, sw: 1.2 });
      break;
    }
    default:
      out.push(base(2));
  }
  return out;
}

function ellipse(cx: number, cy: number, rx: number, ry: number, n = 20): number[] {
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
  }
  return pts;
}

/** Runde Grundformen (für Kollision als Kreis-Näherung nicht nötig – Rechteck ist konservativ). */
export const ROUND_SYMBOLS: SymbolKind[] = ['roundTable', 'roundRug', 'plant', 'floorLamp', 'catBed', 'officeChair'];
