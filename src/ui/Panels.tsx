import { useMemo, useRef, useState } from 'react';
import { activeItems, useStore } from '../store/useStore';
import { useValidation } from '../editor/validation';
import { GLOBAL_ITEM } from '../checks/validate';
import { Badge, Button, Dialog, NumberField, Section, Segmented, TextField, Toggle, cx } from './components';
import { IconCopy, IconDownload, IconEdit, IconImage, IconFile, IconReset, IconTrash, IconUpload, IconWarn, IconPlus, IconCheck } from './icons';
import { exportApartmentJson, exportPngFile, exportProjectJson, exportSvgFile, importProjectFile, itemsToCsv, saveFile } from '../io/files';
import { centerOn } from '../editor/PlanCanvas';
import { CATEGORIES, type CatalogEntry, type SymbolKind } from '../model/types';
import { uid } from '../model/factory';
import { SymbolThumb } from './SymbolThumb';
import { useTheme } from './useTheme';
import { dimensionChains } from '../render/planData';
import { round } from '../geometry/geom';
import { SourceBadge } from './GeometryForms';
import { layoutScore, scoreColor } from './WellbeingPanel';

// ------------------------------------------------------------------ Ansicht
export function ViewPanel() {
  const prefs = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);
  const minWalkway = useStore((s) => s.project.settings.minWalkway);
  const commit = useStore((s) => s.commit);
  return (
    <div>
      <Section title="Raster">
        <Segmented
          value={prefs.grid}
          onChange={(v) => setPrefs({ grid: v })}
          options={[
            { value: 0, label: 'Aus' },
            { value: 5, label: '5 cm' },
            { value: 10, label: '10 cm' },
          ]}
        />
      </Section>
      <Section title="Einblenden">
        <div className="divide-y divide-black/5 dark:divide-white/10">
          <Toggle label="Maßketten & Raummaße" checked={prefs.showDims} onChange={(v) => setPrefs({ showDims: v })} />
          <Toggle label="Dachschrägen" hint="Schraffur < 1,50 m, Höhenlinien 1,50 / 1,80 / 2,00 m" checked={prefs.showSlopes} onChange={(v) => setPrefs({ showSlopes: v })} />
          <Toggle label="Abstände zum ausgewählten Möbel" checked={prefs.showDistances} onChange={(v) => setPrefs({ showDistances: v })} />
          <Toggle label="Kollisionsprüfung markieren" checked={prefs.showChecks} onChange={(v) => setPrefs({ showChecks: v })} />
          <Toggle label="Beschriftungen" checked={prefs.showLabels} onChange={(v) => setPrefs({ showLabels: v })} />
          <Toggle label="Einrasten an Wänden & Möbeln" hint="Am Mac: ⌥ gedrückt halten für freies Verschieben" checked={prefs.snap} onChange={(v) => setPrefs({ snap: v })} />
        </div>
      </Section>
      <Section title="Darstellung">
        <Segmented
          value={prefs.theme}
          onChange={(v) => setPrefs({ theme: v })}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Hell' },
            { value: 'dark', label: 'Dunkel' },
          ]}
        />
      </Section>
      <Section title="Prüfregeln">
        <NumberField label="Mindestbreite Laufwege" value={minWalkway} onChange={(v) => commit((d) => (d.settings.minWalkway = v))} min={40} max={150} />
      </Section>
    </div>
  );
}

// ------------------------------------------------------------------ Varianten
export function VariantsPanel({ onDone }: { onDone?: () => void }) {
  const project = useStore((s) => s.project);
  const s = useStore.getState();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => s.setSheet('auto')} className="spring flex flex-col items-start rounded-2xl bg-accent-soft p-3 text-left dark:bg-accent/25">
          <span className="text-xl">✨</span>
          <span className="text-[14px] font-bold">Automatisch einrichten</span>
          <span className="text-[12px] text-neutral-500">Top 3 Anordnungen für einen Raum</span>
        </button>
        <button type="button" onClick={() => s.setSheet('compare')} className="spring flex flex-col items-start rounded-2xl bg-black/[0.04] p-3 text-left dark:bg-white/10">
          <span className="text-xl">⚖️</span>
          <span className="text-[14px] font-bold">Vergleichen</span>
          <span className="text-[12px] text-neutral-500">Zwei Varianten nebeneinander</span>
        </button>
      </div>
      <div className="space-y-2">
        {project.layouts.map((l) => {
          const active = l.id === project.activeLayoutId;
          const total = l.items.reduce((a, it) => a + (it.price ?? 0), 0);
          return (
            <div key={l.id} className={cx('rounded-2xl border p-3 transition', active ? 'border-accent bg-accent-soft/60 dark:border-accent-dark dark:bg-accent/20' : 'border-black/5 bg-white dark:border-white/10 dark:bg-neutral-800')}>
              {editing === l.id ? (
                <TextField
                  label="Name der Variante"
                  value={l.name}
                  onChange={(v) => {
                    s.renameLayout(l.id, v.trim() || l.name);
                    setEditing(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="block w-full text-left"
                  onClick={() => {
                    s.setActiveLayout(l.id);
                    onDone?.();
                  }}
                >
                  <div className="flex items-center gap-2">
                    {active && <IconCheck size={18} className="text-accent dark:text-accent-dark" />}
                    <span className="font-semibold">{l.name}</span>
                  </div>
                  {l.description && <div className="mt-0.5 text-[13px] text-neutral-500">{l.description}</div>}
                  <div className="mt-1 text-xs text-neutral-500">
                    <ScoreBadge layoutId={l.id} key={l.updatedAt} /> · {l.items.length} Möbel{total > 0 ? ` · ${total.toLocaleString('de-DE')} €` : ''} · geändert {new Date(l.updatedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}
                  </div>
                </button>
              )}
              <div className="mt-2 flex gap-1.5">
                <SmallBtn onClick={() => setEditing(l.id)} icon={<IconEdit size={16} />}>Umbenennen</SmallBtn>
                <SmallBtn onClick={() => s.duplicateLayout(l.id)} icon={<IconCopy size={16} />}>Duplizieren</SmallBtn>
                <SmallBtn danger onClick={() => confirm(`Variante „${l.name}“ löschen?`) && s.deleteLayout(l.id)} icon={<IconTrash size={16} />}>Löschen</SmallBtn>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button variant="primary" onClick={() => s.addLayout(`Variante ${project.layouts.length + 1}`)}>
          <IconPlus size={18} /> Neue leere Variante
        </Button>
        <Button onClick={() => confirm('Alle Möbel der aktuellen Variante entfernen (leerer Grundriss)?') && s.clearLayout(project.activeLayoutId)}>
          <IconReset size={18} /> Aktuelle Variante leeren
        </Button>
        <Button onClick={() => s.restorePresets()}>Vorschläge erneut hinzufügen</Button>
      </div>
    </div>
  );
}

function ScoreBadge({ layoutId }: { layoutId: string }) {
  const n = useMemo(() => layoutScore(layoutId), [layoutId]);
  if (n == null) return null;
  return (
    <span className="font-bold" style={{ color: scoreColor(n) }}>
      ⭐ {n}
    </span>
  );
}

function SmallBtn({ children, onClick, icon, danger }: { children: React.ReactNode; onClick: () => void; icon: React.ReactNode; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cx('flex h-9 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium', danger ? 'text-red-600 hover:bg-red-500/10 dark:text-red-400' : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/10')}>
      {icon}
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ Prüfungen
export function IssuesPanel({ onPick }: { onPick?: () => void }) {
  const v = useValidation();
  const items = useStore(activeItems);
  const select = useStore((s) => s.select);
  const [showInfo, setShowInfo] = useState(false);
  const errors = v.issues.filter((i) => i.severity === 'error');
  const warnings = v.issues.filter((i) => i.severity === 'warning');
  const infos = v.issues.filter((i) => i.severity === 'info');
  const list = [...errors, ...warnings, ...(showInfo ? infos : [])];
  const estimated = useStore((s) => s.project.apartment.rooms.some((r) => r.source === 'estimated'));
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Badge tone="error">{errors.length} Fehler</Badge>
        <Badge tone="warn">{warnings.length} Warnungen</Badge>
        <button type="button" onClick={() => setShowInfo(!showInfo)}>
          <Badge tone="info">
            {infos.length} Hinweise {showInfo ? 'ausblenden' : 'zeigen'}
          </Badge>
        </button>
      </div>
      {estimated && (
        <div className="mb-3 rounded-xl bg-amber-400/15 p-3 text-[13px] text-amber-900 dark:text-amber-100">
          Teile der Wohnungsgeometrie sind aus dem Planfoto <b>abgeleitet</b> (± 5–10 cm). Alle Prüfungen sind nur so genau wie die hinterlegten Maße – siehe Hilfe › Annahmen.
        </div>
      )}
      {list.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">Keine Probleme gefunden. 🎉</p>}
      <div className="space-y-1.5">
        {list.map((i) => {
          const it = items.find((x) => x.id === i.itemId);
          return (
            <button
              key={i.id}
              type="button"
              onClick={() => {
                if (it) {
                  select({ kind: 'item', id: it.id });
                  centerOn({ x: it.x, y: it.y });
                  onPick?.();
                } else if (i.itemId === GLOBAL_ITEM && i.otherId) {
                  select({ kind: 'opening', id: i.otherId });
                }
              }}
              className={cx('flex w-full gap-2 rounded-xl p-2.5 text-left text-[13px] leading-snug', i.severity === 'error' ? 'bg-red-500/10 text-red-700 dark:text-red-300' : i.severity === 'warning' ? 'bg-amber-400/15 text-amber-800 dark:text-amber-200' : 'bg-sky-500/10 text-sky-800 dark:text-sky-200')}
            >
              <IconWarn size={16} className="mt-0.5 shrink-0" />
              <span>{i.message}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Möbelliste & Kosten
export function FurnitureList() {
  const items = useStore(activeItems);
  const rooms = useStore((s) => s.project.apartment.rooms);
  const select = useStore((s) => s.select);
  const update = useStore((s) => s.updateItem);
  const v = useValidation();
  const total = items.reduce((a, it) => a + (it.price ?? 0), 0);
  const withPrice = items.filter((i) => i.price != null).length;
  const byRoom = rooms
    .map((r) => ({ room: r, list: items.filter((i) => (v.roomOf.get(i.id) ?? i.roomId) === r.id) }))
    .filter((g) => g.list.length);
  const outside = items.filter((i) => !(v.roomOf.get(i.id) ?? i.roomId));
  const groups = [...byRoom, ...(outside.length ? [{ room: { id: '-', name: 'Außerhalb' }, list: outside }] : [])];
  return (
    <div>
      <div className="mb-4 flex items-end justify-between rounded-2xl bg-black/[0.04] p-4 dark:bg-white/[0.06]">
        <div>
          <div className="text-xs text-neutral-500">Gesamtkosten (eingetragene Preise)</div>
          <div className="text-2xl font-semibold tabular-nums">{total.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}</div>
          <div className="text-xs text-neutral-500">
            {withPrice} von {items.length} Möbeln mit Preis
          </div>
        </div>
        <Button onClick={() => saveFile(new Blob(['﻿' + itemsToCsv()], { type: 'text/csv' }), 'moebelliste.csv')}>
          <IconDownload size={18} /> CSV
        </Button>
      </div>
      {groups.map((g) => (
        <Section key={g.room.id} title={`${g.room.name} (${g.list.length})`} right={<span className="text-xs tabular-nums text-neutral-500">{g.list.reduce((a, i) => a + (i.price ?? 0), 0).toLocaleString('de-DE')} €</span>}>
          <div className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white dark:divide-white/10 dark:bg-neutral-800">
            {g.list.map((it) => (
              <div key={it.id} className="flex items-center gap-2 p-2.5">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => {
                    select({ kind: 'item', id: it.id });
                    centerOn({ x: it.x, y: it.y });
                  }}
                >
                  <div className="flex items-center gap-1.5 truncate text-[14px] font-medium">
                    {v.worst.get(it.id) === 'error' && <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />}
                    {v.worst.get(it.id) === 'warning' && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />}
                    {it.name}
                  </div>
                  <div className="text-xs tabular-nums text-neutral-500">
                    {it.width} × {it.depth} × {it.height} cm{it.heightSource !== 'measured' ? ' (H ungesichert)' : ''}
                  </div>
                </button>
                <div className="w-28 shrink-0">
                  <NumberField small label="" unit="€" value={it.price} onChange={(p) => update(it.id, { price: p })} min={0} />
                </div>
              </div>
            ))}
          </div>
        </Section>
      ))}
      {items.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">Diese Variante enthält noch keine Möbel.</p>}
    </div>
  );
}

// ------------------------------------------------------------------ Projekt / Mehr
export function ProjectPanel() {
  const setSheet = useStore((s) => s.setSheet);
  const setProject = useStore((s) => s.setProject);
  const showToast = useStore((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      showToast(ok);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <Section>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['🎨', 'Varianten', () => setSheet('variants')],
              ['✨', 'Auto-Einrichten', () => setSheet('auto')],
              ['⚖️', 'Vergleichen', () => setSheet('compare')],
              ['⭐', 'Bewertung', () => setSheet('score')],
              ['👀', 'Ansicht', () => setSheet('view')],
              [
                '📏',
                'Messen',
                () => {
                  const st = useStore.getState();
                  st.setMode3d(false);
                  st.setTool('measure');
                  setSheet('none');
                },
              ],
              ['🧾', 'Liste & Kosten', () => setSheet('list')],
              ['📐', 'Grundriss', () => setSheet('geometry')],
              ['💡', 'Hilfe', () => setSheet('help')],
            ] as [string, string, () => void][]
          ).map(([e, l, fn]) => (
            <button key={l} type="button" onClick={fn} className="spring flex h-[74px] flex-col items-center justify-center gap-1 rounded-2xl bg-black/[0.04] text-[12.5px] font-semibold dark:bg-white/10">
              <span className="text-[22px] leading-none">{e}</span>
              {l}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Export">
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={busy} onClick={() => run(exportPngFile, 'PNG exportiert')}>
            <IconImage size={18} /> PNG
          </Button>
          <Button disabled={busy} onClick={() => run(exportSvgFile, 'SVG exportiert')}>
            <IconFile size={18} /> SVG
          </Button>
          <Button disabled={busy} onClick={() => run(exportProjectJson, 'Projekt exportiert')}>
            <IconDownload size={18} /> Projekt (JSON)
          </Button>
          <Button disabled={busy} onClick={() => run(exportApartmentJson, 'Geometrie exportiert')}>
            <IconDownload size={18} /> Nur Grundriss (JSON)
          </Button>
        </div>
      </Section>
      <Section title="Import">
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const p = await importProjectFile(f);
              if (!confirm(`Projekt mit ${p.layouts.length} Variante(n) laden? Das aktuelle Projekt wird ersetzt (rückgängig möglich).`)) return;
              setProject(p);
              useStore.getState().select(null);
              showToast('Projekt importiert');
            } catch (err) {
              alert(`Import fehlgeschlagen: ${(err as Error).message}`);
            }
          }}
        />
        <Button className="w-full" onClick={() => fileRef.current?.click()}>
          <IconUpload size={18} /> Projekt oder Grundriss (JSON) laden
        </Button>
      </Section>
      <Section title="Zurücksetzen">
        <div className="grid grid-cols-1 gap-2">
          <Button variant="danger" onClick={() => confirm('Wohnungsgeometrie auf die mitgelieferte apartment.json zurücksetzen?') && useStore.getState().resetApartment()}>
            Grundriss-Geometrie zurücksetzen
          </Button>
        </div>
      </Section>
      <p className="text-xs text-neutral-500">Alle Daten werden automatisch lokal auf diesem Gerät gespeichert (IndexedDB). Kein Konto, kein Server. Für die Übertragung zwischen iPhone und Mac: Projekt als JSON exportieren und dort importieren.</p>
    </div>
  );
}

// ------------------------------------------------------------------ Grundriss-Editor
export function GeometryEditor() {
  const apt = useStore((s) => s.project.apartment);
  const select = useStore((s) => s.select);
  const setSheet = useStore((s) => s.setSheet);
  const [tab, setTab] = useState<'chain' | 'rooms' | 'walls' | 'openings' | 'slopes' | 'fixtures'>('chain');
  const pick = (kind: 'room' | 'wall' | 'opening' | 'slope' | 'fixture', id: string) => {
    select({ kind, id });
    setSheet('props');
  };
  const roomName = (id?: string) => apt.rooms.find((r) => r.id === id)?.name ?? id ?? '';
  return (
    <div>
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {(
          [
            ['chain', 'Maßketten'],
            ['rooms', 'Räume'],
            ['walls', 'Wände'],
            ['openings', 'Türen & Fenster'],
            ['slopes', 'Dachschrägen'],
            ['fixtures', 'Einbauten'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={cx('h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium', tab === k ? 'bg-neutral-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/10')}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'chain' && <ChainEditor />}
      {tab === 'rooms' && <PickList items={apt.rooms.map((r) => ({ id: r.id, title: r.name, sub: `${r.polygon.length} Eckpunkte · Höhe ${r.ceilingHeight} cm`, source: r.source }))} onPick={(id) => pick('room', id)} />}
      {tab === 'walls' && <PickList items={apt.walls.map((w) => ({ id: w.id, title: w.note ?? w.id, sub: `${w.kind} · ${w.thickness} cm dick · (${w.a.x}|${w.a.y}) → (${w.b.x}|${w.b.y})`, source: w.source }))} onPick={(id) => pick('wall', id)} />}
      {tab === 'openings' && (
        <PickList
          items={apt.openings.map((o) => ({ id: o.id, title: `${({ door: 'Tür', entranceDoor: 'Wohnungstür', window: 'Fenster', balconyDoor: 'Balkontür', roofWindow: 'Dachfenster', passage: 'Durchgang' } as const)[o.kind]} ${(o.rooms ?? []).map(roomName).join(' / ')}`, sub: `${o.width} × ${o.height} cm${o.sill ? `, Brüstung ${o.sill}` : ''}`, source: o.source }))}
          onPick={(id) => pick('opening', id)}
        />
      )}
      {tab === 'slopes' && <PickList items={apt.slopes.map((s) => ({ id: s.id, title: s.name, sub: `Kniestock ${s.kneeHeight} cm · ${s.pitchDeg}° · Ausdehnung ${s.extent} cm`, source: s.source }))} onPick={(id) => pick('slope', id)} />}
      {tab === 'fixtures' && <PickList items={apt.fixtures.map((f) => ({ id: f.id, title: f.name, sub: `${f.width} × ${f.depth} × ${f.height} cm · ${roomName(f.roomId)}`, source: f.source }))} onPick={(id) => pick('fixture', id)} />}
    </div>
  );
}

function PickList({ items, onPick }: { items: { id: string; title: string; sub: string; source: 'plan' | 'estimated' | 'measured' }[]; onPick: (id: string) => void }) {
  return (
    <div className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white dark:divide-white/10 dark:bg-neutral-800">
      {items.map((i) => (
        <button key={i.id} type="button" onClick={() => onPick(i.id)} className="flex w-full items-center gap-2 p-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/5">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-medium">{i.title}</div>
            <div className="truncate text-xs text-neutral-500">{i.sub}</div>
          </div>
          <SourceBadge source={i.source} />
        </button>
      ))}
    </div>
  );
}

function ChainEditor() {
  const apt = useStore((s) => s.project.apartment);
  const stretch = useStore((s) => s.stretch);
  const chains = dimensionChains(apt);
  const [edit, setEdit] = useState<{ axis: 'x' | 'y'; a: number; b: number } | null>(null);
  const [val, setVal] = useState(0);
  return (
    <div>
      <p className="mb-3 text-[13px] text-neutral-500">
        Maßketten des Grundrisses. Ändere einen Abschnitt, um den Grundriss an dieser Stelle zu strecken oder zu stauchen – Wände, Räume, Öffnungen, Einbauten und Möbel jenseits der Achse wandern mit. So bleiben die Maßketten mathematisch konsistent.
      </p>
      {chains.map((c) => {
        const sum = c.segments.reduce((a, s) => a + (s.b - s.a), 0);
        return (
          <Section key={c.id ?? c.axis + c.pos} title={`${c.axis === 'x' ? 'Waagrecht' : 'Senkrecht'} · ${apt.dimensionLines?.find((x) => x.id === c.id)?.note ?? ''}`} right={<span className="text-xs tabular-nums text-neutral-500">Summe {round(sum, 1).toLocaleString('de-DE')} cm</span>}>
            <div className="flex flex-wrap gap-1.5">
              {c.segments.map((s) => (
                <button
                  key={`${s.a}`}
                  type="button"
                  onClick={() => {
                    setEdit({ axis: c.axis, a: s.a, b: s.b });
                    setVal(round(s.b - s.a, 2));
                  }}
                  className="rounded-xl bg-black/[0.05] px-3 py-2 text-left tabular-nums hover:bg-black/[0.08] dark:bg-white/10"
                >
                  <div className="text-[15px] font-semibold">{round(s.b - s.a, 1).toLocaleString('de-DE')}</div>
                  <div className="text-[11px] text-neutral-500">
                    {round(s.a, 1)} → {round(s.b, 1)}
                  </div>
                </button>
              ))}
            </div>
          </Section>
        );
      })}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title="Achsmaß ändern">
        {edit && (
          <div>
            <p className="mb-3 text-sm text-neutral-500">
              Abschnitt {round(edit.a, 1)} → {round(edit.b, 1)} cm ({edit.axis === 'x' ? 'waagrecht' : 'senkrecht'}). Alles ab {round(edit.b, 1)} cm wird verschoben (entspricht genau einer Wanddicke: die Wand wird dicker/dünner).
            </p>
            <NumberField label="Neues Achsmaß" value={val} onChange={setVal} min={1} />
            <div className="mt-4 flex gap-2">
              <Button
                variant="primary"
                onClick={() => {
                  const delta = val - (edit.b - edit.a);
                  if (Math.abs(delta) > 0.001) stretch(edit.axis, edit.a, edit.b, delta);
                  setEdit(null);
                }}
              >
                Übernehmen
              </Button>
              <Button variant="ghost" onClick={() => setEdit(null)}>
                Abbrechen
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------------------ Eigene Möbel
const SYMBOL_CHOICES: { value: SymbolKind; label: string }[] = [
  { value: 'box', label: 'Quader' },
  { value: 'sofa', label: 'Sofa' },
  { value: 'cornerSofa', label: 'Ecksofa' },
  { value: 'armchair', label: 'Sessel' },
  { value: 'bed', label: 'Bett' },
  { value: 'wardrobe', label: 'Schrank' },
  { value: 'dresser', label: 'Kommode' },
  { value: 'shelf', label: 'Regal' },
  { value: 'desk', label: 'Tisch' },
  { value: 'diningTable', label: 'Esstisch' },
  { value: 'roundTable', label: 'Rund' },
  { value: 'lowboard', label: 'Lowboard' },
  { value: 'chair', label: 'Stuhl' },
  { value: 'rug', label: 'Teppich' },
  { value: 'plant', label: 'Pflanze' },
  { value: 'catTree', label: 'Kratzbaum' },
];

export function CustomFurnitureDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useTheme();
  const [e, setE] = useState<CatalogEntry>(() => blank());
  const [heightKnown, setHeightKnown] = useState(true);
  const addCustom = useStore((s) => s.addCustomEntry);
  const addItem = useStore((s) => s.addItem);
  function blank(): CatalogEntry {
    return { id: uid('c'), name: 'Mein Sofa', category: 'Sofas', symbol: 'sofa', width: 228, depth: 98, height: 84, color: '#7d8a99', material: 'Stoff', custom: true, heightMeasured: true };
  }
  const set = (p: Partial<CatalogEntry>) => setE({ ...e, ...p });
  return (
    <Dialog open={open} onClose={onClose} title="Eigenes Möbel anlegen">
      <div className="mb-3 flex justify-center rounded-2xl bg-black/[0.04] p-3 dark:bg-white/[0.06]">
        <SymbolThumb symbol={e.symbol} width={e.width} depth={e.depth} color={e.color} dark={theme.dark} size={120} params={e.symbol === 'bed' ? { mattressWidth: e.width - 10, mattressLength: e.depth - 10 } : e.symbol === 'cornerSofa' ? { chaise: 'right', seatDepth: 95 } : undefined} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <TextField label="Name (z. B. Produktname)" value={e.name} onChange={(v) => set({ name: v })} />
        </div>
        <NumberField label="Breite" value={e.width} onChange={(v) => set({ width: v })} min={1} />
        <NumberField label="Tiefe / Länge" value={e.depth} onChange={(v) => set({ depth: v })} min={1} />
        <NumberField label="Höhe" value={e.height} onChange={(v) => set({ height: v })} min={0} />
        <NumberField label="Preis" unit="€" value={e.price} onChange={(v) => set({ price: v })} min={0} />
        <TextField label="Material" value={e.material} onChange={(v) => set({ material: v })} />
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-neutral-500">Farbe</span>
          <input type="color" className="h-11 w-full rounded-xl bg-transparent" value={e.color} onChange={(ev) => set({ color: ev.target.value })} />
        </label>
      </div>
      <div className="mt-3">
        <Toggle label="Höhe ist ein echtes Produktmaß" hint="Sonst wird die Dachschrägen-Prüfung als unsicher markiert" checked={heightKnown} onChange={setHeightKnown} />
      </div>
      <div className="mt-2">
        <span className="mb-1 block text-xs font-medium text-neutral-500">Symbol</span>
        <div className="grid grid-cols-4 gap-1.5">
          {SYMBOL_CHOICES.map((s) => (
            <button key={s.value} type="button" onClick={() => set({ symbol: s.value })} className={cx('h-10 rounded-xl text-[13px] font-medium', e.symbol === s.value ? 'bg-accent text-white dark:bg-accent-dark dark:text-black' : 'bg-black/[0.05] dark:bg-white/10')}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3">
        <span className="mb-1 block text-xs font-medium text-neutral-500">Kategorie</span>
        <select className="h-11 w-full rounded-xl bg-black/[0.05] px-3 text-[16px] dark:bg-white/10" value={e.category} onChange={(ev) => set({ category: ev.target.value })}>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="mt-4 flex gap-2">
        <Button
          variant="primary"
          onClick={() => {
            const entry: CatalogEntry = {
              ...e,
              heightMeasured: heightKnown,
              ...(e.symbol === 'bed' ? { params: { mattressWidth: Math.max(50, e.width - 10), mattressLength: Math.max(100, e.depth - 10), headboard: 5 } } : {}),
              ...(e.symbol === 'cornerSofa' ? { params: { chaise: 'right', seatDepth: Math.min(95, e.depth) } } : {}),
            };
            addCustom(entry);
            addItem(entry);
            useStore.getState().setSheet('props');
            setE(blank());
            onClose();
          }}
        >
          Speichern & platzieren
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Abbrechen
        </Button>
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------------ Hilfe
export function HelpPanel() {
  const notes = useStore((s) => s.project.apartment.notes);
  return (
    <div className="space-y-4 text-[14px] leading-relaxed">
      <Section title="Bedienung iPhone">
        <ul className="list-disc space-y-1 pl-5">
          <li>Ein Finger auf freier Fläche: Grundriss verschieben. Zwei Finger: zoomen.</li>
          <li>Möbel antippen = auswählen. Ausgewähltes Möbel mit einem Finger ziehen = verschieben.</li>
          <li>Möbel lange drücken = anheben und verschieben. Beim Ziehen erscheint unten ein 🗑️ Papierkorb – hineinziehen löscht das Möbel (↶ macht es rückgängig).</li>
          <li>Bibliothek: Möbel gedrückt halten und auf den Grundriss ziehen = genau dort platzieren. Antippen = an freier Stelle einfügen.</li>
          <li>Runder Griff über dem Möbel = frei drehen (rastet bei 5° und 45° ein). Blaue Quadrate = Breite/Tiefe ziehen.</li>
          <li>Ein zweiter Finger während des Verschiebens bricht die Bewegung ab und zoomt stattdessen.</li>
        </ul>
      </Section>
      <Section title="Bedienung Mac">
        <ul className="list-disc space-y-1 pl-5">
          <li>Ziehen mit der Maus verschiebt Möbel, leere Fläche verschiebt die Ansicht. Trackpad: zwei Finger verschieben, Pinch zoomt.</li>
          <li>⌘Z / ⇧⌘Z rückgängig/wiederholen · ⌫ löschen · ⌘D duplizieren · R dreht 90°, ⇧R 15° · Pfeiltasten 1 cm (⇧ 10 cm) · M Messen · F Einpassen.</li>
          <li>⌥ beim Ziehen: ohne Einrasten. ⇧ beim Drehen: 1°-Schritte.</li>
        </ul>
      </Section>
      <Section title="Farben im Grundriss">
        <ul className="list-disc space-y-1 pl-5">
          <li>Rote Umrandung: Fehler (Überschneidung, Wand, Tür, Schräge zu niedrig, außerhalb).</li>
          <li>Orange gestrichelt: Warnung (Fenster verdeckt, Laufweg &lt; Mindestbreite, unsichere Höhe).</li>
          <li>Schraffur: Deckenhöhe unter 1,50 m; gestrichelte Linien: 1,50 / 1,80 / 2,00 m.</li>
          <li>„WF“ = Wohnfläche nach Wohnflächenverordnung (anteilig unter Schrägen).</li>
        </ul>
      </Section>
      <Section title="Annahmen zur Geometrie">
        <ul className="list-disc space-y-1 pl-5">
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
          <li>Details: docs/ANNAHMEN.md im Projekt.</li>
        </ul>
      </Section>
    </div>
  );
}
