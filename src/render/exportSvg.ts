import type { Apartment, FurnitureItem, Vec2 } from '../model/types';
import { LIGHT, type PlanTheme } from './theme';
import { symbolPrims } from './symbols';
import { esc, primToSvg } from './svgPrims';
import { dimensionChains, drawingBounds, planBounds, roomMetrics, slopeBands, slopeContours } from './planData';
import { add, slopeBand, doorSwingPolygon, mul, openingGeometry, perp, slopeDistanceForHeight, slopeInward, wallDir, wallSegmentPolygon, wallSolidIntervals, DEG, round } from '../geometry/geom';

const pts = (p: Vec2[]) => p.map((q) => `${round(q.x, 2)},${round(q.y, 2)}`).join(' ');
const FONT = "-apple-system, 'Helvetica Neue', Arial, sans-serif";

/** Vollständiger Grundriss als eigenständige SVG-Datei (Einheit 1 = 1 cm). */
export function exportSvg(apt: Apartment, items: FurnitureItem[], title: string, theme: PlanTheme = LIGHT): { svg: string; width: number; height: number } {
  const bb = planBounds(apt);
  const db = drawingBounds(apt);
  const m = 40;
  const x0 = db.minX - m;
  const y0 = db.minY - m;
  const W = db.width + 2 * m;
  const H = db.height + 2 * m + 70;
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${W} ${H}" width="${Math.round(W * 2)}" height="${Math.round(H * 2)}" font-family="${FONT}">`);
  out.push(`<rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="${theme.dark ? theme.bg : '#ffffff'}"/>`);
  // Räume
  for (const r of apt.rooms) out.push(`<polygon points="${pts(r.polygon)}" fill="${theme.roomFill[r.type] ?? '#fff'}" stroke="${theme.roomStroke}" stroke-width="1" vector-effect="non-scaling-stroke"/>`);
  // Dachschrägen
  apt.slopes.forEach((s, si) => {
    const rooms = apt.rooms.filter((r) => s.roomIds.includes(r.id));
    out.push(`<clipPath id="slope${si}">${rooms.map((r) => `<polygon points="${pts(r.polygon)}"/>`).join('')}</clipPath>`);
    out.push(`<clipPath id="band${si}"><polygon points="${pts(slopeBand(s, -1, s.extent))}"/></clipPath>`);
    out.push(`<g clip-path="url(#slope${si})"><g clip-path="url(#band${si})">`);
    const fills = [theme.slopeA, theme.slopeB, theme.slopeC];
    for (const b of slopeBands(s)) out.push(`<polygon points="${pts(b.poly)}" fill="${fills[b.level]}"/>`);
    const n = slopeInward(s);
    const L = Math.hypot(s.line.b.x - s.line.a.x, s.line.b.y - s.line.a.y) || 1;
    const dir = { x: (s.line.b.x - s.line.a.x) / L, y: (s.line.b.y - s.line.a.y) / L };
    const d150 = slopeDistanceForHeight(s, 150);
    for (let k = -d150; k < L; k += 14) {
      const p0 = add(s.line.a, mul(dir, k));
      const p1 = add(add(p0, mul(n, d150)), mul(dir, d150));
      out.push(`<line x1="${round(p0.x, 2)}" y1="${round(p0.y, 2)}" x2="${round(p1.x, 2)}" y2="${round(p1.y, 2)}" stroke="${theme.hatch}" stroke-width="1" vector-effect="non-scaling-stroke"/>`);
    }
    out.push('</g>');
    for (const c of slopeContours(s)) out.push(`<polyline points="${pts([c.poly[0], c.poly[1]])}" fill="none" stroke="${theme.slopeLine}" stroke-dasharray="6 4" stroke-width="1" vector-effect="non-scaling-stroke"/>`);
    out.push('</g>');
  });
  // Dachfenster (Projektion, unter den Möbeln)
  const wallById0 = new Map(apt.walls.map((w) => [w.id, w]));
  for (const o of apt.openings) {
    if (o.kind !== 'roofWindow') continue;
    const w = wallById0.get(o.wallId);
    if (!w) continue;
    const g = openingGeometry(o, w);
      const slope = apt.slopes.find((s) => (o.rooms ?? []).some((r) => s.roomIds.includes(r)));
      const d0 = slope ? slopeDistanceForHeight(slope, o.sill) : 0;
      const d1 = slope ? d0 + o.height * Math.cos(slope.pitchDeg * DEG) : 80;
      const face = w.thickness / 2;
      const nn = g.swingN;
      const poly = [add(g.start, mul(nn, face + d0)), add(g.end, mul(nn, face + d0)), add(g.end, mul(nn, face + d1)), add(g.start, mul(nn, face + d1))];
      out.push(`<polygon points="${pts(poly)}" fill="${theme.window}" fill-opacity="0.75" stroke="${theme.windowLine}" stroke-dasharray="5 3" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`);
  }
  // Einbauten
  for (const f of apt.fixtures) out.push(`<g transform="translate(${f.x} ${f.y}) rotate(${f.rotation})">${symbolPrims(f.symbol, f.width, f.depth, { color: f.color, dark: theme.dark }).map(primToSvg).join('')}</g>`);
  // Möbel (Teppiche zuerst)
  const sorted = [...items].sort((a, b) => Number(a.height > 2) - Number(b.height > 2) || a.z - b.z);
  for (const it of sorted)
    out.push(`<g transform="translate(${round(it.x, 2)} ${round(it.y, 2)}) rotate(${it.rotation})"><title>${esc(`${it.name} – ${it.width} × ${it.depth} × ${it.height} cm`)}</title>${symbolPrims(it.symbol, it.width, it.depth, { color: it.color, dark: theme.dark, params: it.params }).map(primToSvg).join('')}</g>`);
  // Wände
  for (const w of apt.walls)
    for (const [t0, t1] of wallSolidIntervals(w, apt.openings, true))
      out.push(`<polygon points="${pts(wallSegmentPolygon(w, t0, t1))}" fill="${w.kind === 'railing' ? theme.railing : w.kind === 'interior' ? theme.wallInterior : theme.wall}"/>`);
  // Öffnungen
  const wallById = new Map(apt.walls.map((w) => [w.id, w]));
  for (const o of apt.openings) {
    const w = wallById.get(o.wallId);
    if (!w) continue;
    const g = openingGeometry(o, w);
    if (o.kind === 'window') {
      const n = perp(wallDir(w));
      out.push(`<polygon points="${pts(g.polygon)}" fill="${theme.window}" stroke="${theme.windowLine}" stroke-width="1" vector-effect="non-scaling-stroke"/>`);
      for (const k of [-w.thickness / 6, w.thickness / 6]) out.push(`<polyline points="${pts([add(g.start, mul(n, k)), add(g.end, mul(n, k))])}" stroke="${theme.windowLine}" stroke-width="1" vector-effect="non-scaling-stroke" fill="none"/>`);
    } else if (o.kind === 'roofWindow') {
      continue;
    } else {
      out.push(`<polygon points="${pts(g.polygon)}" fill="${theme.roomFill.hall}"/>`);
      if (o.kind !== 'passage') {
        const swing = doorSwingPolygon(o, w, 16);
        const face = mul(g.swingN, w.thickness / 2);
        const hinge = add(g.hingePt, face);
        out.push(`<polyline points="${pts(swing.slice(1))}" fill="none" stroke="${theme.doorArc}" stroke-dasharray="4 3" stroke-width="1" vector-effect="non-scaling-stroke"/>`);
        out.push(`<polyline points="${pts([hinge, add(hinge, mul(g.swingN, o.width))])}" fill="none" stroke="${theme.door}" stroke-width="2" vector-effect="non-scaling-stroke"/>`);
      }
    }
  }
  // Maßketten
  for (const c of dimensionChains(apt)) {
    for (const s of c.segments) {
      const horiz = c.axis === 'x';
      const p0 = horiz ? { x: s.a, y: c.pos } : { x: c.pos, y: s.a };
      const p1 = horiz ? { x: s.b, y: c.pos } : { x: c.pos, y: s.b };
      out.push(`<polyline points="${pts([p0, p1])}" stroke="${theme.dim}" stroke-width="1" vector-effect="non-scaling-stroke" fill="none"/>`);
      for (const p of [p0, p1]) out.push(`<polyline points="${pts([{ x: p.x - 5, y: p.y + 5 }, { x: p.x + 5, y: p.y - 5 }])}" stroke="${theme.dim}" stroke-width="1.3" vector-effect="non-scaling-stroke"/>`);
      const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
      const label = round(s.b - s.a, 1).toLocaleString('de-DE');
      out.push(
        horiz
          ? `<text x="${mid.x}" y="${c.level === 2 ? mid.y + 16 : mid.y - 6}" font-size="13" text-anchor="middle" fill="${theme.dim}">${label}</text>`
          : `<text x="${c.level === 2 ? mid.x + 16 : mid.x - 6}" y="${mid.y}" font-size="13" text-anchor="middle" fill="${theme.dim}" transform="rotate(-90 ${c.level === 2 ? mid.x + 16 : mid.x - 6} ${mid.y})">${label}</text>`,
      );
    }
  }
  // Raumbeschriftung
  for (const mt of roomMetrics(apt)) {
    const lines = [`${mt.area.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`];
    if (Math.abs(mt.livingArea - mt.area) > 0.05 && mt.room.type !== 'balcony') lines.push(`WF ${mt.livingArea.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`);
    out.push(`<text x="${mt.label.x}" y="${mt.label.y - 6}" font-size="17" font-weight="600" text-anchor="middle" fill="${theme.text}">${esc(mt.room.name)}</text>`);
    lines.forEach((l, i) => out.push(`<text x="${mt.label.x}" y="${mt.label.y + 12 + i * 15}" font-size="13" text-anchor="middle" fill="${theme.textMuted}">${esc(l)}</text>`));
  }
  // Titel
  const date = new Date().toLocaleDateString('de-DE');
  out.push(`<text x="${bb.minX}" y="${db.maxY + 45}" font-size="18" font-weight="600" fill="${theme.text}">${esc(title)}</text>`);
  out.push(`<text x="${bb.minX}" y="${db.maxY + 67}" font-size="12" fill="${theme.textMuted}">${esc(`Wohnungsplaner · ${date} · Maße in cm · schraffiert: Deckenhöhe unter 1,50 m · ${apt.rooms.some((r) => r.source === 'estimated') ? 'Maße teils geschätzt' : ''}`)}</text>`);
  out.push('</svg>');
  return { svg: out.join('\n'), width: W, height: H };
}

/** SVG → PNG über ein Canvas (pxPerCm = Auflösung). */
export async function svgToPng(svg: string, width: number, height: number, pxPerCm = 2.5): Promise<Blob> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('SVG konnte nicht gerendert werden'));
      img.src = url;
    });
    const maxSide = 8000;
    const k = Math.min(pxPerCm, maxSide / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * k);
    canvas.height = Math.round(height * k);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG-Export fehlgeschlagen'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}
