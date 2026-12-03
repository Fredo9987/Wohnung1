import { useEffect, useRef, useState, type ReactNode } from 'react';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function IconButton({ children, label, onClick, active, disabled, className, badge }: { children: ReactNode; label: string; onClick?: () => void; active?: boolean; disabled?: boolean; className?: string; badge?: number | string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'spring relative inline-flex h-11 min-w-11 items-center justify-center rounded-xl px-2.5 disabled:opacity-35',
        active ? 'bg-accent text-white dark:bg-accent-dark dark:text-black' : 'text-neutral-700 hover:bg-black/5 dark:text-neutral-200 dark:hover:bg-white/10',
        className,
      )}
    >
      {children}
      {badge != null && badge !== 0 && (
        <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[11px] font-semibold leading-[18px] text-white">{badge}</span>
      )}
    </button>
  );
}

export function Button({ children, onClick, variant = 'default', className, disabled, type = 'button' }: { children: ReactNode; onClick?: () => void; variant?: 'default' | 'primary' | 'danger' | 'ghost'; className?: string; disabled?: boolean; type?: 'button' | 'submit' }) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'spring inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-medium disabled:opacity-40',
        variant === 'primary' && 'bg-accent text-white hover:brightness-110 dark:bg-accent-dark dark:text-black',
        variant === 'danger' && 'bg-red-500/10 text-red-600 hover:bg-red-500/15 dark:text-red-400',
        variant === 'default' && 'bg-black/[0.05] text-neutral-800 hover:bg-black/[0.08] dark:bg-white/10 dark:text-neutral-100 dark:hover:bg-white/15',
        variant === 'ghost' && 'text-neutral-700 hover:bg-black/5 dark:text-neutral-200 dark:hover:bg-white/10',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (b: boolean) => void; hint?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-1">
      <span>
        <span className="block text-[15px]">{label}</span>
        {hint && <span className="block text-xs text-neutral-500 dark:text-neutral-400">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative h-[31px] w-[51px] shrink-0 rounded-full transition', checked ? 'bg-accent dark:bg-accent-dark' : 'bg-black/15 dark:bg-white/20')}
      >
        <span className={cx('absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-[2px]')} />
      </button>
    </label>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl bg-black/[0.06] p-1 dark:bg-white/10">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx('min-h-9 flex-1 rounded-lg px-2 text-sm font-medium transition', o.value === value ? 'bg-white shadow-sm dark:bg-neutral-600' : 'text-neutral-600 dark:text-neutral-300')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Zahlenfeld, das erst bei Bestätigung (Blur/Enter) übernimmt – verhindert Verlaufsflut. */
export function NumberField({ label, value, onChange, unit = 'cm', step = 1, min, max, hint, small }: { label: string; value: number | undefined; onChange: (n: number) => void; unit?: string; step?: number; min?: number; max?: number; hint?: ReactNode; small?: boolean }) {
  const [text, setText] = useState(value == null ? '' : fmt(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value == null ? '' : fmt(value));
  }, [value]);
  const commit = () => {
    const n = parseFloat(text.replace(',', '.'));
    if (!Number.isFinite(n)) {
      setText(value == null ? '' : fmt(value));
      return;
    }
    let v = n;
    if (min != null) v = Math.max(min, v);
    if (max != null) v = Math.min(max, v);
    if (v !== value) onChange(v);
    setText(fmt(v));
  };
  return (
    <label className={cx('block', small ? 'min-w-0' : '')}>
      <span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">{label}</span>
      <span className="flex h-11 items-center rounded-xl bg-black/[0.05] px-3 focus-within:ring-2 focus-within:ring-accent dark:bg-white/10">
        <input
          inputMode="decimal"
          className="w-full min-w-0 bg-transparent text-[16px] tabular-nums outline-none"
          value={text}
          step={step}
          onFocus={(e) => {
            focused.current = true;
            e.currentTarget.select();
          }}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            focused.current = false;
            commit();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const n = parseFloat(text.replace(',', '.')) || 0;
              const v = n + (e.key === 'ArrowUp' ? step : -step) * (e.shiftKey ? 10 : 1);
              setText(fmt(v));
              onChange(v);
            }
          }}
        />
        {unit && <span className="ml-1 text-sm text-neutral-500">{unit}</span>}
      </span>
      {hint && <span className="mt-1 block text-xs text-neutral-500 dark:text-neutral-400">{hint}</span>}
    </label>
  );
}

function fmt(n: number) {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

export function TextField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (s: string) => void; placeholder?: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">{label}</span>
      <input
        className="h-11 w-full rounded-xl bg-black/[0.05] px-3 text-[16px] outline-none focus:ring-2 focus:ring-accent dark:bg-white/10"
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== value && onChange(text)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
}

export function Section({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="mb-5">
      {title && (
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">{title}</h3>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'warn' | 'error' | 'ok' | 'info' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold',
        tone === 'neutral' && 'bg-black/[0.06] text-neutral-600 dark:bg-white/10 dark:text-neutral-300',
        tone === 'warn' && 'bg-amber-400/20 text-amber-700 dark:text-amber-300',
        tone === 'error' && 'bg-red-500/15 text-red-600 dark:text-red-400',
        tone === 'ok' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        tone === 'info' && 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
      )}
    >
      {children}
    </span>
  );
}

export const COLOR_SWATCHES = ['#7f8790', '#5e646c', '#2f3236', '#8c9a8f', '#5f8f63', '#7d8a99', '#4f6d8a', '#b08d6e', '#a39486', '#c8ae8a', '#d7c6ae', '#ece8e1', '#ffffff', '#c97b63', '#b5545c', '#d9b44a'];

/** Ausziehbares Bedienfeld (Bottom Sheet) für das Smartphone. */
export function BottomSheet({ open, onClose, children, title, initial = 'half', right, bottom = 0, contentKey, hidden = false }: { open: boolean; hidden?: boolean; contentKey?: string; onClose: () => void; children: ReactNode; title?: ReactNode; initial?: 'peek' | 'half' | 'full'; right?: ReactNode; bottom?: number }) {
  const [snap, setSnap] = useState<'peek' | 'half' | 'full'>(initial);
  const [dragY, setDragY] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) setSnap(initial);
  }, [open, initial]);
  const avail = window.innerHeight - bottom;
  const heights = { peek: 168, half: Math.round(avail * 0.55), full: Math.round(avail * 0.9) };
  const h = dragY != null ? dragY : heights[snap];
  if (!open) return null;
  return (
    <div
      ref={ref}
      className="sheet fixed inset-x-0 z-40 flex flex-col rounded-t-[28px] border-t border-black/5 bg-white/95 shadow-[0_-8px_30px_rgba(0,0,0,0.12)] backdrop-blur-xl dark:border-white/10 dark:bg-neutral-900/95"
      style={{ height: h, bottom: bottom ? `calc(${bottom}px + env(safe-area-inset-bottom))` : 0, transition: dragY != null ? 'none' : 'height 460ms var(--spring), transform 380ms var(--spring), opacity 200ms ease', paddingBottom: bottom ? 0 : 'env(safe-area-inset-bottom)', transform: hidden ? `translateY(${h + 120}px)` : undefined, opacity: hidden ? 0 : 1, pointerEvents: hidden ? 'none' : undefined }}
    >
      <div
        className="flex shrink-0 cursor-grab touch-none flex-col items-center pt-2"
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          start.current = { y: e.clientY, h };
        }}
        onPointerMove={(e) => {
          if (!start.current) return;
          setDragY(Math.max(90, Math.min(avail * 0.94, start.current.h - (e.clientY - start.current.y))));
        }}
        onPointerUp={(e) => {
          const s = start.current;
          start.current = null;
          if (!s) return;
          const moved = Math.abs(e.clientY - s.y);
          const cur = dragY ?? h;
          setDragY(null);
          if (moved < 6) {
            setSnap(snap === 'full' ? 'half' : snap === 'half' ? 'full' : 'half');
            return;
          }
          if (cur < heights.peek * 0.7) return onClose();
          const entries = Object.entries(heights) as ['peek' | 'half' | 'full', number][];
          entries.sort((a, b) => Math.abs(a[1] - cur) - Math.abs(b[1] - cur));
          setSnap(entries[0][0]);
        }}
      >
        <div className="h-[5px] w-10 rounded-full bg-black/20 dark:bg-white/25" />
        <div className="flex w-full items-center justify-between px-4 pb-1 pt-1.5">
          <div className="min-w-0 flex-1 truncate text-[17px] font-semibold">{title}</div>
          <div className="flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
            {right}
            <button type="button" aria-label="Schließen" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-black/5 text-neutral-500 dark:bg-white/10">
              <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 2l10 10M12 2 2 12" /></svg>
            </button>
          </div>
        </div>
      </div>
      <div key={contentKey} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
    </div>
  );
}

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-neutral-900 sm:rounded-3xl"
        style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Schließen" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-black/5 text-neutral-500 dark:bg-white/10">
            <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 2l10 10M12 2 2 12" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
