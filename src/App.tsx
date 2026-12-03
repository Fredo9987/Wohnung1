import { Suspense, lazy, useEffect, useState } from 'react';
import PlanCanvas, { animateView, centerOn, fitView, zoomCenter } from './editor/PlanCanvas';
import { selectedItem, useStore, type Sheet } from './store/useStore';
import { useValidation } from './editor/validation';
import { useTheme } from './ui/useTheme';
import LibraryPanel from './ui/LibraryPanel';
import PropertiesPanel, { ItemQuickActions, selectionTitle } from './ui/PropertiesPanel';
import { CustomFurnitureDialog, FurnitureList, GeometryEditor, HelpPanel, IssuesPanel, ProjectPanel, VariantsPanel, ViewPanel } from './ui/Panels';
import { BottomSheet, IconButton, cx } from './ui/components';
import ItemHint from './ui/ItemHint';
import WellbeingPanel, { ScoreChip } from './ui/WellbeingPanel';
import AutoArrangePanel from './ui/AutoArrangePanel';
import CompareView from './ui/CompareView';
import { DragGhost, TrashZone } from './ui/DragLayer';

const Scene3D = lazy(() => import('./view3d/Scene3D'));

function Loading3D({ pastel }: { pastel: boolean }) {
  return <div className={cx('absolute inset-0 flex items-center justify-center text-sm', pastel ? 'text-[#8a83a0]' : 'font-mono text-neutral-500')}>{pastel ? '✨ 3D wird geladen …' : '3D wird geladen …'}</div>;
}

function ModeSwitch({ pastel }: { pastel: boolean }) {
  const mode3d = useStore((s) => s.mode3d);
  const set = useStore((s) => s.setMode3d);
  const btn = (on: boolean) =>
    cx('spring px-3 font-bold', pastel ? 'h-9 rounded-full text-[13px]' : 'h-7 rounded font-mono text-[11.5px]', on ? (pastel ? 'bg-accent text-white shadow' : 'bg-neutral-900 text-white dark:bg-white dark:text-black') : pastel ? 'text-[#8a83a0]' : 'text-neutral-500');
  return (
    <div className={cx('flex shrink-0 items-center p-0.5', pastel ? 'rounded-full bg-white shadow-[0_4px_14px_rgba(80,60,140,0.12)] dark:bg-[#2a2738]' : 'rounded-md border border-black/10 bg-white dark:border-white/10 dark:bg-neutral-800')}>
      <button type="button" className={btn(!mode3d)} onClick={() => set(false)}>
        2D
      </button>
      <button type="button" className={btn(mode3d)} onClick={() => set(true)}>
        3D
      </button>
    </div>
  );
}
import { Rulers, StatusBar } from './ui/CadOverlay';
import { CoachTips, InstallHint } from './ui/AppExtras';
import { IconExpand, IconFit, IconMinus, IconPlus, IconRedo, IconRuler, IconShrink, IconUndo, IconWarn, IconTrash, IconHelp } from './ui/icons';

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
  score: 'Wohlfühl-Check',
  auto: '✨ Automatisch einrichten',
  compare: 'Varianten vergleichen',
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
    case 'score':
      return <WellbeingPanel onPick={() => useStore.getState().setSheet('props')} />;
    case 'auto':
      return <AutoArrangePanel onDone={close} />;
    case 'compare':
      return <CompareView onPick={close} />;
    default:
      return null;
  }
}

export default function App() {
  useTheme();
  const isDesktop = useIsDesktop();
  useEffect(() => {
    useStore.getState().setSkin(isDesktop ? 'cad' : 'app');
  }, [isDesktop]);
  // iPhone: ausgewähltes Möbel nicht hinter dem Bedienfeld verstecken
  const selId = useStore((s) => (s.selection?.kind === 'item' ? s.selection.id : null));
  useEffect(() => {
    if (isDesktop || !selId) return;
    const s = useStore.getState();
    const it = selectedItem(s);
    if (!it || s.dragging) return;
    const sy = s.view.y + it.y * s.view.scale;
    const sx = s.view.x + it.x * s.view.scale;
    if (sy > s.viewport.h - 230 || sy < 70 || sx < 20 || sx > s.viewport.w - 20) centerOn({ x: it.x, y: it.y });
  }, [selId, isDesktop]);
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
  const mode3d = useStore((s) => s.mode3d);
  const libDrag = useStore((s) => s.libDrag);
  const dragging = useStore((s) => s.dragging);
  const liftedId = useStore((s) => s.liftedId);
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
        animateView(fitView(s.viewport.w, s.viewport.h));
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
    animateView(fitView(s.viewport.w, s.viewport.h));
  };

  const issuesBadge = errorCount || warnCount ? errorCount + warnCount : undefined;

  // ------------------------------------------------------------ Desktop
  if (isDesktop) {
    const rightTab: Sheet = sheet === 'none' || sheet === 'library' || sheet === 'custom' ? 'props' : sheet;
    const tabs: [Sheet, string][] = [
      ['props', 'Details'],
      ['score', 'Bewertung'],
      ['issues', `Prüfung${issuesBadge ? ` (${issuesBadge})` : ''}`],
      ['variants', 'Varianten'],
    ];
    const moreTabs: [Sheet, string][] = [
      ['list', 'Liste & Kosten'],
      ['view', 'Ansicht'],
      ['geometry', 'Grundriss'],
      ['more', 'Projekt'],
      ['help', 'Hilfe'],
    ];
    const inMore = moreTabs.find(([k]) => k === rightTab);
    const wide = rightTab === 'compare' || rightTab === 'auto';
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
            <ModeSwitch pastel={false} />
            <button type="button" onClick={() => setSheet('auto')} className={cx('h-8 rounded-lg px-3 text-[13px] font-semibold', sheet === 'auto' ? 'bg-accent text-white' : 'bg-accent-soft text-accent hover:brightness-95 dark:bg-accent/25 dark:text-accent-dark')}>
              ✨ Automatisch einrichten
            </button>
            <button type="button" onClick={() => setSheet('compare')} className={cx('h-8 rounded-lg px-3 text-[13px] font-semibold', sheet === 'compare' ? 'bg-neutral-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] hover:bg-black/10 dark:bg-white/10')}>
              ⚖️ Vergleichen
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
            {mode3d ? (
              <Suspense fallback={<Loading3D pastel={false} />}>
                <Scene3D />
                <ItemHint fixed />
              </Suspense>
            ) : (
              <>
                <PlanCanvas />
                <Rulers />
                <ItemHint />
                <CanvasOverlay fit={fit} toggleFullscreen={toggleFullscreen} focusMode={focusMode} desktop pendingMeasure={!!pendingMeasure} />
              </>
            )}
          </main>
          {!focusMode && (
            <aside className={cx('flex shrink-0 flex-col border-l border-black/5 transition-[width] duration-200 dark:border-white/10', wide ? 'w-[560px] xl:w-[640px]' : 'w-[360px] xl:w-[390px]')}>
              <div className="flex items-center gap-1 border-b border-black/5 p-2 dark:border-white/10">
                {wide ? (
                  <>
                    <span className="px-2 text-[14px] font-semibold">{SHEET_TITLES[rightTab]}</span>
                    <div className="flex-1" />
                    <button type="button" onClick={() => setSheet('props')} className="h-8 rounded-lg px-2.5 text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/10">
                      Schließen ✕
                    </button>
                  </>
                ) : (
                  <>
                    {tabs.map(([k, l]) => (
                      <button key={k} type="button" onClick={() => setSheet(k)} className={cx('h-8 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium', rightTab === k ? 'bg-neutral-900 text-white dark:bg-white dark:text-black' : 'hover:bg-black/5 dark:hover:bg-white/10')}>
                        {l}
                      </button>
                    ))}
                    <MoreTabs tabs={moreTabs} active={inMore?.[0]} onPick={setSheet} />
                  </>
                )}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {rightTab === 'props' && selection && <h2 className="mb-2 text-lg font-semibold">{selectionTitle()}</h2>}
                <SheetContent sheet={rightTab} close={() => setSheet('props')} />
              </div>
            </aside>
          )}
        </div>
        {!focusMode && <StatusBar />}
        <CustomFurnitureDialog open={sheet === 'custom'} onClose={() => setSheet('none')} />
        <TrashZone />
        <DragGhost />
        <Toast text={toast} />
      </div>
    );
  }

  // ------------------------------------------------------------ iPhone / Mobil
  const navItems: { key: string; label: string; icon: React.ReactNode; onClick: () => void; active: boolean; badge?: number }[] = [
    { key: 'lib', label: 'Möbel', icon: <span className="text-[22px] leading-none">🛋️</span>, onClick: () => setSheet(sheet === 'library' ? 'none' : 'library'), active: sheet === 'library' },
    { key: 'view', label: 'Ansicht', icon: <span className="text-[22px] leading-none">👀</span>, onClick: () => setSheet(sheet === 'view' ? 'none' : 'view'), active: sheet === 'view' },
    { key: '3d', label: mode3d ? '2D-Plan' : '3D', icon: <span className="text-[22px] leading-none">{mode3d ? '📐' : '🧊'}</span>, onClick: () => useStore.getState().setMode3d(!mode3d), active: mode3d },
    { key: 'measure', label: 'Messen', icon: <span className="text-[22px] leading-none">📏</span>, onClick: () => { useStore.getState().setMode3d(false); setTool(tool === 'measure' ? 'select' : 'measure'); }, active: tool === 'measure' },
    { key: 'variants', label: 'Varianten', icon: <span className="text-[22px] leading-none">🎨</span>, onClick: () => setSheet(['variants', 'auto', 'compare'].includes(sheet) ? 'none' : 'variants'), active: ['variants', 'auto', 'compare'].includes(sheet) },
    { key: 'more', label: 'Mehr', icon: <span className="text-[22px] leading-none">✨</span>, onClick: () => setSheet(['more', 'list', 'geometry', 'help', 'score'].includes(sheet) ? 'none' : 'more'), active: ['more', 'list', 'geometry', 'help', 'score'].includes(sheet) },
  ];
  const sheetOpen = sheet !== 'none' && sheet !== 'custom' && !(sheet === 'props' && !selection);
  const errCount = validation.issues.filter((i) => i.severity === 'error').length;
  const roundBtn = 'spring flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#5b5470] shadow-[0_4px_14px_rgba(80,60,140,0.12)] disabled:opacity-35 dark:bg-[#2a2738] dark:text-[#e9e4ff]';
  return (
    <div className="flex h-full flex-col bg-[#fbf7f4] font-round text-[#3d3652] dark:bg-[#1b1925] dark:text-[#ece8ff]">
      {!focusMode && (
        <header className="z-20 flex shrink-0 items-center gap-2 px-3 pb-2" style={{ paddingTop: 'max(8px, env(safe-area-inset-top))' }}>
          <button type="button" onClick={() => setSheet('variants')} className="spring flex min-w-0 flex-1 items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-3 text-left shadow-[0_4px_14px_rgba(80,60,140,0.12)] dark:bg-[#2a2738]">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pastel-peach text-lg">🏡</span>
            <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{layoutName}</span>
            <span className="text-[#b2abc6]">▾</span>
          </button>
          <button type="button" aria-label="Rückgängig" className={roundBtn} onClick={undo} disabled={!past}>
            <IconUndo size={20} />
          </button>
          <button type="button" aria-label="Wiederholen" className={roundBtn} onClick={redo} disabled={!future}>
            <IconRedo size={20} />
          </button>
          <button
            type="button"
            aria-label="Prüfergebnisse"
            onClick={() => setSheet('issues')}
            className={cx(
              'spring flex h-10 items-center gap-1 rounded-full px-3 text-[13px] font-bold shadow-[0_4px_14px_rgba(80,60,140,0.12)]',
              errCount ? 'bg-[#ffe3ea] text-[#b8204a]' : issuesBadge ? 'bg-[#fff1d1] text-[#9a5b00]' : 'bg-[#dcf7ea] text-[#1c7a55]',
            )}
          >
            {errCount || issuesBadge ? `⚠️ ${issuesBadge}` : '✓ ok'}
          </button>
        </header>
      )}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {mode3d ? (
          <Suspense fallback={<Loading3D pastel />}>
            <Scene3D />
            <ItemHint fixed />
          </Suspense>
        ) : (
          <>
            <PlanCanvas />
            <ItemHint />
            <CanvasOverlay fit={fit} toggleFullscreen={toggleFullscreen} focusMode={focusMode} pendingMeasure={!!pendingMeasure} />
          </>
        )}
        {!focusMode && (
          <div className={cx('absolute right-3 z-20', mode3d ? 'bottom-12' : 'top-3')}>
            <ScoreChip onClick={() => setSheet('score')} />
          </div>
        )}
        <InstallHint />
        <CoachTips />
      </main>
      {!focusMode && (
        <nav className="z-30 shrink-0 px-3 pt-1.5" style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }}>
          <div className="flex items-stretch rounded-[26px] bg-white/95 p-1.5 shadow-[0_8px_30px_rgba(80,60,140,0.16)] backdrop-blur-xl dark:bg-[#2a2738]/95">
            {navItems.map((n) => (
              <button
                key={n.key}
                type="button"
                onClick={n.onClick}
                className={cx(
                  'spring flex h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[10.5px] font-bold',
                  n.active ? 'scale-[1.04] bg-pastel-lilac text-[#5b47d6] dark:bg-[#3b3360] dark:text-[#cfc6ff]' : 'text-[#8a83a0]',
                )}
              >
                {n.icon}
                {n.label}
              </button>
            ))}
          </div>
        </nav>
      )}
      <BottomSheet
        open={sheetOpen}
        onClose={() => {
          if (sheet === 'props') useStore.getState().select(null);
          setSheet('none');
        }}
        initial={sheet === 'props' ? 'peek' : sheet === 'library' || sheet === 'geometry' || sheet === 'list' || sheet === 'auto' || sheet === 'compare' ? 'full' : 'half'}
        bottom={focusMode ? 0 : 78}
        contentKey={sheet}
        hidden={!!libDrag || (dragging && !!liftedId)}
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
      <TrashZone />
      <DragGhost />
      <Toast text={toast} />
    </div>
  );
}

function CanvasOverlay({ fit, toggleFullscreen, focusMode, desktop, pendingMeasure }: { fit: () => void; toggleFullscreen: () => void; focusMode: boolean; desktop?: boolean; pendingMeasure: boolean }) {
  const tool = useStore((s) => s.tool);
  const measurements = useStore((s) => s.measurements.length);
  const apt = useStore((s) => s.project.apartment);
  const estimated = apt.rooms.some((r) => r.source === 'estimated');
  const btn = desktop
    ? 'spring flex h-9 w-9 items-center justify-center rounded-md border border-black/10 bg-white/95 text-neutral-700 shadow-sm dark:border-white/10 dark:bg-neutral-800/95 dark:text-neutral-200'
    : 'spring flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#5b5470] shadow-[0_6px_18px_rgba(80,60,140,0.16)] dark:bg-[#2a2738] dark:text-[#e9e4ff]';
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
        <button type="button" onClick={() => useStore.getState().setSheet('help')} className={cx('spring absolute z-10 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold shadow', desktop ? 'left-8 top-8 bg-amber-300/90 font-mono text-amber-950' : 'left-3 top-3 bg-[#fff1d1] text-[#9a5b00]')}>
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
    <div className="toast-pop pointer-events-none fixed left-1/2 top-16 z-[60] rounded-full bg-neutral-900/85 px-4 py-2 text-sm font-semibold text-white shadow-lg backdrop-blur" role="status">
      {text}
    </div>
  );
}

function MoreTabs({ tabs, active, onPick }: { tabs: [Sheet, string][]; active?: Sheet; onPick: (s: Sheet) => void }) {
  const [open, setOpen] = useState(false);
  const label = tabs.find(([k]) => k === active)?.[1];
  return (
    <div className="relative ml-auto">
      <button type="button" onClick={() => setOpen(!open)} className={cx('h-8 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium', active ? 'bg-neutral-900 text-white dark:bg-white dark:text-black' : 'hover:bg-black/5 dark:hover:bg-white/10')}>
        {label ?? 'Mehr'} ▾
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-9 z-50 w-40 overflow-hidden rounded-xl border border-black/10 bg-white py-1 shadow-xl dark:border-white/10 dark:bg-neutral-800">
            {tabs.map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  onPick(k);
                  setOpen(false);
                }}
                className={cx('block w-full px-3 py-2 text-left text-[13px]', k === active ? 'font-semibold text-accent dark:text-accent-dark' : 'hover:bg-black/5 dark:hover:bg-white/10')}
              >
                {l}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
