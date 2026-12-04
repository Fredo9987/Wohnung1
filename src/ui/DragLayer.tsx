import { useMemo } from 'react';
import { activeItems, useStore } from '../store/useStore';
import { symbolPrims } from '../render/symbols';
import { primToSvg } from '../render/svgPrims';
import { clientToPlan } from '../editor/PlanCanvas';
import { fitsAt } from '../editor/placement';
import { useTheme } from './useTheme';
import { cx } from './components';

/** Vorschau des Möbels unter dem Finger, maßstäblich, sobald es über dem Grundriss ist. */
export function DragGhost() {
  const d = useStore((s) => s.libDrag);
  const view = useStore((s) => s.view);
  const trash = useStore((s) => s.trashHover);
  const mode3d = useStore((s) => s.mode3d);
  const skin = useStore((s) => s.skin);
  const theme = useTheme();
  const apt = useStore((s) => s.project.apartment);
  const items = useStore(activeItems);
  const svg = useMemo(() => (d ? symbolPrims(d.entry.symbol, d.entry.width, d.entry.depth, { color: d.entry.color, dark: theme.dark, params: d.entry.params }).map(primToSvg).join('') : ''), [d?.entry, theme.dark]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return null;
  const p = mode3d ? null : clientToPlan(d.x, d.y);
  const onPlan = !!p && !trash;
  const ok = onPlan && fitsAt(apt, items, d.entry, p!);
  const w = onPlan ? d.entry.width * view.scale : 64;
  const h = onPlan ? d.entry.depth * view.scale : 64 * (d.entry.depth / d.entry.width);
  const vb = `${-d.entry.width / 2} ${-d.entry.depth / 2} ${d.entry.width} ${d.entry.depth}`;
  return (
    <div className="pointer-events-none fixed z-[70]" style={{ left: d.x, top: d.y, transform: 'translate(-50%, -50%)' }}>
      <div
        className={cx('transition-[filter,opacity] duration-150', trash && 'opacity-40')}
        style={{ width: w, height: h, filter: onPlan ? (ok ? 'drop-shadow(0 6px 10px rgba(40,30,90,0.35))' : 'drop-shadow(0 0 0 #f0597a) drop-shadow(0 0 3px #f0597a)') : 'drop-shadow(0 8px 14px rgba(40,30,90,0.35))' }}
      >
        <svg width={w} height={h} viewBox={vb} preserveAspectRatio="none" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <div className={cx('absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-semibold shadow', skin === 'app' ? '' : 'font-mono', trash ? 'bg-[#ffe3ea] text-[#b8204a]' : !onPlan ? 'bg-white/95 text-neutral-600' : ok ? 'bg-[#dcf7ea] text-[#1c7a55]' : 'bg-[#fff1d1] text-[#9a5b00]')}>
        {trash ? '🗑️ Loslassen = verwerfen' : !onPlan ? 'Auf den Grundriss ziehen' : ok ? '✨ Hier ist Platz – loslassen' : '⚠️ Hier wird es eng – trotzdem möglich'}
      </div>
    </div>
  );
}

/** Papierkorb: am Handy ersetzt er beim Ziehen die Favoriten-Leiste unten, am Computer kleine Pille. */
export function TrashZone() {
  const dragging = useStore((s) => s.dragging);
  const lifted = useStore((s) => s.liftedId);
  const lib = useStore((s) => s.libDrag);
  const hover = useStore((s) => s.trashHover);
  const skin = useStore((s) => s.skin);
  const visible = (dragging && !!lifted) || !!lib;
  if (skin === 'app')
    return (
      <div
        id="trash-zone"
        className={cx(
          'pointer-events-none fixed inset-x-3 z-[65] flex h-[70px] items-center justify-center gap-2 rounded-[26px] text-[16px] font-bold shadow-[0_10px_30px_rgba(80,40,60,0.25)]',
          hover ? 'bg-[#f0597a] text-white' : 'bg-[#ffe3ea] text-[#b8204a] dark:bg-[#4a2533] dark:text-[#ffb3c4]',
        )}
        style={{
          bottom: 'max(8px, env(safe-area-inset-bottom))',
          transform: `translateY(${visible ? 0 : 120}px) scale(${hover ? 1.04 : 1})`,
          opacity: visible ? 1 : 0,
          transition: 'transform 320ms var(--spring), opacity 160ms ease, background-color 150ms ease',
        }}
        aria-hidden={!visible}
      >
        <span className={cx('text-[28px] transition-transform', hover && 'rotate-[-12deg] scale-110')}>🗑️</span>
        {hover ? 'Loslassen = löschen' : lib ? 'Hierher = verwerfen' : 'Zum Löschen hierher ziehen'}
      </div>
    );
  return (
    <div
      id="trash-zone"
      className={cx(
        'pointer-events-none fixed left-1/2 z-[65] flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-5 font-mono text-[12.5px] font-bold shadow-[0_10px_30px_rgba(80,40,60,0.25)]',
        hover ? 'bg-[#f0597a] text-white' : 'bg-white/95 text-[#b8204a] dark:bg-[#2a2738]',
      )}
      style={{
        bottom: 48,
        transform: `translateX(-50%) translateY(${visible ? 0 : 160}px) scale(${hover ? 1.12 : 1})`,
        opacity: visible ? 1 : 0,
        transition: 'transform 380ms var(--spring), opacity 200ms ease, background-color 150ms ease',
      }}
      aria-hidden={!visible}
    >
      <span className={cx('text-2xl transition-transform', hover && 'rotate-[-12deg]')}>🗑️</span>
      {hover ? 'Loslassen = löschen' : 'Zum Löschen hierher'}
    </div>
  );
}
