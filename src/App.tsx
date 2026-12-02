import { useEffect, useState } from 'react';
import PlanCanvas, { fitView, zoomCenter } from './editor/PlanCanvas';
import { selectedItem, useStore, type Sheet } from './store/useStore';
import { useValidation } from './editor/validation';
import { useTheme } from './ui/useTheme';
import LibraryPanel from './ui/LibraryPanel';
import PropertiesPanel, { ItemQuickActions, selectionTitle } from './ui/PropertiesPanel';
import { CustomFurnitureDialog, FurnitureList, GeometryEditor, HelpPanel, IssuesPanel, ProjectPanel, VariantsPanel, ViewPanel } from './ui/Panels';
import { BottomSheet, IconButton, cx } from './ui/components';
import { IconExpand, IconFit, IconLayers, IconMinus, IconMore, IconPlus, IconRedo, IconRuler, IconShrink, IconSofa, IconUndo, IconWarn, IconGrid, IconTrash, IconHelp } from './ui/icons';

function useIsDesktop() {
  const q = '(min-width: 1024px)';
  const [d, setD] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const fn = () => setD(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return d;
}

const SHEET_TITLES: Partial<Record<Sheet, string>> = {
  library: 'Möbel hinzufügen',
  view: 'Ansicht',
  variants: 'Einrichtungsvarianten',
  more: 'Projekt',
  list: 'Möbelliste & Kosten',
  geometry: 'Grundriss bearbeiten',
  issues: 'Prüfergebnisse',
  help: 'Hilfe & Annahmen',
};

function SheetContent({ sheet, close }: { sheet: Sheet; close: () => void }) {
  switch (sheet) {
    case 'library':
      return <LibraryPanel compact onPicked={() => useStore.getState().setSheet('props')} />;
    case 'props':
      return <PropertiesPanel />;
    case 'view':
      return <ViewPanel />;
    case 'variants':
      return <VariantsPanel onDone={close} />;
    case 'more':
      return <ProjectPanel />;
    case 'list':
      return <FurnitureList />;
    case 'geometry':
      return <GeometryEditor />;
    case 'issues':
      return <IssuesPanel onPick={() => useStore.getState().setSheet('props')} />;
    case 'help':
      return <HelpPanel />;
    default:
      return null;
  }
}

export default function App() {
  useTheme();
  const isDesktop = useIsDesktop();
  const sheet = useStore((s) => s.sheet);
  const setSheet = useStore((s) => s.setSheet);
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const focusMode = useStore((s) => s.focusMode);
  const toast = useStore((s) => s.toast);
  const selection = useStore((s) => s.selection);
  const item = useStore(selectedItem);
  const layoutName = useStore((s) => s.project.layouts.find((l) => l.id === s.project.activeLayoutId)?.name ?? '');
  const measurements = useStore((s) => s.measurements.length);
  const pendingMeasure = useStore((s) => s.pendingMeasure);
  const validation = useValidation();
  const errorCount = validation.issues.filter((i) => i.severity === 'error').length;
  const warnCount = validation.issues.filter((i) => i.severity === 'warning').length;
  useStore((s) => s.project); // für Titel-Aktualisierung

  // Tastenkürzel (Mac)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const s = useStore.getState();
      const mod = e.metaKey || e.ctrlKey;
      const it = selectedItem(s);
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        s.redo();
      } else if (mod && e.key.toLowerCase() === 'd' && it) {
        e.preventDefault();
        s.duplicateItem(it.id);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && it) {
        e.preventDefault();
        s.deleteItem(it.id);
      } else if (e.key === 'Escape') {
        if (s.tool === 'measure') s.setTool('select');
        else s.select(null);
      } else if (e.key.toLowerCase() === 'r' && it && !mod) {
        s.rotateItem(it.id, e.shiftKey ? 15 : 90);
      } else if (e.key.toLowerCase() === 'm' && !mod) {
        s.setTool(s.tool === 'measure' ? 'select' : 'measure');
      } else if (e.key.toLowerCase() === 'f' && !mod) {
        s.setView(fitView(s.viewport.w, s.viewport.h));
      } else if (it && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        s.updateItem(it.id, { x: it.x + dx, y: it.y + dy });
      } else if ((e.key === '+' || e.key === '=') && !mod) zoomCenter(1.25);
      else if (e.key === '-' && !mod) zoomCenter(0.8);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleFullscreen = async () => {
    const s = useStore.getState();
    const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    const canFs = !!(el.requestFullscreen || el.webkitRequestFullscreen);
    if (!s.focusMode) {
      s.setFocusMode(true);
      if (canFs && !(document.fullscreenElement || doc.webkitFullscreenElement)) {
        try {
          if (el.requestFullscreen) await el.requestFullscreen();
          else el.webkitRequestFullscreen?.();
        } catch {
          /* iPhone Safari: nur Fokusmodus */
        }
      }
    } else {
      s.setFocusMode(false);
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      else if (doc.webkitFullscreenElement) doc.webkitExitFullscreen?.();
    }
  };

  const fit = () => {
    const s = useStore.getState();
    s.setView(fitView(s.viewport.w, s.viewport.h));
  };

  const issuesBadge = errorCount || warnCount ? errorCount + warnCount : undefined;

  // ------------------------------------------------------------ Desktop
  if (isDesktop) {
    const rightTab: Sheet = sheet === 'none' || sheet === 'library' || sheet === 'custom' ? 'props' : sheet;
    const tabs: [Sheet, string][] = [
      ['props', 'Eigenschaften'],
      ['issues', `Prüfung${issuesBadge ? ` (${issuesBadge})` : ''}`],
      ['variants', 'Varianten'],
      ['list', 'Liste'],
      ['view', 'Ansicht'],
      ['geometry', 'Grundriss'],
      ['more', 'Projekt'],
      ['help', 'Hilfe'],
    ];
    return (
      <div className="flex h-full flex-col bg-[#f6f5f2] text-neutral-900 dark:bg-[#151618] dark:text-neutral-100">
        {!focusMode && (
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-black/5 px-4 dark:border-white/10">
            <div className="mr-2 flex items-center gap-2">
              <img src="icons/favicon.svg" alt="" className="h-7 w-7" />
              <span className="font-semibold">Wohnungsplaner</span>
            </div>
            <button type="button" onClick={() => setSheet('variants')} className="rounded-xl bg-black/[0.05] px-3 py-1.5 text-sm font-medium dark:bg-white/10">
              {layoutName} ▾
            </button>
            <div className="mx-2 h-6 w-px bg-black/10 dark:bg-white/10" />
            <IconButton label="Rückgängig (⌘Z)" onClick={undo} disabled={!past}>
              <IconUndo />
            </IconButton>
            <IconButton label="Wiederholen (⇧⌘Z)" onClick={redo} disabled={!future}>
              <IconRedo />
            </IconButton>
            <IconButton label="Messen (M)" active={tool === 'measure'} onClick={() => setTool(tool === 'measure' ? 'select' : 'measure')}>
              <IconRuler />
            </IconButton>
            {measurements > 0 && (
              <IconButton label="Messungen löschen" onClick={() => useStore.getState().clearMeasurements()}>
                <IconTrash />
              </IconButton>
            )}
            <div className="flex-1" />
            <IconButton label="Prüfergebnisse" onClick={() => setSheet('issues')} badge={issuesBadge}>
              <IconWarn />
            </IconButton>
            <IconButton label="Vollbild" onClick={toggleFullscreen}>
              <IconExpand />
            </IconButton>
          </header>
        )}
        <div className="flex min-h-0 flex-1">
          {!focusMode && (
            <aside className="w-[300px] shrink-0 overflow-y-auto border-r border-black/5 p-3 dark:border-white/10 xl:w-[330px]">
              <LibraryPanel />
            </aside>
          )}
          <main className="relative min-w-0 flex-1">
            <PlanCanvas />
            <CanvasOverlay fit={fit} toggleFullscreen={toggleFullscreen} focusMode={focusMode} desktop pendingMeasure={!!pendingMeasure} />
          </main>
          {!focusMode && (
            <aside className="flex w-[360px] shrink-0 flex-col border-l border-black/5 dark:border-white/10 xl:w-[390px]">
              <div className="flex flex-wrap gap-1 border-b border-black/5 p-2 dark:border-white/10">
                {tabs.map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setSheet(k)} className={cx('h-8 rounded-lg px-2.5 text-[13px] font-medium', rightTab === k ? 'bg-neutral-900 text-white dark:bg-white dark:text-black' : 'hover:bg-black/5 dark:hover:bg-white/10')}>
                    {l}
                  </button>
                ))}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {rightTab === 'props' && selection && <h2 className="mb-2 text-lg font-semibold">{selectionTitle()}</h2>}
                <SheetContent sheet={rightTab} close={() => setSheet('props')} />
              </div>
            </aside>
          )}
        </div>
        <CustomFurnitureDialog open={sheet === 'custom'} onClose={() => setSheet('none')} />
        <Toast text={toast} />
      </div>
    );
  }

  // ------------------------------------------------------------ iPhone / Mobil
  const navItems: { key: string; label: string; icon: React.ReactNode; onClick: () => void; active: boolean; badge?: number }[] = [
    { key: 'lib', label: 'Möbel', icon: <IconSofa />, onClick: () => setSheet(sheet === 'library' ? 'none' : 'library'), active: sheet === 'library' },
    { key: 'view', label: 'Ansicht', icon: <IconGrid />, onClick: () => setSheet(sheet === 'view' ? 'none' : 'view'), active: sheet === 'view' },
    { key: 'measure', label: 'Messen', icon: <IconRuler />, onClick: () => setTool(tool === 'measure' ? 'select' : 'measure'), active: tool === 'measure' },
    { key: 'variants', label: 'Varianten', icon: <IconLayers />, onClick: () => setSheet(sheet === 'variants' ? 'none' : 'variants'), active: sheet === 'variants' },
    { key: 'more', label: 'Mehr', icon: <IconMore />, onClick: () => setSheet(['more', 'list', 'geometry', 'help'].includes(sheet) ? 'none' : 'more'), active: ['more', 'list', 'geometry', 'help'].includes(sheet) },
  ];
  const sheetOpen = sheet !== 'none' && sheet !== 'custom' && !(sheet === 'props' && !selection);
  return (
    <div className="flex h-full flex-col bg-[#f6f5f2] text-neutral-900 dark:bg-[#151618] dark:text-neutral-100">
      {!focusMode && (
        <header className="z-20 flex shrink-0 items-center gap-1 px-2 pb-1" style={{ paddingTop: 'max(6px, env(safe-area-inset-top))' }}>
          <button type="button" onClick={() => setSheet('variants')} className="min-w-0 flex-1 truncate rounded-xl px-2 py-2 text-left text-[15px] font-semibold">
            {layoutName} <span className="text-neutral-400">▾</span>
          </button>
          <IconButton label="Rückgängig" onClick={undo} disabled={!past}>
            <IconUndo />
          </IconButton>
          <IconButton label="Wiederholen" onClick={redo} disabled={!future}>
            <IconRedo />
          </IconButton>
          <IconButton label="Prüfergebnisse" onClick={() => setSheet('issues')} badge={issuesBadge}>
            <IconWarn />
          </IconButton>
        </header>
      )}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        <PlanCanvas />
        <CanvasOverlay fit={fit} toggleFullscreen={toggleFullscreen} focusMode={focusMode} pendingMeasure={!!pendingMeasure} />
      </main>
      {!focusMode && (
        <nav className="z-30 flex shrink-0 items-stretch justify-around border-t border-black/5 bg-white/90 backdrop-blur-xl dark:border-white/10 dark:bg-neutral-900/90" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          {navItems.map((n) => (
            <button key={n.key} type="button" onClick={n.onClick} className={cx('flex h-[54px] flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium', n.active ? 'text-accent dark:text-accent-dark' : 'text-neutral-500 dark:text-neutral-400')}>
              {n.icon}
              {n.label}
            </button>
          ))}
        </nav>
      )}
      <BottomSheet
        open={sheetOpen}
        onClose={() => {
          if (sheet === 'props') useStore.getState().select(null);
          setSheet('none');
        }}
        initial={sheet === 'props' ? 'peek' : sheet === 'library' || sheet === 'geometry' || sheet === 'list' ? 'full' : 'half'}
        bottom={focusMode ? 0 : 55}
        contentKey={sheet}
        title={sheet === 'props' ? selectionTitle() : SHEET_TITLES[sheet]}
      >
        {sheet === 'props' && item ? (
          <>
            <ItemQuickActions it={item} />
            <div className="mt-4">
              <PropertiesPanel />
            </div>
          </>
        ) : (
          <SheetContent sheet={sheet} close={() => setSheet('none')} />
        )}
      </BottomSheet>
      <CustomFurnitureDialog open={sheet === 'custom'} onClose={() => setSheet('library')} />
      <Toast text={toast} />
    </div>
  );
}

function CanvasOverlay({ fit, toggleFullscreen, focusMode, desktop, pendingMeasure }: { fit: () => void; toggleFullscreen: () => void; focusMode: boolean; desktop?: boolean; pendingMeasure: boolean }) {
  const tool = useStore((s) => s.tool);
  const measurements = useStore((s) => s.measurements.length);
  const apt = useStore((s) => s.project.apartment);
  const estimated = apt.rooms.some((r) => r.source === 'estimated');
  const btn = 'flex h-11 w-11 items-center justify-center rounded-xl bg-white/90 text-neutral-700 shadow-md backdrop-blur active:scale-95 dark:bg-neutral-800/90 dark:text-neutral-200';
  return (
    <>
      {tool === 'measure' && (
        <div className="pointer-events-auto absolute left-1/2 top-2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-neutral-900/85 px-3 py-1.5 text-[13px] text-white shadow-lg">
          <IconRuler size={16} />
          {pendingMeasure ? 'Zweiten Punkt antippen' : 'Ersten Punkt antippen (rastet an Ecken ein)'}
          {measurements > 0 && (
            <button type="button" className="ml-1 rounded-full bg-white/20 px-2 py-0.5" onClick={() => useStore.getState().clearMeasurements()}>
              Löschen
            </button>
          )}
          <button type="button" className="rounded-full bg-white/20 px-2 py-0.5" onClick={() => useStore.getState().setTool('select')}>
            Fertig
          </button>
        </div>
      )}
      {estimated && !focusMode && tool !== 'measure' && (
        <button type="button" onClick={() => useStore.getState().setSheet('help')} className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-full bg-amber-400/90 px-2.5 py-1 text-[11.5px] font-semibold text-amber-950 shadow">
          <IconHelp size={14} /> Maße teils geschätzt
        </button>
      )}
      <div className={cx('absolute right-2 z-10 flex flex-col gap-2', desktop ? 'bottom-4' : 'bottom-3')}>
        {desktop && (
          <>
            <button type="button" aria-label="Vergrößern" className={btn} onClick={() => zoomCenter(1.25)}>
              <IconPlus />
            </button>
            <button type="button" aria-label="Verkleinern" className={btn} onClick={() => zoomCenter(0.8)}>
              <IconMinus />
            </button>
          </>
        )}
        <button type="button" aria-label="Grundriss einpassen" className={btn} onClick={fit}>
          <IconFit />
        </button>
        <button type="button" aria-label={focusMode ? 'Vollbild beenden' : 'Vollbild'} className={btn} onClick={toggleFullscreen}>
          {focusMode ? <IconShrink /> : <IconExpand />}
        </button>
      </div>
    </>
  );
}

function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="pointer-events-none fixed left-1/2 top-16 z-[60] -translate-x-1/2 rounded-full bg-neutral-900/85 px-4 py-2 text-sm font-medium text-white shadow-lg backdrop-blur" role="status">
      {text}
    </div>
  );
}
