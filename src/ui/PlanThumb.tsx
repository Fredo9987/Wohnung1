import { memo, useMemo } from 'react';
import type { Apartment, FurnitureItem, Room } from '../model/types';
import { exportSvg } from '../render/exportSvg';

/** Kleine Grundriss-Vorschau (als Bild – schnell und ohne zweite Zeichenfläche). Optional auf einen Raum zugeschnitten. */
export const PlanThumb = memo(function PlanThumb({ apt, items, room, className, highlight }: { apt: Apartment; items: FurnitureItem[]; room?: Room; className?: string; highlight?: Set<string> }) {
  const url = useMemo(() => {
    const shown = highlight ? items.map((i) => (highlight.has(i.id) ? i : { ...i, color: '#d9d4cc' })) : items;
    let { svg } = exportSvg(apt, shown, '');
    if (room) {
      const xs = room.polygon.map((p) => p.x);
      const ys = room.polygon.map((p) => p.y);
      const m = 25;
      const x0 = Math.min(...xs) - m;
      const y0 = Math.min(...ys) - m;
      const w = Math.max(...xs) - x0 + m;
      const h = Math.max(...ys) - y0 + m;
      svg = svg.replace(/viewBox="[^"]*" width="\d+" height="\d+"/, `viewBox="${x0} ${y0} ${w} ${h}" width="${Math.round(w * 2)}" height="${Math.round(h * 2)}"`);
    }
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [apt, items, room, highlight]);
  return <img src={url} alt="" draggable={false} className={className} decoding="async" />;
});
