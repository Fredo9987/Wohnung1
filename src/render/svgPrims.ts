import type { Prim } from './symbols';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (x: number) => Math.round(x * 100) / 100;

/** Zeichenprimitiv als SVG-Element (Strichstärken nicht skalierend). */
export function primToSvg(p: Prim): string {
  const stroke = p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.sw ?? 1}" vector-effect="non-scaling-stroke"` : '';
  const dash = p.dash ? ` stroke-dasharray="${p.dash.join(' ')}"` : '';
  const op = p.op != null && p.op !== 1 ? ` opacity="${p.op}"` : '';
  const fill = ` fill="${p.fill && p.fill !== 'transparent' ? p.fill : 'none'}"`;
  if (p.t === 'rect') return `<rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" rx="${n(p.r ?? 0)}"${fill}${stroke}${dash}${op}/>`;
  if (p.t === 'circle') return `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.r)}"${fill}${stroke}${dash}${op}/>`;
  const pts = [];
  for (let i = 0; i < p.pts.length; i += 2) pts.push(`${n(p.pts[i])},${n(p.pts[i + 1])}`);
  const tag = p.closed ? 'polygon' : 'polyline';
  const f = p.closed ? fill : ' fill="none"';
  return `<${tag} points="${pts.join(' ')}"${f}${stroke}${dash}${op} stroke-linecap="round" stroke-linejoin="round"/>`;
}
