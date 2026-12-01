import type { Apartment, MeasureSource, Opening, OpeningKind } from '../model/types';
import { useStore } from '../store/useStore';
import { Badge, Button, NumberField, Section, Segmented, TextField } from './components';
import { formatM, polygonArea, round, slopeExtentFromPitch, wallLength } from '../geometry/geom';
import { roomMetrics } from '../render/planData';

export function SourceToggle({ value, onChange }: { value: MeasureSource; onChange: (v: MeasureSource) => void }) {
  return (
    <div className="mb-3">
      <span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">Herkunft der Maße</span>
      <Segmented<MeasureSource>
        value={value}
        onChange={onChange}
        options={[
          { value: 'estimated', label: 'Geschätzt' },
          { value: 'plan', label: 'Grundriss' },
          { value: 'measured', label: 'Gemessen' },
        ]}
      />
    </div>
  );
}

export function SourceBadge({ source }: { source: MeasureSource }) {
  return source === 'estimated' ? <Badge tone="warn">geschätzt</Badge> : source === 'plan' ? <Badge tone="info">Grundriss</Badge> : <Badge tone="ok">gemessen</Badge>;
}

const upd = (fn: (a: Apartment) => void) => useStore.getState().updateApartment(fn);

export function RoomForm({ id }: { id: string }) {
  const apt = useStore((s) => s.project.apartment);
  const r = apt.rooms.find((x) => x.id === id);
  if (!r) return null;
  const m = roomMetrics(apt).find((x) => x.room.id === id)!;
  const set = (fn: (room: NonNullable<typeof r>) => void) => upd((a) => fn(a.rooms.find((x) => x.id === id)!));
  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <Stat label="Fläche" value={`${m.area.toLocaleString('de-DE', { maximumFractionDigits: 2 })} m²`} />
        <Stat label="Wohnfläche*" value={`${m.livingArea.toLocaleString('de-DE', { maximumFractionDigits: 2 })} m²`} />
        <Stat label="Max. Maße" value={`${formatM(m.width)} × ${formatM(m.depth)}`} />
      </div>
      <p className="mb-3 text-xs text-neutral-500">* nach Wohnflächenverordnung: unter 1 m Höhe 0 %, 1–2 m 50 %, Balkon 25 %. Fläche mit Höhe &lt; 2 m: {m.lowArea.toLocaleString('de-DE', { maximumFractionDigits: 2 })} m².</p>
      <SourceToggle value={r.source} onChange={(v) => set((x) => (x.source = v))} />
      <div className="mb-3 grid grid-cols-2 gap-2">
        <TextField label="Name" value={r.name} onChange={(v) => set((x) => (x.name = v))} />
        <NumberField label="Raumhöhe" value={r.ceilingHeight} onChange={(v) => set((x) => (x.ceilingHeight = v))} min={100} />
      </div>
      <Section title={`Eckpunkte (${r.polygon.length})`}>
        <div className="space-y-2">
          {r.polygon.map((p, i) => (
            <div key={i} className="grid grid-cols-[28px_1fr_1fr] items-end gap-2">
              <span className="pb-3 text-xs tabular-nums text-neutral-500">P{i + 1}</span>
              <NumberField small label="x" value={p.x} onChange={(v) => set((x) => (x.polygon[i].x = v))} />
              <NumberField small label="y" value={p.y} onChange={(v) => set((x) => (x.polygon[i].y = v))} />
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-500">Kantenlängen: {r.polygon.map((p, i) => round(Math.hypot(r.polygon[(i + 1) % r.polygon.length].x - p.x, r.polygon[(i + 1) % r.polygon.length].y - p.y), 1).toLocaleString('de-DE')).join(' · ')} cm · Fläche {round(polygonArea(r.polygon) / 10000, 2).toLocaleString('de-DE')} m²</p>
      </Section>
    </div>
  );
}

export function WallForm({ id }: { id: string }) {
  const w = useStore((s) => s.project.apartment.walls.find((x) => x.id === id));
  if (!w) return null;
  const set = (fn: (x: NonNullable<typeof w>) => void) => upd((a) => fn(a.walls.find((x) => x.id === id)!));
  return (
    <div>
      <p className="mb-3 text-sm text-neutral-500">
        {w.note ?? 'Wand'} · Länge (Achse) {round(wallLength(w), 1).toLocaleString('de-DE')} cm
      </p>
      <SourceToggle value={w.source} onChange={(v) => set((x) => (x.source = v))} />
      <div className="mb-3">
        <Segmented
          value={w.kind}
          onChange={(v) => set((x) => (x.kind = v))}
          options={[
            { value: 'exterior', label: 'Außen' },
            { value: 'loadBearing', label: 'Tragend' },
            { value: 'interior', label: 'Innen' },
            { value: 'railing', label: 'Geländer' },
          ]}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Dicke" value={w.thickness} onChange={(v) => set((x) => (x.thickness = v))} min={1} />
        <NumberField label="Höhe" value={w.height} onChange={(v) => set((x) => (x.height = v))} min={1} />
        <NumberField label="Anfang x" value={w.a.x} onChange={(v) => set((x) => (x.a.x = v))} />
        <NumberField label="Anfang y" value={w.a.y} onChange={(v) => set((x) => (x.a.y = v))} />
        <NumberField label="Ende x" value={w.b.x} onChange={(v) => set((x) => (x.b.x = v))} />
        <NumberField label="Ende y" value={w.b.y} onChange={(v) => set((x) => (x.b.y = v))} />
      </div>
      <p className="mt-2 text-xs text-neutral-500">Tipp: Um eine Wand samt angrenzender Räume zu verschieben, nutze „Maßkette strecken“ im Grundriss-Editor – so bleiben Räume und Wände konsistent.</p>
    </div>
  );
}

const OPENING_KINDS: { value: OpeningKind; label: string }[] = [
  { value: 'door', label: 'Tür' },
  { value: 'entranceDoor', label: 'Eingang' },
  { value: 'window', label: 'Fenster' },
  { value: 'balconyDoor', label: 'Balkontür' },
  { value: 'roofWindow', label: 'Dachfenster' },
  { value: 'passage', label: 'Durchgang' },
];

export function OpeningForm({ id }: { id: string }) {
  const apt = useStore((s) => s.project.apartment);
  const o = apt.openings.find((x) => x.id === id);
  if (!o) return null;
  const w = apt.walls.find((x) => x.id === o.wallId);
  const set = (fn: (x: Opening) => void) => upd((a) => fn(a.openings.find((x) => x.id === id)!));
  const isDoor = o.kind === 'door' || o.kind === 'entranceDoor' || o.kind === 'balconyDoor';
  return (
    <div>
      <SourceToggle value={o.source} onChange={(v) => set((x) => (x.source = v))} />
      <div className="mb-3 grid grid-cols-3 gap-1.5">
        {OPENING_KINDS.map((k) => (
          <button key={k.value} type="button" onClick={() => set((x) => (x.kind = k.value))} className={`h-10 rounded-xl text-sm font-medium ${o.kind === k.value ? 'bg-accent text-white dark:bg-accent-dark dark:text-black' : 'bg-black/[0.05] dark:bg-white/10'}`}>
            {k.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Breite" value={o.width} onChange={(v) => set((x) => (x.width = v))} min={10} />
        <NumberField label="Höhe" value={o.height} onChange={(v) => set((x) => (x.height = v))} min={10} />
        <NumberField label="Brüstung" value={o.sill} onChange={(v) => set((x) => (x.sill = v))} min={0} />
        <NumberField label="Mitte ab Wandanfang" value={o.offset} onChange={(v) => set((x) => (x.offset = v))} hint={w ? `Wandlänge ${round(wallLength(w), 1)} cm` : undefined} />
      </div>
      {isDoor && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button onClick={() => set((x) => (x.swingSide = x.swingSide === 1 ? -1 : 1))}>Aufschlag wechseln</Button>
          <Button onClick={() => set((x) => (x.hinge = x.hinge === 'start' ? 'end' : 'start'))}>Bandseite wechseln</Button>
        </div>
      )}
      {!isDoor && (
        <div className="mt-3">
          <Button onClick={() => set((x) => (x.swingSide = x.swingSide === 1 ? -1 : 1))}>Innenseite wechseln</Button>
        </div>
      )}
      <div className="mt-3">
        <Button variant="danger" onClick={() => upd((a) => (a.openings = a.openings.filter((x) => x.id !== id)))}>
          Öffnung entfernen
        </Button>
      </div>
    </div>
  );
}

export function SlopeForm({ id }: { id: string }) {
  const s = useStore((st) => st.project.apartment.slopes.find((x) => x.id === id));
  const setParam = useStore((st) => st.setSlopeParam);
  if (!s) return null;
  const set = (fn: (x: NonNullable<typeof s>) => void) => upd((a) => fn(a.slopes.find((x) => x.id === id)!));
  const computed = slopeExtentFromPitch(s.kneeHeight, s.roomHeight, s.pitchDeg);
  return (
    <div>
      <p className="mb-3 text-sm text-neutral-500">{s.note}</p>
      <SourceToggle value={s.source} onChange={(v) => set((x) => (x.source = v))} />
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Kniestockhöhe" value={s.kneeHeight} onChange={(v) => setParam(id, 'kneeHeight', v)} min={0} />
        <NumberField label="Dachneigung" unit="°" value={s.pitchDeg} onChange={(v) => setParam(id, 'pitchDeg', v)} min={5} max={85} step={0.5} />
        <NumberField label="Raumhöhe (volle Höhe)" value={s.roomHeight} onChange={(v) => setParam(id, 'roomHeight', v)} min={s.kneeHeight + 1} />
        <NumberField label="Ausdehnung (horizontal)" value={s.extent} onChange={(v) => setParam(id, 'extent', v)} min={1} hint="ändert die Neigung" />
      </div>
      <Section title="Lage der Kniestock-Linie (Innenkante)">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="Anfang x" value={s.line.a.x} onChange={(v) => set((x) => (x.line.a.x = v))} />
          <NumberField label="Anfang y" value={s.line.a.y} onChange={(v) => set((x) => (x.line.a.y = v))} />
          <NumberField label="Ende x" value={s.line.b.x} onChange={(v) => set((x) => (x.line.b.x = v))} />
          <NumberField label="Ende y" value={s.line.b.y} onChange={(v) => set((x) => (x.line.b.y = v))} />
        </div>
        <div className="mt-2">
          <Button onClick={() => set((x) => (x.inwardSide = x.inwardSide === 1 ? -1 : 1))}>Raumseite wechseln</Button>
        </div>
      </Section>
      <p className="text-xs text-neutral-500">
        Kontrolle: Aus Kniestock, Neigung und Raumhöhe ergibt sich eine Ausdehnung von {round(computed, 1).toLocaleString('de-DE')} cm. Stehhöhe 2,00 m ab {round(((200 - s.kneeHeight) / Math.max(1, s.roomHeight - s.kneeHeight)) * s.extent, 0)} cm Abstand vom Kniestock.
      </p>
    </div>
  );
}

export function FixtureForm({ id }: { id: string }) {
  const f = useStore((s) => s.project.apartment.fixtures.find((x) => x.id === id));
  if (!f) return null;
  const set = (fn: (x: NonNullable<typeof f>) => void) => upd((a) => fn(a.fixtures.find((x) => x.id === id)!));
  return (
    <div>
      <p className="mb-3 text-sm text-neutral-500">Fester Einbau (Bestand). Wird bei der Kollisionsprüfung berücksichtigt.</p>
      <SourceToggle value={f.source} onChange={(v) => set((x) => (x.source = v))} />
      <div className="grid grid-cols-2 gap-2">
        <TextField label="Name" value={f.name} onChange={(v) => set((x) => (x.name = v))} />
        <NumberField label="Drehung" unit="°" value={f.rotation} onChange={(v) => set((x) => (x.rotation = v))} />
        <NumberField label="Breite" value={f.width} onChange={(v) => set((x) => (x.width = v))} min={1} />
        <NumberField label="Tiefe" value={f.depth} onChange={(v) => set((x) => (x.depth = v))} min={1} />
        <NumberField label="Höhe" value={f.height} onChange={(v) => set((x) => (x.height = v))} min={0} />
        <NumberField label="Unterkante z" value={f.z} onChange={(v) => set((x) => (x.z = v))} min={0} />
        <NumberField label="Mitte x" value={f.x} onChange={(v) => set((x) => (x.x = v))} />
        <NumberField label="Mitte y" value={f.y} onChange={(v) => set((x) => (x.y = v))} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-black/[0.04] p-2 dark:bg-white/[0.06]">
      <div className="text-[11px] text-neutral-500">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
    </div>
  );
}
