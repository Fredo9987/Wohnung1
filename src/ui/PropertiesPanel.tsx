import type { FurnitureItem, HeightSource } from '../model/types';
import { selectedItem, useStore } from '../store/useStore';
import { useValidation } from '../editor/validation';
import { Badge, Button, COLOR_SWATCHES, NumberField, Section, Segmented, TextField, cx } from './components';
import { IconCopy, IconLock, IconRotate, IconRotateL, IconTrash, IconUnlock, IconWarn } from './icons';
import { FixtureForm, OpeningForm, RoomForm, SlopeForm, WallForm } from './GeometryForms';
import { ceilingAt } from '../checks/validate';
import { footprintParts } from '../checks/footprint';
import { round } from '../geometry/geom';

export function selectionTitle(): string {
  const s = useStore.getState();
  const sel = s.selection;
  if (!sel) return '';
  const a = s.project.apartment;
  if (sel.kind === 'item') return selectedItem(s)?.name ?? '';
  if (sel.kind === 'room') return a.rooms.find((r) => r.id === sel.id)?.name ?? 'Raum';
  if (sel.kind === 'fixture') return a.fixtures.find((r) => r.id === sel.id)?.name ?? 'Einbau';
  if (sel.kind === 'wall') return 'Wand';
  if (sel.kind === 'opening') {
    const o = a.openings.find((x) => x.id === sel.id);
    return o ? ({ door: 'Tür', entranceDoor: 'Wohnungstür', window: 'Fenster', balconyDoor: 'Balkontür', roofWindow: 'Dachfenster', passage: 'Durchgang' } as const)[o.kind] : 'Öffnung';
  }
  return a.slopes.find((x) => x.id === sel.id)?.name ?? 'Dachschräge';
}

export default function PropertiesPanel() {
  const selection = useStore((s) => s.selection);
  const item = useStore(selectedItem);
  if (!selection) return <p className="py-6 text-center text-sm text-neutral-500">Tippe ein Möbelstück, einen Raum oder eine Wand an, um Eigenschaften zu sehen.</p>;
  if (selection.kind === 'item') return item ? <ItemProps it={item} /> : null;
  if (selection.kind === 'room') return <RoomForm id={selection.id} />;
  if (selection.kind === 'wall') return <WallForm id={selection.id} />;
  if (selection.kind === 'opening') return <OpeningForm id={selection.id} />;
  if (selection.kind === 'slope') return <SlopeForm id={selection.id} />;
  return <FixtureForm id={selection.id} />;
}

export function ItemQuickActions({ it }: { it: FurnitureItem }) {
  const s = useStore.getState();
  return (
    <div className="grid grid-cols-5 gap-1.5">
      <QA label="−90°" onClick={() => s.rotateItem(it.id, -90)} icon={<IconRotateL size={20} />} />
      <QA label="+90°" onClick={() => s.rotateItem(it.id, 90)} icon={<IconRotate size={20} />} />
      <QA label="Duplizieren" onClick={() => s.duplicateItem(it.id)} icon={<IconCopy size={20} />} />
      <QA label={it.locked ? 'Entsperren' : 'Sperren'} onClick={() => s.updateItem(it.id, { locked: !it.locked })} icon={it.locked ? <IconUnlock size={20} /> : <IconLock size={20} />} />
      <QA label="Löschen" danger onClick={() => s.deleteItem(it.id)} icon={<IconTrash size={20} />} />
    </div>
  );
}

function QA({ label, onClick, icon, danger }: { label: string; onClick: () => void; icon: React.ReactNode; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cx('flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium active:scale-95', danger ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-black/[0.05] dark:bg-white/10')}>
      {icon}
      {label}
    </button>
  );
}

function ItemProps({ it }: { it: FurnitureItem }) {
  const update = useStore((s) => s.updateItem);
  const apt = useStore((s) => s.project.apartment);
  const validation = useValidation();
  const issues = validation.byItem.get(it.id) ?? [];
  const room = apt.rooms.find((r) => r.id === (validation.roomOf.get(it.id) ?? it.roomId));
  const set = (patch: Partial<FurnitureItem>) => update(it.id, patch);
  const minCeil = Math.min(...footprintParts(it).flat().map((p) => ceilingAt(apt, p)));
  const p = it.params ?? {};
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-neutral-500">
        <span>{it.category}</span>
        <span>·</span>
        <span>{room?.name ?? 'außerhalb'}</span>
        {Number.isFinite(minCeil) && minCeil < 250 && <Badge tone="warn">Decke hier min. {round(minCeil, 0)} cm</Badge>}
      </div>
      <ItemQuickActions it={it} />
      {issues.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {issues.map((i) => (
            <div key={i.id} className={cx('flex gap-2 rounded-xl p-2.5 text-[13px] leading-snug', i.severity === 'error' ? 'bg-red-500/10 text-red-700 dark:text-red-300' : i.severity === 'warning' ? 'bg-amber-400/15 text-amber-800 dark:text-amber-200' : 'bg-sky-500/10 text-sky-800 dark:text-sky-200')}>
              <IconWarn size={16} className="mt-0.5 shrink-0" />
              <span>{i.message}</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4" />
      <Section title="Bezeichnung">
        <TextField label="Name" value={it.name} onChange={(v) => set({ name: v })} />
      </Section>
      <Section title="Maße">
        <div className="grid grid-cols-3 gap-2">
          <NumberField small label="Breite" value={it.width} onChange={(v) => set({ width: v })} min={1} />
          <NumberField small label="Tiefe" value={it.depth} onChange={(v) => set({ depth: v })} min={1} />
          <NumberField small label="Höhe" value={it.height} onChange={(v) => set({ height: v, heightSource: it.heightSource === 'default' || it.heightSource === 'unknown' ? 'measured' : it.heightSource })} min={0} />
        </div>
        <div className="mt-2">
          <span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">Höhe ist …</span>
          <Segmented<HeightSource>
            value={it.heightSource}
            onChange={(v) => set({ heightSource: v })}
            options={[
              { value: 'measured', label: 'Gemessen' },
              { value: 'default', label: 'Standardwert' },
              { value: 'unknown', label: 'Unbekannt' },
            ]}
          />
        </div>
        {it.symbol === 'bed' && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <NumberField label="Liegefläche Breite" value={Number(p.mattressWidth ?? it.width - 10)} onChange={(v) => set({ params: { ...p, mattressWidth: v } })} min={50} />
            <NumberField label="Liegefläche Länge" value={Number(p.mattressLength ?? it.depth - 10)} onChange={(v) => set({ params: { ...p, mattressLength: v } })} min={100} />
            <p className="col-span-2 text-xs text-neutral-500">Breite/Tiefe oben = Außenmaß des Bettrahmens.</p>
          </div>
        )}
        {it.symbol === 'cornerSofa' && (
          <div className="mt-3 grid grid-cols-2 items-end gap-2">
            <NumberField label="Sitztiefe (lange Seite)" value={Number(p.seatDepth ?? 95)} onChange={(v) => set({ params: { ...p, seatDepth: v } })} min={40} />
            <Button onClick={() => set({ params: { ...p, chaise: p.chaise === 'left' ? 'right' : 'left' } })}>Ecke: {p.chaise === 'left' ? 'links' : 'rechts'}</Button>
          </div>
        )}
      </Section>
      <Section title="Position">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="Drehung" unit="°" value={it.rotation} onChange={(v) => set({ rotation: v })} step={5} />
          <NumberField label="Unterkante über Boden (z)" value={it.z} onChange={(v) => set({ z: v })} min={0} />
          <NumberField label="Mitte x" value={round(it.x, 1)} onChange={(v) => set({ x: v })} />
          <NumberField label="Mitte y" value={round(it.y, 1)} onChange={(v) => set({ y: v })} />
        </div>
      </Section>
      <Section title="Aussehen & Preis">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {COLOR_SWATCHES.map((c) => (
            <button key={c} type="button" aria-label={`Farbe ${c}`} onClick={() => set({ color: c })} className={cx('h-9 w-9 rounded-full border border-black/10 dark:border-white/20', it.color === c && 'ring-2 ring-accent ring-offset-2 dark:ring-offset-neutral-900')} style={{ background: c }} />
          ))}
          <label className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-dashed border-neutral-400 text-xs" title="Eigene Farbe">
            +
            <input type="color" className="absolute inset-0 opacity-0" value={/^#[0-9a-f]{6}$/i.test(it.color) ? it.color : '#888888'} onChange={(e) => set({ color: e.target.value })} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <TextField label="Material" value={it.material} onChange={(v) => set({ material: v })} />
          <NumberField label="Kaufpreis" unit="€" value={it.price} onChange={(v) => set({ price: v })} min={0} />
        </div>
      </Section>
    </div>
  );
}
