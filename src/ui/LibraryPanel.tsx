import { useMemo, useState } from 'react';
import { CATALOG } from '../data/catalog';
import { CATEGORIES, type CatalogEntry } from '../model/types';
import { useStore } from '../store/useStore';
import { SymbolThumb } from './SymbolThumb';
import { IconPlus, IconSearch, IconTrash } from './icons';
import { cx } from './components';
import { roomAt } from '../checks/validate';
import { labelPoint } from '../render/planData';
import { useTheme } from './useTheme';
import { CATEGORY_EMOJI } from './AppExtras';

/** Einfügepunkt: Bildmitte, falls in einem möblierbaren Raum, sonst Mitte des nächsten Raums. */
export function spawnPoint() {
  const s = useStore.getState();
  const { view, viewport } = s;
  const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
  const c = { x: (viewport.w / 2 - view.x) / view.scale, y: ((isDesktop ? viewport.h / 2 : viewport.h * 0.35) - view.y) / view.scale };
  const rooms = s.project.apartment.rooms.filter((r) => r.furnishable);
  const r = roomAt(rooms, c);
  if (r) return c;
  let best = c;
  let bd = Infinity;
  for (const room of rooms) {
    const p = labelPoint(room.polygon);
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

export default function LibraryPanel({ onPicked, compact }: { onPicked?: () => void; compact?: boolean }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const custom = useStore((s) => s.project.customCatalog);
  const addItem = useStore((s) => s.addItem);
  const setSheet = useStore((s) => s.setSheet);
  const deleteCustom = useStore((s) => s.deleteCustomEntry);
  const theme = useTheme();
  const skin = useStore((s) => s.skin);
  const all = useMemo(() => [...CATALOG, ...custom.map((c) => ({ ...c, category: c.category || 'Eigene Möbel' }))], [custom]);
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return all.filter((e) => (!cat || e.category === cat || (cat === 'Eigene Möbel' && e.custom)) && (!t || e.name.toLowerCase().includes(t) || e.category.toLowerCase().includes(t)));
  }, [all, q, cat]);
  const grouped = useMemo(() => {
    const m = new Map<string, CatalogEntry[]>();
    for (const e of filtered) {
      const k = e.custom ? 'Eigene Möbel' : e.category;
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return CATEGORIES.filter((c) => m.has(c)).map((c) => [c, m.get(c)!] as const);
  }, [filtered]);

  const pick = (e: CatalogEntry) => {
    addItem(e, spawnPoint());
    onPicked?.();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <label className="flex h-11 flex-1 items-center gap-2 rounded-xl bg-black/[0.05] px-3 dark:bg-white/10">
          <IconSearch size={18} className="text-neutral-400" />
          <input className="w-full bg-transparent text-[16px] outline-none" placeholder="Möbel suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button type="button" onClick={() => setSheet('custom')} className="flex h-11 items-center gap-1 rounded-xl bg-accent px-3 text-sm font-medium text-white dark:bg-accent-dark dark:text-black" title="Eigenes Möbel anlegen">
          <IconPlus size={18} /> Eigenes
        </button>
      </div>
      <div className={cx('-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1', !compact && 'lg:flex-wrap lg:overflow-visible')}>
        <Chip active={!cat} onClick={() => setCat(null)}>
          Alle
        </Chip>
        {CATEGORIES.map((c) => (
          <Chip key={c} active={cat === c} onClick={() => setCat(cat === c ? null : c)}>
            {skin === 'app' && <span className="mr-1">{CATEGORY_EMOJI[c]}</span>}
            {c}
          </Chip>
        ))}
      </div>
      {grouped.map(([c, list]) => (
        <div key={c}>
          <div className="mb-1.5 text-[13px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            {skin === 'app' && <span className="mr-1">{CATEGORY_EMOJI[c]}</span>}
            {c}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
            {list.map((e) => (
              <div
                key={e.id}
                role="button"
                tabIndex={0}
                draggable
                onDragStart={(ev) => ev.dataTransfer.setData('text/x-wohnplaner-catalog', e.id)}
                onClick={() => pick(e)}
                onKeyDown={(ev) => ev.key === 'Enter' && pick(e)}
                className={cx('spring group relative flex cursor-pointer flex-col items-center border bg-white p-2 text-center hover:border-accent/40 hover:shadow-sm dark:bg-neutral-800', skin === 'app' ? 'rounded-[22px] border-transparent shadow-[0_4px_14px_rgba(80,60,140,0.08)] dark:bg-[#2a2738]' : 'rounded-md border-black/10 dark:border-white/10')}
              >
                <div className="flex h-16 w-full items-center justify-center">
                  <SymbolThumb symbol={e.symbol} width={e.width} depth={e.depth} color={e.color} dark={theme.dark} params={e.params} size={60} />
                </div>
                <div className="mt-1 line-clamp-2 text-[13px] font-medium leading-tight">{e.name}</div>
                <div className="text-[11px] tabular-nums text-neutral-500">
                  {e.width} × {e.depth} × {e.height} cm
                </div>
                {e.custom && (
                  <button
                    type="button"
                    aria-label="Eigenes Möbel löschen"
                    className="absolute right-1 top-1 rounded-lg p-1 text-neutral-400 hover:text-red-500"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (confirm(`„${e.name}“ aus der Bibliothek entfernen?`)) deleteCustom(e.id);
                    }}
                  >
                    <IconTrash size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      {grouped.length === 0 && <p className="py-8 text-center text-sm text-neutral-500">Keine Treffer.</p>}
      <p className="pb-2 text-xs text-neutral-500">Tippen fügt das Möbel in der Bildmitte ein{compact ? '' : ' – am Mac auch per Drag & Drop'}. Höhen sind typische Standardwerte und gelten als ungesichert, bis du ein gemessenes Maß einträgst.</p>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx('spring h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium', active ? 'bg-neutral-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] text-neutral-700 dark:bg-white/10 dark:text-neutral-200')}
    >
      {children}
    </button>
  );
}
