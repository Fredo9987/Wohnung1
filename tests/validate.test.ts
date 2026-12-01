import { describe, expect, it } from 'vitest';
import { validate } from '../src/checks/validate';
import { defaultApartment, itemFromCatalog } from '../src/model/factory';
import { CATALOG } from '../src/data/catalog';
import type { FurnitureItem } from '../src/model/types';

const apt = defaultApartment();
const settings = { minWalkway: 60, standingHeight: 200 };
const cat = (id: string) => CATALOG.find((c) => c.id === id)!;
const item = (id: string, x: number, y: number, rot = 0, ov: Partial<FurnitureItem> = {}) => itemFromCatalog(cat(id), x, y, rot, { id: `${id}-${x}-${y}`, ...ov });
const kinds = (items: FurnitureItem[], id?: string) => validate(apt, items, settings).issues.filter((i) => !id || i.itemId === id).map((i) => `${i.severity}:${i.kind}`);

describe('Kollisionsprüfung', () => {
  it('freistehendes Möbel in der Raummitte ist fehlerfrei', () => {
    const t = item('dining-120', 300, 300);
    expect(kinds([t]).filter((k) => k.startsWith('error'))).toEqual([]);
  });

  it('erkennt Überschneidung zweier Möbel (auch gedreht)', () => {
    const a = item('dresser-120', 300, 300, 30);
    const b = item('dresser-120', 330, 320, -40);
    expect(kinds([a, b], a.id)).toContain('error:overlap');
  });

  it('erlaubt Stühle unter dem Tisch und Fernseher auf dem Lowboard', () => {
    const t = item('dining-120', 300, 300);
    const c = item('chair', 300, 255);
    const lb = item('lowboard-160', 300, 450);
    const tv = item('tv-55', 300, 450);
    const ks = kinds([t, c, lb, tv]);
    expect(ks).not.toContain('error:overlap');
  });

  it('erkennt Kollision mit einer Wand', () => {
    const w = item('dresser-120', 470, 300, 90); // auf der tragenden Wand x=480
    expect(kinds([w], w.id)).toContain('error:wall');
  });

  it('erkennt Möbel außerhalb der Wohnung', () => {
    const w = item('dresser-120', -200, 300);
    expect(kinds([w], w.id)).toContain('error:outside');
  });

  it('erkennt Möbel im Treppenhaus', () => {
    const w = item('dresser-120', 350, 700);
    expect(kinds([w], w.id)).toContain('error:stairwell');
  });

  it('erkennt blockierte Türen', () => {
    // Schwenkbereich der Wohnzimmertür: x 379..468, y 496..584
    const p = item('armchair', 430, 540);
    expect(kinds([p], p.id)).toContain('error:door');
  });

  it('erkennt blockierte Balkontür', () => {
    const p = item('dresser-80', 310, 40);
    expect(kinds([p], p.id)).toContain('error:balconyDoor');
  });

  it('erkennt verdeckte Fenster nur bei Möbeln über der Brüstung', () => {
    const low = item('lowboard-120', 130, 15 + 19);
    const high = item('wardrobe-100', 130, 15 + 29);
    expect(kinds([low], low.id)).not.toContain('warning:window');
    expect(kinds([high], high.id)).toContain('warning:window');
  });

  it('meldet hohe Möbel unter der Dachschräge – auch gedreht', () => {
    const w = item('wardrobe-200', 60, 450, 90); // 220 cm hoch direkt am Kniestock
    const msgs = validate(apt, [w], settings).byItem.get(w.id)!;
    const slope = msgs.find((i) => i.kind === 'slope')!;
    expect(slope.severity).toBe('error');
    expect(slope.message).toMatch(/zu hoch für die Dachschräge/);
    const rotated = item('wardrobe-200', 140, 450, 60);
    expect(kinds([rotated], rotated.id)).toContain('error:slope');
  });

  it('flaches Möbel unter der Schräge ist ok, aber Unsicherheit wird gemeldet', () => {
    const s = item('sofa-3-low', 62.5, 360, 270);
    const ks = kinds([s], s.id);
    expect(ks).not.toContain('error:slope');
    expect(ks.some((k) => k.endsWith('slopeUncertain'))).toBe(true);
  });

  it('unbekannte Höhe wird nie als gesichert behandelt', () => {
    const s = item('sofa-3-low', 62.5, 360, 270, { heightSource: 'unknown' });
    expect(kinds([s], s.id)).toContain('warning:slopeUncertain');
  });

  it('meldet zu enge Laufwege zwischen zwei Möbeln', () => {
    const a = item('dresser-120', 250, 200);
    const b = item('dresser-120', 250, 200 + 45 + 40); // 40 cm Spalt
    expect(kinds([a, b], a.id)).toContain('warning:walkway');
  });

  it('meldet, wenn eine Tür nicht mehr erreichbar ist', () => {
    // Flur zustellen: Schrank quer über den Flur (x 492..634) unterhalb der Wohnzimmertür
    const block = item('wardrobe-150', 563, 650, 0, { width: 142 });
    const res = validate(apt, [block], settings);
    expect(res.issues.some((i) => i.itemId === 'global' && i.kind === 'walkway')).toBe(true);
  });
});
