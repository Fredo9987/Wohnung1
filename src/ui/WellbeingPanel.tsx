import { useMemo, useRef } from 'react';
import { activeItems, useStore } from '../store/useStore';
import { useValidation } from '../editor/validation';
import { wellbeing, type WellbeingResult } from '../checks/score';
import { validate } from '../checks/validate';
import { centerOn } from '../editor/PlanCanvas';
import { cx } from './components';

/** Gecachter Wohlfühl-Check der aktiven Variante (während des Ziehens eingefroren). */
export function useWellbeing(): WellbeingResult | null {
  const apt = useStore((s) => s.project.apartment);
  const items = useStore(activeItems);
  const dragging = useStore((s) => s.dragging);
  const v = useValidation();
  const last = useRef<WellbeingResult | null>(null);
  return useMemo(() => {
    if (dragging && last.current) return last.current;
    last.current = wellbeing(apt, items, v);
    return last.current;
  }, [apt, items, v, dragging]);
}

export function scoreColor(n: number) {
  return n >= 85 ? '#1c9a6b' : n >= 72 ? '#4c9a2a' : n >= 58 ? '#d08a00' : '#d23a5a';
}

export function ScoreChip({ onClick, errors = 0, warnings = 0 }: { onClick: () => void; errors?: number; warnings?: number }) {
  const w = useWellbeing();
  if (!w) return null;
  const issues = errors + warnings;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx('spring flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] font-bold shadow-[0_4px_14px_rgba(80,60,140,0.12)]', errors ? 'bg-[#ffe3ea] dark:bg-[#4a2533]' : 'bg-white dark:bg-[#2a2738]')}
      style={{ color: errors ? '#b8204a' : scoreColor(w.total) }}
      aria-label={`Wohlfühl-Check ${w.total} Punkte${issues ? `, ${issues} Probleme` : ''}`}
    >
      ⭐ {w.total}
      {issues > 0 && <span className={cx('rounded-full px-1.5 text-[12px]', errors ? 'bg-[#b8204a] text-white' : 'bg-[#fff1d1] text-[#9a5b00]')}>⚠ {issues}</span>}
    </button>
  );
}

export default function WellbeingPanel({ onPick }: { onPick?: () => void }) {
  const w = useWellbeing();
  const skin = useStore((s) => s.skin);
  const items = useStore(activeItems);
  const select = useStore((s) => s.select);
  const v = useValidation();
  if (!w) return null;
  const errors = v.issues.filter((i) => i.severity === 'error').length;
  const warns = v.issues.filter((i) => i.severity === 'warning').length;
  const app = skin === 'app';
  const pct = w.total / 100;
  const r = 34;
  const C = 2 * Math.PI * r;
  return (
    <div>
      <button
        type="button"
        onClick={() => useStore.getState().setSheet('issues')}
        className={cx('mb-3 flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-[13.5px] font-semibold', errors ? 'bg-[#ffe3ea] text-[#b8204a]' : warns ? 'bg-[#fff1d1] text-[#9a5b00]' : 'bg-[#dcf7ea] text-[#1c7a55]')}
      >
        <span>{errors ? '⛔' : warns ? '⚠️' : '✅'}</span>
        <span className="flex-1">{errors || warns ? `${errors} Fehler · ${warns} Warnung${warns === 1 ? '' : 'en'}` : 'Prüfung: keine Probleme'}</span>
        <span className="opacity-70">Details ›</span>
      </button>
      <div className={cx('mb-4 flex items-center gap-4 p-4', app ? 'rounded-[24px] bg-gradient-to-br from-pastel-lilac to-pastel-peach dark:from-[#2f2a48] dark:to-[#3a2c34]' : 'rounded-lg border border-black/10 dark:border-white/10')}>
        <svg width="84" height="84" viewBox="0 0 84 84" className="shrink-0">
          <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="8" />
          <circle cx="42" cy="42" r={r} fill="none" stroke={scoreColor(w.total)} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 42 42)" style={{ transition: 'stroke-dasharray 600ms var(--spring)' }} />
          <text x="42" y="48" textAnchor="middle" fontSize="22" fontWeight="700" fill={scoreColor(w.total)}>
            {w.total}
          </text>
        </svg>
        <div>
          <div className={cx('text-[12px] font-semibold uppercase tracking-wide', app ? 'text-[#8a83a0]' : 'font-mono text-neutral-500')}>Wohlfühl-Check</div>
          <div className="text-xl font-bold">{w.label}</div>
          <div className="mt-0.5 text-[12.5px] text-neutral-500 dark:text-neutral-400">Nach Einrichtungsregeln, Normmaßen und Feng Shui. Tippe einen Punkt an, um das Möbel zu sehen.</div>
        </div>
      </div>
      <div className="space-y-3">
        {w.categories.map((c) => (
          <div key={c.key} className={cx('fade-up p-3', app ? 'rounded-[20px] bg-white shadow-[0_4px_14px_rgba(80,60,140,0.08)] dark:bg-[#2a2738]' : 'rounded-lg border border-black/10 dark:border-white/10')}>
            <div className="mb-1.5 flex items-center gap-2">
              <span className="text-lg">{c.emoji}</span>
              <span className="flex-1 font-semibold">{c.title}</span>
              {c.score != null && (
                <span className={cx('text-sm font-bold tabular-nums', !app && 'font-mono')} style={{ color: scoreColor(c.score * 10) }}>
                  {c.score.toLocaleString('de-DE', { maximumFractionDigits: 1 })}/10
                </span>
              )}
            </div>
            {c.score != null && (
              <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
                <div className="h-full rounded-full" style={{ width: `${c.score * 10}%`, background: scoreColor(c.score * 10), transition: 'width 600ms var(--spring)' }} />
              </div>
            )}
            <ul className="space-y-1">
              {c.findings.map((f, i) => {
                const it = f.itemId ? items.find((x) => x.id === f.itemId) : undefined;
                return (
                  <li key={i}>
                    <button
                      type="button"
                      disabled={!it}
                      onClick={() => {
                        if (!it) return;
                        select({ kind: 'item', id: it.id });
                        centerOn({ x: it.x, y: it.y });
                        onPick?.();
                      }}
                      className="flex w-full gap-2 text-left text-[13px] leading-snug disabled:cursor-default"
                    >
                      <span className="shrink-0">{f.grade === 'ok' ? '✅' : f.grade === 'warn' ? '🟡' : '🔴'}</span>
                      <span className={f.grade === 'bad' ? 'text-red-700 dark:text-red-300' : ''}>{f.text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Punktzahl einer beliebigen Variante (für die Variantenliste). */
export function layoutScore(layoutId: string): number | null {
  const s = useStore.getState();
  const l = s.project.layouts.find((x) => x.id === layoutId);
  if (!l) return null;
  const v = validate(s.project.apartment, l.items, s.project.settings);
  return wellbeing(s.project.apartment, l.items, v).total;
}
