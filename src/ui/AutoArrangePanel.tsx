import { useEffect, useMemo, useRef, useState } from 'react';
import { activeItems, selectedItem, useStore } from '../store/useStore';
import { movableInRoom, type Proposal } from '../auto/arrange';
import { runArrange } from '../auto/run';
import { validate } from '../checks/validate';
import { wellbeing } from '../checks/score';
import { uid } from '../model/factory';
import type { Layout } from '../model/types';
import { Button, cx } from './components';
import { PlanThumb } from './PlanThumb';
import { scoreColor } from './WellbeingPanel';
import { centerOn } from '../editor/PlanCanvas';

const ROOM_EMOJI: Record<string, string> = {
  living: '🛋️',
  bedroom: '🛏️',
  office: '💻',
  balcony: '🌿',
  kitchen: '🍳',
  hall: '🚪',
};

/** „Automatisch einrichten“: Möbel eines Raums wählen → Top-3-Vorschläge nach Wohlfühl-Check. */
export default function AutoArrangePanel({ onDone }: { onDone?: () => void }) {
  const apt = useStore((s) => s.project.apartment);
  const items = useStore(activeItems);
  const settings = useStore((s) => s.project.settings);
  const layout = useStore((s) => s.project.layouts.find((l) => l.id === s.project.activeLayoutId));
  const sel = useStore(selectedItem);
  const rooms = apt.rooms.filter((r) => r.furnishable !== false && ['living', 'bedroom', 'office', 'balcony'].includes(r.type));
  const [roomId, setRoomId] = useState(() => sel?.roomId ?? rooms.find((r) => r.type === 'living')?.id ?? rooms[0]?.id ?? '');
  const room = apt.rooms.find((r) => r.id === roomId);
  const movable = useMemo(() => movableInRoom(apt, items, roomId), [apt, items, roomId]);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle');
  const [progress, setProgress] = useState(0);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelRef.current?.(), []);

  // in der Vorschau farbig: was sich bewegt hat (inkl. mitgewanderter Teppiche)
  const moved = useMemo(() => {
    const before = new Map(items.map((i) => [i.id, i]));
    return proposals.map((p) => new Set(p.items.filter((i) => { const b = before.get(i.id); return !b || b.x !== i.x || b.y !== i.y || b.rotation !== i.rotation; }).map((i) => i.id)));
  }, [proposals, items]);
  const current = useMemo(() => wellbeing(apt, items, validate(apt, items, settings)).total, [apt, items, settings]);
  const moveIds = movable.filter((i) => !off.has(i.id)).map((i) => i.id);

  const start = () => {
    setState('running');
    setProgress(0);
    setError(null);
    setProposals([]);
    const mobile = window.matchMedia('(pointer: coarse)').matches;
    const { promise, cancel } = runArrange(
      {
        apt,
        items,
        settings,
        roomId,
        moveIds,
        seed: Math.floor(Math.random() * 1e9),
        budgetMs: mobile ? 5000 : 4000,
        count: 3,
      },
      setProgress,
    );
    cancelRef.current = cancel;
    promise
      .then((p) => {
        setProposals(p);
        setState('done');
      })
      .catch((e: Error) => {
        if (e.message !== 'abgebrochen') setError(e.message);
        setState('idle');
      })
      .finally(() => (cancelRef.current = null));
  };

  const apply = (p: Proposal) => {
    useStore.getState().commit((d) => {
      const l = d.layouts.find((x) => x.id === d.activeLayoutId)!;
      l.items = structuredClone(p.items);
    });
    useStore.getState().showToast('Vorschlag übernommen – Rückgängig mit ↶');
    if (room)
      centerOn(
        room.polygon.reduce(
          (a, q) => ({
            x: a.x + q.x / room.polygon.length,
            y: a.y + q.y / room.polygon.length,
          }),
          { x: 0, y: 0 },
        ),
      );
    onDone?.();
  };
  const saveAsVariant = (p: Proposal, i: number) => {
    const now = Date.now();
    const l: Layout = {
      id: uid('v'),
      name: `${layout?.name ?? 'Variante'} · Auto ${room?.name ?? ''} ${i + 1}`.replace(/\s+/g, ' '),
      description: `Automatisch eingerichtet (${room?.name}), ⭐ ${p.total}`,
      items: structuredClone(p.items).map((it) => ({ ...it, id: uid('m') })),
      createdAt: now,
      updatedAt: now,
    };
    useStore.getState().commit((d) => {
      d.layouts.splice(d.layouts.findIndex((x) => x.id === d.activeLayoutId) + 1, 0, l);
      d.activeLayoutId = l.id;
    });
    useStore.getState().showToast('Als neue Variante gespeichert');
    onDone?.();
  };

  if (!rooms.length) return <p className="text-sm text-neutral-500">Kein einrichtbarer Raum vorhanden.</p>;

  return (
    <div>
      <p className="mb-3 text-[13px] text-neutral-500">Wähle einen Raum und die Möbel, die neu gestellt werden dürfen. Der Planer probiert tausende Anordnungen und zeigt die 3 besten nach dem Wohlfühl-Check.</p>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {rooms.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={state === 'running'}
            onClick={() => {
              setRoomId(r.id);
              setOff(new Set());
              setProposals([]);
              setState('idle');
            }}
            className={cx('h-9 rounded-full px-3 text-[13px] font-semibold', r.id === roomId ? 'bg-neutral-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/10')}
          >
            {ROOM_EMOJI[r.type] ?? '▫️'} {r.name}
          </button>
        ))}
      </div>

      {state !== 'done' && (
        <>
          <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-neutral-500">
            <span>Möbel umstellen ({moveIds.length})</span>
            {movable.length > 0 && (
              <button type="button" className="normal-case text-accent dark:text-accent-dark" onClick={() => setOff(off.size ? new Set() : new Set(movable.map((i) => i.id)))}>
                {off.size ? 'alle' : 'keine'}
              </button>
            )}
          </div>
          {movable.length === 0 ? (
            <p className="mb-3 rounded-xl bg-black/[0.04] p-3 text-[13px] dark:bg-white/5">In diesem Raum stehen noch keine (beweglichen) Möbel. Füge zuerst Möbel hinzu – egal wo im Raum – und lass sie dann automatisch einrichten.</p>
          ) : (
            <div className="mb-3 grid grid-cols-2 gap-1.5">
              {movable.map((it) => {
                const on = !off.has(it.id);
                return (
                  <label key={it.id} className={cx('flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-[13px]', on ? 'bg-accent-soft/70 dark:bg-accent/25' : 'bg-black/[0.03] text-neutral-400 dark:bg-white/5')}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={state === 'running'}
                      onChange={() => {
                        const n = new Set(off);
                        if (on) n.add(it.id);
                        else n.delete(it.id);
                        setOff(n);
                      }}
                      className="h-4 w-4 accent-[#6d5ce8]"
                    />
                    <span className="min-w-0 flex-1 truncate">{it.name}</span>
                  </label>
                );
              })}
            </div>
          )}
          <p className="mb-3 text-[12px] text-neutral-500">Abgewählte Möbel bleiben stehen. Gesperrte Möbel und Teppiche werden nicht bewegt.</p>
          {state === 'running' ? (
            <div>
              <div className="mb-2 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.max(6, progress * 100)}%` }} />
              </div>
              <div className="flex items-center justify-between text-[13px] text-neutral-500">
                <span>Probiere Anordnungen aus …</span>
                <button type="button" className="font-semibold" onClick={() => cancelRef.current?.()}>
                  Abbrechen
                </button>
              </div>
            </div>
          ) : (
            <Button variant="primary" className="w-full" disabled={!moveIds.length} onClick={start}>
              ✨ Vorschläge berechnen
            </Button>
          )}
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </>
      )}

      {state === 'done' && (
        <div>
          <div className="mb-2 flex items-center justify-between text-[13px] text-neutral-500">
            <span>
              {proposals[0]?.tried.toLocaleString('de-DE')} Anordnungen geprüft · jetzt <b style={{ color: scoreColor(current) }}>⭐ {current}</b>
            </span>
            <button type="button" className="font-semibold text-accent dark:text-accent-dark" onClick={() => setState('idle')}>
              Neu
            </button>
          </div>
          {proposals.length > 0 && proposals.every((p) => p.total <= current) && <p className="mb-2 rounded-xl bg-[#dcf7ea] px-3 py-2 text-[13px] font-semibold text-[#1c7a55]">👍 Deine jetzige Einrichtung ist schon sehr gut – hier sind Alternativen.</p>}
          {proposals.length === 0 && <p className="text-sm">Keine passende Anordnung gefunden – versuch es mit weniger Möbeln.</p>}
          <div className="space-y-3">
            {proposals.map((p, i) => {
              const delta = p.total - current;
              return (
                <div key={i} className="overflow-hidden rounded-2xl border border-black/5 bg-white dark:border-white/10 dark:bg-neutral-800">
                  {room && <PlanThumb apt={apt} items={p.items} room={room} highlight={moved[i]} className="block max-h-[260px] w-full bg-white object-contain" />}
                  <div className="p-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[15px] font-bold">Vorschlag {i + 1}</span>
                      <span className="text-[15px] font-bold" style={{ color: scoreColor(p.total) }}>
                        ⭐ {p.total}
                      </span>
                      <span className={cx('text-[13px] font-semibold', delta > 0 ? 'text-emerald-600' : delta < 0 ? 'text-red-500' : 'text-neutral-400')}>{delta > 0 ? `+${delta}` : delta < 0 ? delta : '±0'}</span>
                      <span className="ml-auto text-[12px] text-neutral-500">{p.errors ? `${p.errors} Fehler` : p.warnings ? `${p.warnings} Warnung${p.warnings > 1 ? 'en' : ''}` : '✓ ohne Probleme'}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-neutral-500">
                      {p.categories
                        .filter((c) => c.score != null)
                        .map((c) => (
                          <span key={c.key}>
                            {c.emoji}{' '}
                            {c.score!.toLocaleString('de-DE', {
                              maximumFractionDigits: 1,
                            })}
                          </span>
                        ))}
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <Button variant="primary" onClick={() => apply(p)}>
                        Übernehmen
                      </Button>
                      <Button onClick={() => saveAsVariant(p, i)}>Als Variante</Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
