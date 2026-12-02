import { useCursor } from '../editor/PlanCanvas';
import { selectedItem, useStore } from '../store/useStore';
import { useValidation } from '../editor/validation';
import { cx } from './components';

const RULER = 22;

function steps(scale: number) {
  const majors = [10, 20, 50, 100, 200, 500, 1000];
  const major = majors.find((m) => m * scale >= 70) ?? 1000;
  const minor = major / (major === 20 || major === 200 ? 4 : 5);
  return { major, minor };
}

const fmtM = (cm: number) => (cm / 100).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

/** CAD-Lineale oben/links und Fadenkreuz (nur Computer). */
export function Rulers() {
  const view = useStore((s) => s.view);
  const vp = useStore((s) => s.viewport);
  const cursor = useCursor((s) => s.world);
  const tool = useStore((s) => s.tool);
  if (vp.w < 50) return null;
  const { major, minor } = steps(view.scale);
  const x0 = Math.floor(-view.x / view.scale / minor) * minor;
  const x1 = (vp.w - view.x) / view.scale;
  const y0 = Math.floor(-view.y / view.scale / minor) * minor;
  const y1 = (vp.h - view.y) / view.scale;
  const ticksX: React.ReactElement[] = [];
  for (let x = x0; x <= x1; x += minor) {
    const sx = view.x + x * view.scale;
    if (sx < RULER) continue;
    const isMajor = Math.abs(x % major) < 0.001 || Math.abs((x % major) - major) < 0.001 || Math.abs((x % major) + major) < 0.001;
    ticksX.push(<line key={`x${x}`} x1={sx} x2={sx} y1={isMajor ? 8 : 15} y2={RULER} className="stroke-neutral-400 dark:stroke-neutral-500" strokeWidth={1} />);
    if (isMajor) ticksX.push(<text key={`tx${x}`} x={sx + 3} y={10} className="fill-neutral-500 font-mono text-[9.5px] dark:fill-neutral-400">{fmtM(x)}</text>);
  }
  const ticksY: React.ReactElement[] = [];
  for (let y = y0; y <= y1; y += minor) {
    const sy = view.y + y * view.scale;
    if (sy < RULER) continue;
    const isMajor = Math.abs(y % major) < 0.001 || Math.abs((y % major) - major) < 0.001 || Math.abs((y % major) + major) < 0.001;
    ticksY.push(<line key={`y${y}`} y1={sy} y2={sy} x1={isMajor ? 8 : 15} x2={RULER} className="stroke-neutral-400 dark:stroke-neutral-500" strokeWidth={1} />);
    if (isMajor) ticksY.push(<text key={`ty${y}`} x={10} y={sy + 3} transform={`rotate(-90 10 ${sy + 3})`} className="fill-neutral-500 font-mono text-[9.5px] dark:fill-neutral-400">{fmtM(y)}</text>);
  }
  const cx_ = cursor ? view.x + cursor.x * view.scale : null;
  const cy_ = cursor ? view.y + cursor.y * view.scale : null;
  return (
    <svg className="pointer-events-none absolute inset-0 z-10" width={vp.w} height={vp.h}>
      {cursor && tool === 'select' && cx_ != null && cy_ != null && (
        <g className="stroke-accent/40" strokeWidth={1} strokeDasharray="3 4">
          <line x1={cx_} x2={cx_} y1={RULER} y2={vp.h} />
          <line y1={cy_} y2={cy_} x1={RULER} x2={vp.w} />
        </g>
      )}
      <rect x={0} y={0} width={vp.w} height={RULER} className="fill-[#f3f2ee]/95 dark:fill-[#1b1c1f]/95" />
      <rect x={0} y={0} width={RULER} height={vp.h} className="fill-[#f3f2ee]/95 dark:fill-[#1b1c1f]/95" />
      <line x1={0} x2={vp.w} y1={RULER} y2={RULER} className="stroke-black/10 dark:stroke-white/10" />
      <line y1={0} y2={vp.h} x1={RULER} x2={RULER} className="stroke-black/10 dark:stroke-white/10" />
      {ticksX}
      {ticksY}
      {cx_ != null && <path d={`M ${cx_ - 4} 0 L ${cx_ + 4} 0 L ${cx_} 7 Z`} className="fill-accent" />}
      {cy_ != null && <path d={`M 0 ${cy_ - 4} L 0 ${cy_ + 4} L 7 ${cy_} Z`} className="fill-accent" />}
      <rect x={0} y={0} width={RULER} height={RULER} className="fill-[#ebe9e4] dark:fill-[#232428]" />
      <text x={4} y={14} className="fill-neutral-500 font-mono text-[9px]">m</text>
    </svg>
  );
}

/** Statusleiste wie in CAD-Programmen. */
export function StatusBar() {
  const cursor = useCursor((s) => s.world);
  const view = useStore((s) => s.view);
  const it = useStore(selectedItem);
  const prefs = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);
  const tool = useStore((s) => s.tool);
  const v = useValidation();
  const errors = v.issues.filter((i) => i.severity === 'error').length;
  const warns = v.issues.filter((i) => i.severity === 'warning').length;
  const ratio = Math.round(37.8 / view.scale / 5) * 5;
  const cell = 'flex items-center gap-1.5 border-r border-black/5 px-3 dark:border-white/10';
  const btn = (on: boolean) => cx('spring rounded px-1.5 py-0.5 font-semibold', on ? 'bg-accent/15 text-accent dark:text-accent-dark' : 'text-neutral-400');
  return (
    <div className="flex h-7 shrink-0 items-center border-t border-black/5 bg-[#efeee9] font-mono text-[11px] text-neutral-600 dark:border-white/10 dark:bg-[#1b1c1f] dark:text-neutral-400">
      <div className={cx(cell, 'w-[190px]')}>
        <span className="text-neutral-400">X</span>
        {cursor ? fmtCm(cursor.x) : '—'}
        <span className="ml-2 text-neutral-400">Y</span>
        {cursor ? fmtCm(cursor.y) : '—'}
      </div>
      <div className={cx(cell, 'min-w-0 flex-1 truncate')}>
        {it ? (
          <span className="truncate">
            {it.name} · {it.width} × {it.depth} × {it.height} cm · {it.rotation}° · z {it.z}
          </span>
        ) : (
          <span className="text-neutral-400">{tool === 'measure' ? 'MESSEN – zwei Punkte klicken' : 'Keine Auswahl'}</span>
        )}
      </div>
      <div className={cell}>
        <button type="button" className={btn(prefs.grid > 0)} onClick={() => setPrefs({ grid: prefs.grid === 0 ? 10 : prefs.grid === 10 ? 5 : 0 })}>
          RASTER {prefs.grid ? `${prefs.grid}` : 'AUS'}
        </button>
        <button type="button" className={btn(prefs.snap)} onClick={() => setPrefs({ snap: !prefs.snap })}>
          FANG
        </button>
        <button type="button" className={btn(prefs.showDims)} onClick={() => setPrefs({ showDims: !prefs.showDims })}>
          MASSE
        </button>
        <button type="button" className={btn(prefs.showSlopes)} onClick={() => setPrefs({ showSlopes: !prefs.showSlopes })}>
          SCHRÄGEN
        </button>
      </div>
      <div className={cell}>
        <span className={errors ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}>{errors ? `✕ ${errors}` : '✓ 0'}</span>
        <span className={warns ? 'text-amber-600 dark:text-amber-300' : 'text-neutral-400'}>△ {warns}</span>
      </div>
      <div className={cx(cell, 'border-r-0')}>
        {Math.round(view.scale * 100)} % · ≈ 1:{ratio}
      </div>
    </div>
  );
}

const fmtCm = (v: number) => `${(Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1 })}`.padStart(7, ' ');
