import { useEffect, useMemo, useRef } from 'react';
import { CATALOG, catalogById } from '../data/catalog';
import type { CatalogEntry, FurnitureItem } from '../model/types';
import { selectedItem, useStore } from '../store/useStore';
import { stageRefGlobal, useDragPoint } from '../editor/PlanCanvas';
import { addAtFreeSpot, useCardDrag } from './LibraryPanel';
import { SymbolThumb } from './SymbolThumb';
import { IconCopy, IconLock, IconRotate, IconRotateL, IconTrash, IconUnlock } from './icons';
import { useTheme } from './useTheme';
import { cx } from './components';
import { haptic } from './haptics';

const DEFAULT_FAVS = ['sofa-3', 'armchair', 'coffee-table', 'bed-160', 'nightstand', 'wardrobe-100', 'desk-140', 'office-chair', 'dining-round-80', 'chair', 'shelf-kallax-2x4', 'lowboard-160', 'plant-medium', 'floor-lamp', 'rug-160x230'];

const shortName = (n: string) =>
  n
    .replace(/\s*\(.*\)/, '')
    .replace(/\s+[\dØ].*$/, '')
    .trim();

const bar = 'flex h-[70px] items-center gap-1 rounded-[26px] bg-white/95 p-1.5 shadow-[0_8px_30px_rgba(80,60,140,0.16)] backdrop-blur-xl dark:bg-[#2a2738]/95';
const sideBtn = 'spring flex h-[58px] w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[10.5px] font-bold text-[#8a83a0]';

/** Untere Leiste am Handy: Favoriten (antippen = einfügen, nach oben ziehen = genau platzieren) oder – bei Auswahl – Möbel-Werkzeuge. */
export function MobileBottom({ onMenu, onDetails, menuActive }: { onMenu: () => void; onDetails: () => void; menuActive: boolean }) {
  const lib = useStore((s) => s.libDrag);
  const dragging = useStore((s) => s.dragging);
  const lifted = useStore((s) => s.liftedId);
  const it = useStore(selectedItem);
  const tool = useStore((s) => s.tool);
  const hidden = !!lib || (dragging && !!lifted);
  return (
    <div className={cx('transition-[opacity,transform] duration-200', hidden && 'pointer-events-none translate-y-3 opacity-0')}>
      {it && tool === 'select' ? <SelectionBar it={it} onDetails={onDetails} /> : <FavoritesDock onMenu={onMenu} menuActive={menuActive} />}
    </div>
  );
}

function FavoritesDock({ onMenu, menuActive }: { onMenu: () => void; menuActive: boolean }) {
  const favs = useStore((s) => s.prefs.favorites);
  const recent = useStore((s) => s.prefs.recent);
  const custom = useStore((s) => s.project.customCatalog);
  const sheet = useStore((s) => s.sheet);
  const own = favs.length > 0;
  const entries = useMemo(() => {
    const ids = own ? favs : [...recent, ...DEFAULT_FAVS];
    const seen = new Set<string>();
    const out: CatalogEntry[] = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const e = catalogById(id, custom) ?? CATALOG.find((c) => c.id === id);
      if (e) out.push(e);
    }
    return own ? out : out.slice(0, 14);
  }, [favs, recent, custom, own]);
  return (
    <div className={bar}>
      <button type="button" aria-label="Menü" onClick={onMenu} className={cx(sideBtn, menuActive && 'bg-pastel-lilac text-[#5b47d6] dark:bg-[#3b3360] dark:text-[#cfc6ff]')}>
        <span className="text-[22px] leading-none">☰</span>
        Menü
      </button>
      <div className="relative min-w-0 flex-1">
        <div className="no-scrollbar flex gap-1 overflow-x-auto overscroll-x-contain" style={{ touchAction: 'pan-x' }}>
          {entries.map((e) => (
            <DockTile key={e.id} e={e} />
          ))}
        </div>
        {!own && <span className="pointer-events-none absolute -top-[22px] left-1 whitespace-nowrap rounded-full bg-white/90 px-2 text-[10.5px] font-semibold text-[#8a83a0] shadow-sm dark:bg-[#2a2738]/90">Vorschläge – eigene per ⭐ unter „Alle“</span>}
      </div>
      <button type="button" aria-label="Alle Möbel" onClick={() => useStore.getState().setSheet(sheet === 'library' ? 'none' : 'library')} className={cx(sideBtn, sheet === 'library' && 'bg-pastel-lilac text-[#5b47d6] dark:bg-[#3b3360] dark:text-[#cfc6ff]')}>
        <span className="text-[24px] leading-none">＋</span>
        Alle
      </button>
    </div>
  );
}

function DockTile({ e }: { e: CatalogEntry }) {
  const theme = useTheme();
  const d = useCardDrag(e, undefined, true);
  return (
    <div
      ref={d.ref}
      role="button"
      tabIndex={0}
      aria-label={`${e.name} einfügen`}
      onPointerDown={d.onPointerDown}
      onPointerMove={d.onPointerMove}
      onPointerUp={d.onPointerUp}
      onPointerCancel={d.onPointerCancel}
      onContextMenu={d.onContextMenu}
      onClick={() => {
        if (d.wasDragged()) return;
        addAtFreeSpot(e);
        haptic('light');
      }}
      className="spring flex h-[58px] w-[60px] shrink-0 select-none flex-col items-center justify-center rounded-[18px] bg-black/[0.03] active:scale-95 dark:bg-white/5"
      style={{ WebkitTouchCallout: 'none', touchAction: 'pan-x' }}
    >
      <SymbolThumb symbol={e.symbol} width={e.width} depth={e.depth} color={e.color} dark={theme.dark} params={e.params} size={34} />
      <span className="mt-0.5 w-full truncate px-0.5 text-center text-[9.5px] font-semibold leading-tight text-[#5b5470] dark:text-[#cfc6ff]">{shortName(e.name)}</span>
    </div>
  );
}

/** Kompakte Werkzeugleiste für das ausgewählte Möbel – der Plan bleibt sichtbar. */
function SelectionBar({ it, onDetails }: { it: FurnitureItem; onDetails: () => void }) {
  const s = useStore.getState();
  const btn = 'spring flex h-[58px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[10px] font-bold active:scale-95';
  return (
    <div className={bar}>
      <button type="button" onClick={onDetails} className="spring flex h-[58px] min-w-0 flex-[1.6] flex-col items-start justify-center rounded-[18px] bg-black/[0.03] px-2.5 text-left active:scale-95 dark:bg-white/5">
        <span className="w-full truncate text-[12.5px] font-bold">{it.name}</span>
        <span className="text-[10.5px] font-semibold text-accent dark:text-accent-dark">Details ›</span>
      </button>
      <button type="button" aria-label="Nach links drehen" className={cx(btn, 'text-[#5b5470] dark:text-[#e9e4ff]')} onClick={() => s.rotateItem(it.id, -90)}>
        <IconRotateL size={20} />
        −90°
      </button>
      <button type="button" aria-label="Nach rechts drehen" className={cx(btn, 'text-[#5b5470] dark:text-[#e9e4ff]')} onClick={() => s.rotateItem(it.id, 90)}>
        <IconRotate size={20} />
        +90°
      </button>
      <button type="button" aria-label="Duplizieren" className={cx(btn, 'text-[#5b5470] dark:text-[#e9e4ff]')} onClick={() => s.duplicateItem(it.id)}>
        <IconCopy size={20} />
        Kopie
      </button>
      <button type="button" aria-label={it.locked ? 'Entsperren' : 'Sperren'} className={cx(btn, 'text-[#5b5470] dark:text-[#e9e4ff]')} onClick={() => s.updateItem(it.id, { locked: !it.locked })}>
        {it.locked ? <IconUnlock size={20} /> : <IconLock size={20} />}
        {it.locked ? 'Lösen' : 'Sperren'}
      </button>
      <button
        type="button"
        aria-label="Löschen"
        className={cx(btn, 'text-[#d23a5a]')}
        onClick={() => {
          s.deleteItem(it.id);
          haptic('medium');
          s.showToast(`🗑️ ${it.name} gelöscht – ↶ macht es rückgängig`);
        }}
      >
        <IconTrash size={20} />
        Löschen
      </button>
    </div>
  );
}

const LOUPE = 132;
const ZOOM = 2;

/** Lupe über dem Finger beim Ziehen: zeigt vergrößert, wo das Möbel landet. */
export function DragLoupe() {
  const lib = useStore((s) => s.libDrag);
  const dragging = useStore((s) => s.dragging);
  const lifted = useStore((s) => s.liftedId);
  const finger = useDragPoint((s) => s.p);
  const mode3d = useStore((s) => s.mode3d);
  const trash = useStore((s) => s.trashHover);
  const theme = useTheme();
  const ref = useRef<HTMLCanvasElement>(null);
  const pt = lib ? { x: lib.x, y: lib.y } : dragging && lifted ? finger : null;
  const active = !!pt && !mode3d && !trash;

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const cv = ref.current;
      const stage = stageRefGlobal.current;
      if (!cv || !stage) return;
      const s = useStore.getState();
      const rect = stage.container().getBoundingClientRect();
      // Mittelpunkt: das gezogene Möbel (bzw. die Vorschau aus der Leiste)
      let cx: number;
      let cy: number;
      if (s.libDrag) {
        cx = s.libDrag.x - rect.left;
        cy = s.libDrag.y - rect.top;
      } else {
        const it = selectedItem(s);
        if (!it) return;
        cx = s.view.x + it.x * s.view.scale;
        cy = s.view.y + it.y * s.view.scale;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const W = Math.round(LOUPE * dpr);
      if (cv.width !== W) {
        cv.width = W;
        cv.height = W;
      }
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, W, W);
      const sw = LOUPE / ZOOM;
      for (const layer of stage.getLayers()) {
        const src = layer.getNativeCanvasElement();
        const pr = src.width / Math.max(1, rect.width);
        ctx.drawImage(src, (cx - sw / 2) * pr, (cy - sw / 2) * pr, sw * pr, sw * pr, 0, 0, W, W);
      }
      if (s.libDrag) {
        // Umriss des neuen Möbels (die Vorschau selbst liegt außerhalb der Zeichenfläche)
        const k = s.view.scale * ZOOM * dpr;
        const w = s.libDrag.entry.width * k;
        const h = s.libDrag.entry.depth * k;
        ctx.fillStyle = 'rgba(109,92,232,0.18)';
        ctx.strokeStyle = '#6d5ce8';
        ctx.lineWidth = 2 * dpr;
        ctx.setLineDash([5 * dpr, 4 * dpr]);
        ctx.fillRect(W / 2 - w / 2, W / 2 - h / 2, w, h);
        ctx.strokeRect(W / 2 - w / 2, W / 2 - h / 2, w, h);
        ctx.setLineDash([]);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [active, theme.bg]);

  if (!active || !pt) return null;
  const above = pt.y - 150 - LOUPE / 2 > 70;
  const left = above ? pt.x - LOUPE / 2 : pt.x + (pt.x > window.innerWidth / 2 ? -LOUPE - 50 : 50);
  const top = above ? pt.y - 150 - LOUPE / 2 : pt.y - LOUPE / 2;
  return (
    <div className="pointer-events-none fixed z-[75] overflow-hidden rounded-full border-[3px] border-white shadow-[0_10px_30px_rgba(40,30,90,0.35)] dark:border-[#3b3360]" style={{ left: Math.max(6, Math.min(window.innerWidth - LOUPE - 6, left)), top, width: LOUPE, height: LOUPE }}>
      <canvas ref={ref} style={{ width: LOUPE, height: LOUPE, display: 'block' }} />
      <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#6d5ce8]" />
    </div>
  );
}
