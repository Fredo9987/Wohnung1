import { useEffect, useMemo, useRef, useState } from 'react';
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
import { findFreeSpot } from '../editor/placement';
import { clientToPlan, overTrash } from '../editor/PlanCanvas';
import { snapItem, snapSegments } from '../editor/snap';
import { activeItems } from '../store/useStore';
import { haptic } from './haptics';

const SYNONYMS: [string, string][] = [
  ['sofatisch', 'couchtisch'],
  ['sofa tisch', 'couchtisch'],
  ['wohnzimmertisch', 'couchtisch'],
  ['kaffeetisch', 'couchtisch'],
];

/** Antippen: Möbel an einem freien Platz nahe der Bildmitte einfügen. */
export function addAtFreeSpot(e: CatalogEntry) {
  const s = useStore.getState();
  const near = spawnPoint();
  const p = findFreeSpot(s.project.apartment, activeItems(s), e, near) ?? near;
  s.addItem(e, p);
}

/**
 * Möbel-Karte aus der Bibliothek ziehen (Maus sofort, Finger nach kurzem Halten).
 * upward: Finger nach oben wischen startet sofort das Ziehen (Favoriten-Leiste), seitlich = scrollen.
 */
export function useCardDrag(e: CatalogEntry, onDropped?: () => void, upward = false) {
  const ref = useRef<HTMLDivElement>(null);
  const st = useRef<{ x: number; y: number; id: number; touch: boolean; active: boolean; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tm = (ev: TouchEvent) => {
      if (st.current?.active) ev.preventDefault();
    };
    el.addEventListener('touchmove', tm, { passive: false });
    return () => el.removeEventListener('touchmove', tm);
  }, []);
  const activate = (x: number, y: number, id: number) => {
    const c = st.current;
    if (!c) return;
    c.active = true;
    suppressClick.current = true;
    try {
      ref.current?.setPointerCapture(id);
    } catch {
      /* ignorieren */
    }
    haptic('medium');
    useStore.getState().setLibDrag({ entry: e, x, y });
  };
  const finish = (x: number, y: number) => {
    const c = st.current;
    st.current = null;
    if (c?.timer) clearTimeout(c.timer);
    if (!c?.active) return;
    const s = useStore.getState();
    const trash = overTrash(x, y);
    s.setLibDrag(null);
    s.setTrashHover(false);
    if (trash) return s.showToast('Verworfen');
    const p = s.mode3d ? null : clientToPlan(x, y);
    if (!p) return s.showToast('Zum Platzieren auf den Grundriss ziehen');
    const snapped = s.prefs.snap ? snapItem({ x: p.x, y: p.y, width: e.width, depth: e.depth, rotation: 0 }, snapSegments(s.project.apartment, activeItems(s)), Math.min(14, 11 / s.view.scale), s.prefs.grid) : p;
    const id = s.addItem(e, { x: Math.round(snapped.x), y: Math.round(snapped.y) });
    s.setFlash({ itemId: id, text: 'Passt!' });
    haptic('light');
    onDropped?.();
  };
  return {
    ref,
    onPointerDown: (ev: React.PointerEvent) => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      const touch = ev.pointerType !== 'mouse';
      suppressClick.current = false;
      st.current = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, touch, active: false };
      if (touch) {
        const { clientX, clientY, pointerId } = ev;
        st.current.timer = setTimeout(() => activate(clientX, clientY, pointerId), 260);
      }
    },
    onPointerMove: (ev: React.PointerEvent) => {
      const c = st.current;
      if (!c || c.id !== ev.pointerId) return;
      const moved = Math.hypot(ev.clientX - c.x, ev.clientY - c.y);
      if (!c.active) {
        if (c.touch) {
          const dx = ev.clientX - c.x;
          const dy = ev.clientY - c.y;
          if (upward && dy < -8 && -dy > Math.abs(dx)) {
            if (c.timer) clearTimeout(c.timer);
            activate(ev.clientX, ev.clientY, ev.pointerId);
            return;
          }
          if (moved > 10 && c.timer) {
            clearTimeout(c.timer);
            st.current = null; // Wischen = Liste scrollen
          }
          return;
        }
        if (moved > 5) activate(ev.clientX, ev.clientY, ev.pointerId);
        else return;
      }
      const s = useStore.getState();
      s.setLibDrag({ entry: e, x: ev.clientX, y: ev.clientY });
      s.setTrashHover(overTrash(ev.clientX, ev.clientY));
    },
    onPointerUp: (ev: React.PointerEvent) => finish(ev.clientX, ev.clientY),
    onPointerCancel: () => {
      const c = st.current;
      if (c?.timer) clearTimeout(c.timer);
      st.current = null;
      if (c?.active) {
        useStore.getState().setLibDrag(null);
        useStore.getState().setTrashHover(false);
      }
    },
    onContextMenu: (ev: React.MouseEvent) => ev.preventDefault(),
    wasDragged: () => suppressClick.current,
  };
}

function LibraryCard({ e, onPick, onDropped, children, className }: { e: CatalogEntry; onPick: () => void; onDropped?: () => void; children: React.ReactNode; className: string }) {
  const d = useCardDrag(e, onDropped);
  return (
    <div
      ref={d.ref}
      role="button"
      tabIndex={0}
      onPointerDown={d.onPointerDown}
      onPointerMove={d.onPointerMove}
      onPointerUp={d.onPointerUp}
      onPointerCancel={d.onPointerCancel}
      onContextMenu={d.onContextMenu}
      onClick={() => {
        if (d.wasDragged()) return;
        onPick();
      }}
      onKeyDown={(ev) => ev.key === 'Enter' && onPick()}
      className={className}
      style={{ WebkitTouchCallout: 'none' }}
    >
      {children}
    </div>
  );
}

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
  const setSheet = useStore((s) => s.setSheet);
  const deleteCustom = useStore((s) => s.deleteCustomEntry);
  const theme = useTheme();
  const skin = useStore((s) => s.skin);
  const all = useMemo(() => [...CATALOG, ...custom.map((c) => ({ ...c, category: c.category || 'Eigene Möbel' }))], [custom]);
  const filtered = useMemo(() => {
    // Suchbegriffe mit Synonymen („Sofatisch“ findet Couchtische usw.)
    let t = q.trim().toLowerCase();
    for (const [from, to] of SYNONYMS) if (t.includes(from)) t = t.replace(from, to);
    if (t === 'couch') t = 'sofa';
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
    addAtFreeSpot(e);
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
      {!compact && skin === 'cad' ? (
        <select value={cat ?? ''} onChange={(e) => setCat(e.target.value || null)} className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm font-medium dark:border-white/10 dark:bg-neutral-800" aria-label="Kategorie">
          <option value="">Alle Kategorien</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      ) : (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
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
      )}
      {grouped.map(([c, list]) => (
        <div key={c}>
          <div className="mb-1.5 text-[13px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            {skin === 'app' && <span className="mr-1">{CATEGORY_EMOJI[c]}</span>}
            {c}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
            {list.map((e) => (
              <LibraryCard
                key={e.id}
                e={e}
                onPick={() => pick(e)}
                onDropped={onPicked}
                className={cx('spring group relative flex cursor-pointer flex-col items-center border bg-white p-2 text-center hover:border-accent/40 hover:shadow-sm dark:bg-neutral-800', skin === 'app' ? 'rounded-[22px] border-transparent shadow-[0_4px_14px_rgba(80,60,140,0.08)] dark:bg-[#2a2738]' : 'rounded-md border-black/10 dark:border-white/10')}
              >
                <div className="flex h-16 w-full items-center justify-center">
                  <SymbolThumb symbol={e.symbol} width={e.width} depth={e.depth} color={e.color} dark={theme.dark} params={e.params} size={60} />
                </div>
                <div className="mt-1 line-clamp-2 text-[13px] font-medium leading-tight">{e.name}</div>
                <div className="text-[11px] tabular-nums text-neutral-500">
                  {e.width} × {e.depth} × {e.height} cm
                </div>
                <FavStar id={e.id} />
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
              </LibraryCard>
            ))}
          </div>
        </div>
      ))}
      {grouped.length === 0 && <p className="py-8 text-center text-sm text-neutral-500">Keine Treffer.</p>}
      <p className="pb-2 text-xs text-neutral-500">{compact ? 'Antippen = an freier Stelle einfügen · gedrückt halten und auf den Grundriss ziehen = genau dort platzieren.' : 'Klicken = an freier Stelle einfügen · auf den Grundriss ziehen = genau dort platzieren.'} Höhen sind typische Standardwerte und gelten als ungesichert, bis du ein gemessenes Maß einträgst.</p>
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

/** ⭐ an der Möbel-Karte: Favorit für die Leiste am Handy. */
export function FavStar({ id }: { id: string }) {
  const fav = useStore((s) => s.prefs.favorites.includes(id));
  return (
    <button
      type="button"
      aria-label={fav ? 'Aus Favoriten entfernen' : 'Zu Favoriten'}
      aria-pressed={fav}
      className={cx('absolute left-1 top-1 flex h-8 w-8 items-center justify-center rounded-full text-[17px] transition', fav ? 'opacity-100' : 'opacity-40 grayscale hover:opacity-80')}
      onPointerDown={(ev) => ev.stopPropagation()}
      onClick={(ev) => {
        ev.stopPropagation();
        const s = useStore.getState();
        const list = s.prefs.favorites;
        s.setPrefs({ favorites: fav ? list.filter((x) => x !== id) : [...list, id] });
        haptic('light');
        s.showToast(fav ? 'Aus den Favoriten entfernt' : '⭐ In der Favoriten-Leiste');
      }}
    >
      ⭐
    </button>
  );
}
