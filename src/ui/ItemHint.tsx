import { useEffect, useState } from 'react';
import type { FurnitureItem } from '../model/types';
import { activeItems, selectedItem, useStore } from '../store/useStore';
import { useValidation } from '../editor/validation';
import { ceilingAt, type Issue } from '../checks/validate';
import { footprintParts } from '../checks/footprint';
import { cx } from './components';

const EMOJI: Record<Issue['kind'], string> = {
  slope: '🏠',
  slopeUncertain: '🏠',
  ceiling: '📏',
  overlap: '💥',
  wall: '🧱',
  outside: '🚫',
  stairwell: '🪜',
  door: '🚪',
  doorClearance: '🚪',
  balconyDoor: '🌿',
  window: '🪟',
  walkway: '🚶',
  clearance: '↔️',
  radiator: '🔥',
};

const num = (m: string) => m.match(/(\d+(?:,\d+)?) cm/)?.[1];

/** Kurze, freundliche Hinweistexte für die Sprechblase. */
export function shortHint(i: Issue, it: FurnitureItem, others: FurnitureItem[], minCeil: number): string {
  const other = others.find((o) => o.id === i.otherId)?.name;
  switch (i.kind) {
    case 'slope':
      return `Achtung Dachschräge! Nur ${Math.round(minCeil)} cm Platz – ${it.name} ist ${Math.round(it.z + it.height)} cm hoch`;
    case 'slopeUncertain':
      return `Dachschräge: hier ${Math.round(minCeil)} cm hoch – knapp, Höhe nachmessen`;
    case 'ceiling':
      return 'Höher als der Raum';
    case 'overlap':
      return other ? `Stößt an ${other}` : 'Überschneidet sich mit einem Einbau';
    case 'wall':
      return 'Steckt in der Wand';
    case 'outside':
      return 'Außerhalb der Wohnung';
    case 'stairwell':
      return 'Steht im Treppenhaus';
    case 'door':
      return 'Blockiert die Tür';
    case 'doorClearance':
      return 'Steht direkt vor der Tür';
    case 'balconyDoor':
      return 'Blockiert die Balkontür';
    case 'window':
      return 'Verdeckt das Fenster';
    case 'walkway':
      return `Laufweg zu eng (${num(i.message) ?? '?'} cm)`;
    case 'radiator':
      return /nachtspeicher/i.test(i.message) ? 'Nachtspeicher: 30 cm Abstand halten, nichts draufstellen' : 'Heizkörper nicht zustellen (15 cm frei)';
    case 'clearance':
      return `Zu wenig Platz davor (${num(i.message) ?? '?'} cm)`;
  }
}

const rank = { error: 3, warning: 2, info: 1 } as const;

export default function ItemHint({ fixed = false }: { fixed?: boolean }) {
  const it = useStore(selectedItem);
  const items = useStore(activeItems);
  const view = useStore((s) => s.view);
  const skin = useStore((s) => s.skin);
  const dragging = useStore((s) => s.dragging);
  const flash = useStore((s) => s.flash);
  const apt = useStore((s) => s.project.apartment);
  const trashHover = useStore((s) => s.trashHover);
  const v = useValidation();
  const [, tick] = useState(0);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => tick((x) => x + 1), 1700);
    return () => clearTimeout(t);
  }, [flash]);
  if (!it || trashHover) return null;

  const pts = footprintParts(it).flat();
  const minCeil = Math.min(...pts.map((p) => ceilingAt(apt, p)));
  const issues = (v.byItem.get(it.id) ?? []).filter((i) => i.severity !== 'info' || i.kind === 'slopeUncertain').sort((a, b) => rank[b.severity] - rank[a.severity] || Number(b.kind === 'slope') - Number(a.kind === 'slope'));
  const top = issues[0];
  const recentFlash = flash && flash.itemId === it.id && Date.now() - flash.at < 1600;

  let tone: 'error' | 'warning' | 'ok' | 'info' | null = null;
  let text = '';
  let emoji = '';
  if (top && top.severity !== 'info') {
    tone = top.severity === 'error' ? 'error' : 'warning';
    text = shortHint(top, it, items, minCeil);
    emoji = EMOJI[top.kind];
  } else if (recentFlash && !dragging) {
    tone = 'ok';
    text = minCeil < 200 ? `Passt – auch unter der Schräge (${Math.round(minCeil)} cm)` : 'Passt!';
    emoji = '✨';
  } else if (dragging && minCeil < 200 && Number.isFinite(minCeil)) {
    // nur beim Verschieben – sonst steht die Deckenhöhe schon im Bedienfeld
    tone = 'info';
    text = `Dachschräge: hier nur ${Math.round(minCeil)} cm hoch`;
    emoji = '🏠';
  }
  if (!tone) return null;

  // Bildschirmposition: über der Oberkante des Möbels
  const ys = pts.map((p) => p.y);
  const xs = pts.map((p) => p.x);
  const sx = view.x + ((Math.min(...xs) + Math.max(...xs)) / 2) * view.scale;
  const vp = useStore.getState().viewport;
  const rawY = view.y + Math.min(...ys) * view.scale - (skin === 'app' ? 58 : 50);
  const sy = fixed ? (skin === 'app' ? 104 : 44) : skin === 'app' ? Math.min(rawY, vp.h - 240) : rawY;
  const sxx = fixed ? vp.w / 2 : sx;
  const key = `${it.id}-${top?.kind ?? ''}-${tone}`;

  if (skin === 'cad')
    return (
      <div
        key={key}
        className={cx(
          'hint-bubble pointer-events-none absolute z-20 whitespace-nowrap rounded-md border px-2 py-1 font-mono text-[11.5px] shadow-sm',
          tone === 'error' && 'border-red-500/50 bg-white text-red-700 dark:bg-neutral-900 dark:text-red-300',
          tone === 'warning' && 'border-amber-500/50 bg-white text-amber-800 dark:bg-neutral-900 dark:text-amber-200',
          tone === 'ok' && 'border-emerald-500/50 bg-white text-emerald-700 dark:bg-neutral-900 dark:text-emerald-300',
          tone === 'info' && 'border-sky-500/40 bg-white text-sky-800 dark:bg-neutral-900 dark:text-sky-200',
        )}
        style={{ left: sxx, top: Math.max(4, sy + 16), transform: 'translateX(-50%)' }}
      >
        {tone === 'error' ? '✕ ' : tone === 'warning' ? '△ ' : tone === 'ok' ? '✓ ' : 'ⓘ '}
        {text}
      </div>
    );

  return (
    <div
      key={key}
      className={cx(
        'hint-bubble pointer-events-none absolute z-20 max-w-[78vw] rounded-[18px] px-3.5 py-2 text-[13.5px] font-semibold leading-snug shadow-[0_8px_24px_rgba(80,60,140,0.18)]',
        tone === 'error' && 'shake bg-[#ffe3ea] text-[#b8204a]',
        tone === 'warning' && 'bg-[#fff1d1] text-[#9a5b00]',
        tone === 'ok' && 'bg-[#dcf7ea] text-[#1c7a55]',
        tone === 'info' && 'bg-[#fff0e6] text-[#b4552f]',
      )}
      style={{ left: sxx, top: Math.max(6, sy), transform: 'translateX(-50%)' }}
    >
      <span className="mr-1.5">{emoji}</span>
      {text}
      <span
        className={cx(
          'absolute left-1/2 top-full h-0 w-0 -translate-x-1/2 border-x-[8px] border-t-[8px] border-x-transparent',
          tone === 'error' && 'border-t-[#ffe3ea]',
          tone === 'warning' && 'border-t-[#fff1d1]',
          tone === 'ok' && 'border-t-[#dcf7ea]',
          tone === 'info' && 'border-t-[#fff0e6]',
        )}
      />
    </div>
  );
}
