import { parseProject } from '../model/factory';
import type { Project } from '../model/types';
import { exportSvg, svgToPng } from '../render/exportSvg';
import { activeItems, useStore } from '../store/useStore';
import { stageRefGlobal } from '../editor/PlanCanvas';

export function safeName(s: string) {
  const map: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };
  return (
    s
      .replace(/[äöüÄÖÜß]/g, (c) => map[c])
      .replace(/[^A-Za-z0-9\-_ ]+/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'wohnung'
  );
}

/** Datei speichern: auf dem iPhone über das Teilen-Menü (wenn verfügbar), sonst als Download. */
export async function saveFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  const isTouch = matchMedia('(pointer: coarse)').matches;
  if (isTouch && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function currentTitle() {
  const s = useStore.getState();
  const l = s.activeLayout();
  return `${s.project.apartment.name} – ${l.name}`;
}

export async function exportSvgFile() {
  const s = useStore.getState();
  const { svg } = exportSvg(s.project.apartment, activeItems(s), currentTitle());
  await saveFile(new Blob([svg], { type: 'image/svg+xml' }), `${safeName(currentTitle())}.svg`);
}

export async function exportPngFile() {
  const s = useStore.getState();
  const { svg, width, height } = exportSvg(s.project.apartment, activeItems(s), currentTitle());
  let blob: Blob;
  try {
    blob = await svgToPng(svg, width, height, 2.5);
  } catch {
    // Fallback: Bildschirminhalt der Zeichenfläche
    const url = stageRefGlobal.current?.toDataURL({ pixelRatio: 2 });
    if (!url) throw new Error('PNG-Export nicht möglich');
    blob = await (await fetch(url)).blob();
  }
  await saveFile(blob, `${safeName(currentTitle())}.png`);
}

export async function exportProjectJson() {
  const p = useStore.getState().project;
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
  await saveFile(blob, `wohnplaner-projekt-${new Date().toISOString().slice(0, 10)}.json`);
}

export async function exportApartmentJson() {
  const p = useStore.getState().project;
  const blob = new Blob([JSON.stringify(p.apartment, null, 2)], { type: 'application/json' });
  await saveFile(blob, 'apartment.json');
}

export function importProjectFile(file: File): Promise<Project> {
  return file.text().then((t) => {
    let data: unknown;
    try {
      data = JSON.parse(t);
    } catch {
      throw new Error('Die Datei ist kein gültiges JSON.');
    }
    // Reine Wohnungsgeometrie (apartment.json) ebenfalls akzeptieren
    const d = data as { schema?: string };
    if (d?.schema === 'wohnplaner.apartment') {
      const cur = useStore.getState().project;
      return parseProject({ ...cur, apartment: data });
    }
    return parseProject(data);
  });
}

export function itemsToCsv(): string {
  const s = useStore.getState();
  const rooms = new Map(s.project.apartment.rooms.map((r) => [r.id, r.name]));
  const rows = [['Name', 'Kategorie', 'Raum', 'Breite (cm)', 'Tiefe (cm)', 'Höhe (cm)', 'Höhe gesichert', 'Drehung (°)', 'Farbe', 'Material', 'Preis (€)']];
  for (const it of activeItems(s))
    rows.push([it.name, it.category, rooms.get(it.roomId ?? '') ?? '', String(it.width), String(it.depth), String(it.height), it.heightSource === 'measured' ? 'ja' : 'nein', String(it.rotation), it.color, it.material, it.price != null ? String(it.price).replace('.', ',') : '']);
  return rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\n');
}
