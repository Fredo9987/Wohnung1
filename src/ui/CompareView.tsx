import { useMemo, useState } from 'react';
import { useStore } from '../store/useStore';
import type { Apartment, Layout, ProjectSettings } from '../model/types';
import { isFloorCovering, validate } from '../checks/validate';
import { wellbeing } from '../checks/score';
import { polygonArea } from '../geometry/geom';
import { cx } from './components';
import { PlanThumb } from './PlanThumb';
import { scoreColor } from './WellbeingPanel';

interface Stats {
  total: number;
  cats: Map<string, { emoji: string; title: string; score: number | null }>;
  errors: number;
  warnings: number;
  cost: number;
  free: number;
  count: number;
}

const cache = new WeakMap<Layout, Stats>();
function stats(apt: Apartment, l: Layout, settings: ProjectSettings): Stats {
  const c = cache.get(l);
  if (c) return c;
  const v = validate(apt, l.items, settings);
  const wb = wellbeing(apt, l.items, v);
  const rooms = apt.rooms.filter((r) => r.furnishable !== false && r.type !== 'stairwell');
  const area = rooms.reduce((a, r) => a + polygonArea(r.polygon), 0);
  const used = l.items.filter((it) => !isFloorCovering(it) && it.z < 100).reduce((a, it) => a + it.width * it.depth, 0);
  const s: Stats = {
    total: wb.total,
    cats: new Map(wb.categories.map((k) => [k.key, { emoji: k.emoji, title: k.title, score: k.score }])),
    errors: v.issues.filter((i) => i.severity === 'error').length,
    warnings: v.issues.filter((i) => i.severity === 'warning').length,
    cost: l.items.reduce((a, it) => a + (it.price ?? 0), 0),
    free: Math.round((1 - used / Math.max(1, area)) * 100),
    count: l.items.length,
  };
  cache.set(l, s);
  return s;
}

/** Zwei Varianten nebeneinander: Plan, Punkte je Kategorie, Kosten, freie Fläche. */
export default function CompareView({ onPick }: { onPick?: () => void }) {
  const project = useStore((s) => s.project);
  const { layouts, apartment: apt, settings } = project;
  const [a, setA] = useState(project.activeLayoutId);
  const [b, setB] = useState(() => layouts.find((l) => l.id !== project.activeLayoutId)?.id ?? project.activeLayoutId);
  const la = layouts.find((l) => l.id === a) ?? layouts[0];
  const lb = layouts.find((l) => l.id === b) ?? layouts[0];
  const sa = useMemo(() => stats(apt, la, settings), [apt, la, settings]);
  const sb = useMemo(() => stats(apt, lb, settings), [apt, lb, settings]);
  const keys = [...new Set([...sa.cats.keys(), ...sb.cats.keys()])];

  const pick = (id: string) => {
    useStore.getState().setActiveLayout(id);
    onPick?.();
  };

  // höher besser (+1) / niedriger besser (-1)
  const row = (label: string, va: number | null, vb: number | null, fmt: (n: number) => string, better: 1 | -1 = 1) => {
    const win = va != null && vb != null && va !== vb ? ((va - vb) * better > 0 ? 'a' : 'b') : null;
    return (
      <div key={label} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-black/5 py-1.5 text-[13px] dark:border-white/10">
        <span className={cx('text-right tabular-nums', win === 'a' ? 'font-bold text-emerald-600 dark:text-emerald-400' : '')}>{va == null ? '–' : fmt(va)}</span>
        <span className="min-w-[110px] text-center text-[12px] text-neutral-500">{label}</span>
        <span className={cx('tabular-nums', win === 'b' ? 'font-bold text-emerald-600 dark:text-emerald-400' : '')}>{vb == null ? '–' : fmt(vb)}</span>
      </div>
    );
  };

  const col = (l: Layout, s: Stats, value: string, set: (id: string) => void) => (
    <div className="min-w-0">
      <select value={value} onChange={(e) => set(e.target.value)} className="mb-2 h-9 w-full truncate rounded-lg border border-black/10 bg-white px-2 text-[13px] font-semibold dark:border-white/10 dark:bg-neutral-800">
        {layouts.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => pick(l.id)} className="block w-full overflow-hidden rounded-xl border border-black/5 bg-white dark:border-white/10" title="Diese Variante öffnen">
        <PlanThumb apt={apt} items={l.items} className="block aspect-[3/4] w-full object-contain" />
      </button>
      <div className="mt-2 text-center text-2xl font-extrabold" style={{ color: scoreColor(s.total) }}>
        ⭐ {s.total}
      </div>
    </div>
  );

  if (layouts.length < 2) return <p className="text-sm text-neutral-500">Lege zuerst eine zweite Variante an (z. B. „Duplizieren“ oder „Automatisch einrichten“).</p>;

  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        {col(la, sa, a, setA)}
        {col(lb, sb, b, setB)}
      </div>
      <div className="mt-3">
        {row('Fehler', sa.errors, sb.errors, String, -1)}
        {row('Warnungen', sa.warnings, sb.warnings, String, -1)}
        {keys.map((k) => {
          const c = sa.cats.get(k) ?? sb.cats.get(k)!;
          return row(`${c.emoji} ${c.title}`, sa.cats.get(k)?.score ?? null, sb.cats.get(k)?.score ?? null, (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 }));
        })}
        {row('Freie Bodenfläche', sa.free, sb.free, (n) => `${n} %`)}
        {row('Möbel', sa.count, sb.count, String, -1)}
        {(sa.cost > 0 || sb.cost > 0) && row('Kosten', sa.cost, sb.cost, (n) => `${Math.round(n).toLocaleString('de-DE')} €`, -1)}
      </div>
      <p className="mt-2 text-center text-[12px] text-neutral-500">Grün = besser. Auf einen Plan tippen, um die Variante zu öffnen.</p>
    </div>
  );
}
