import { describe, expect, it } from 'vitest';
import { validate } from '../src/checks/validate';
import { defaultApartment, itemFromCatalog } from '../src/model/factory';
import { CATALOG } from '../src/data/catalog';
import type { FurnitureItem } from '../src/model/types';

// Koordinaten (cm) der echten Wohnung: Wohnzimmer innen x 210–580, y 224–600, Schräge an x = 210.
const apt = defaultApartment();
const settings = { minWalkway: 60, standingHeight: 200 };
const cat = (id: string) => CATALOG.find((c) => c.id === id)!;
const item = (id: string, x: number, y: number, rot = 0, ov: Partial<FurnitureItem> = {}) => itemFromCatalog(cat(id), x, y, rot, { id: `${id}-${x}-${y}`, ...ov });
const kinds = (items: FurnitureItem[], id?: string) => validate(apt, items, settings).issues.filter((i) => !id || i.itemId === id).map((i) => `${i.severity}:${i.kind}`);

describe('Kollisionsprüfung', () => {
  it('freistehendes Möbel in der Raummitte ist fehlerfrei', () => {
    const t = item('bistro-70', 400, 420);
    expect(kinds([t]).filter((k) => k.startsWith('error'))).toEqual([]);
  });

  it('erkennt Überschneidung zweier Möbel (auch gedreht)', () => {
    const a = item('dresser-120', 400, 400, 30);
    const b = item('dresser-120', 430, 420, -40);
    expect(kinds([a, b], a.id)).toContain('error:overlap');
  });

  it('erlaubt Stühle unter dem Tisch und Fernseher auf dem Lowboard', () => {
    const t = item('bistro-70', 400, 400);
    const c = item('chair', 400, 360);
    const lb = item('lowboard-120', 272, 243);
    const tv = item('tv-48', 272, 240);
    expect(kinds([t, c, lb, tv])).not.toContain('error:overlap');
  });

  it('erkennt Kollision mit einer Wand', () => {
    const w = item('nightstand', 590, 560, 90); // auf der Außenwand x 580–604 (unterhalb des Fensters)
    expect(kinds([w], w.id)).toContain('error:wall');
  });

  it('erkennt Möbel außerhalb der Wohnung', () => {
    const w = item('dresser-80', 100, 400);
    expect(kinds([w], w.id)).toContain('error:outside');
  });

  it('erkennt Möbel im Treppenhaus', () => {
    const w = item('dresser-80', 650, 700);
    expect(kinds([w], w.id)).toContain('error:stairwell');
  });

  it('erkennt blockierte Türen (Schwenkbereich Wohnzimmertür)', () => {
    const p = item('armchair', 490, 560);
    expect(kinds([p], p.id)).toContain('error:door');
  });

  it('erkennt blockierte Balkontür', () => {
    const p = item('dresser-80', 470, 250);
    expect(kinds([p], p.id)).toContain('error:balconyDoor');
  });

  it('erkennt verdeckte Fenster nur bei Möbeln über der Brüstung', () => {
    const low = item('lowboard-120', 560, 420, 90);
    const high = item('wardrobe-100', 551, 420, 90);
    expect(kinds([low], low.id)).not.toContain('warning:window');
    expect(kinds([high], high.id)).toContain('warning:window');
  });

  it('bodentiefe Festverglasung neben der Balkontür gilt als verdeckt', () => {
    const lb = item('lowboard-120', 383, 245);
    expect(kinds([lb], lb.id)).toContain('warning:window');
  });

  it('meldet hohe Möbel unter der Dachschräge – auch gedreht', () => {
    const w = item('wardrobe-100', 240, 420, 90); // 200 cm hoch direkt an der Kniestockwand (1,48 m)
    const slope = validate(apt, [w], settings).byItem.get(w.id)!.find((i) => i.kind === 'slope')!;
    expect(slope.severity).toBe('error');
    expect(slope.message).toMatch(/zu hoch für die Dachschräge/);
    const rotated = item('wardrobe-100', 270, 420, 60);
    expect(kinds([rotated], rotated.id)).toContain('error:slope');
  });

  it('Kniestock 0,50 m im Schlafzimmer: Kommode 90 cm zu hoch, 40 cm passt', () => {
    const high = item('dresser-80', 160, 1300, 270);
    const low = item('dresser-80', 160, 1300, 270, { height: 40, id: 'low' });
    expect(kinds([high], high.id)).toContain('error:slope');
    expect(kinds([low], 'low')).not.toContain('error:slope');
  });

  it('flaches Möbel unter der Schräge ist ok, aber Unsicherheit wird gemeldet', () => {
    const s = item('sofa-3-low', 257.5, 400, 270);
    const ks = kinds([s], s.id);
    expect(ks).not.toContain('error:slope');
    expect(ks.some((k) => k.endsWith('slopeUncertain'))).toBe(true);
  });

  it('unbekannte Höhe wird nie als gesichert behandelt', () => {
    const s = item('sofa-3-low', 257.5, 400, 270, { heightSource: 'unknown' });
    expect(kinds([s], s.id)).toContain('warning:slopeUncertain');
  });

  it('meldet zu enge Laufwege zwischen zwei Möbeln', () => {
    const a = item('dresser-80', 400, 330);
    const b = item('dresser-80', 400, 330 + 40 + 40); // 40 cm Spalt
    expect(kinds([a, b], a.id)).toContain('warning:walkway');
  });

  it('meldet, wenn eine Tür nicht mehr erreichbar ist', () => {
    // Flur quer zustellen (x 384–561) zwischen Wohnungstür und Wohnzimmertür
    const block = item('wardrobe-150', 472.5, 720, 0, { width: 177 });
    const res = validate(apt, [block], settings);
    expect(res.issues.some((i) => i.itemId === 'global' && i.kind === 'walkway')).toBe(true);
  });
});

describe('Bewegungsflächen (DIN 18011 sinngemäß)', () => {
  it('warnt, wenn vor einem Kleiderschrank weniger als 70 cm frei sind', () => {
    // Schrank an der Gaubenwand im Schlafzimmer, Kommode 50 cm davor
    const w = item('wardrobe-100', 150, 1024, 0);
    const d = item('dresser-80', 150, 1053 + 50 + 20, 0, { id: 'kommode' });
    const msgs = validate(apt, [w, d], settings).byItem.get(w.id) ?? [];
    expect(msgs.some((i) => i.kind === 'clearance' && i.severity === 'warning')).toBe(true);
  });

  it('Stühle vor dem Schreibtisch zählen nicht als Hindernis', () => {
    const desk = item('desk-140', 695, 1075, 90);
    const chair = item('office-chair', 625, 1075, 90);
    const msgs = validate(apt, [desk, chair], settings).byItem.get(desk.id) ?? [];
    expect(msgs.some((i) => i.kind === 'clearance' && i.severity === 'warning')).toBe(false);
  });

  it('Bett braucht mindestens eine gut zugängliche Längsseite', () => {
    const bed = item('bed-160-slim', 293, 1213, 90);
    const block = item('dresser-120', 293, 1131 - 22.5 - 10, 0, { id: 'b1', width: 200 });
    const block2 = item('dresser-120', 293, 1295 + 22.5 + 10, 0, { id: 'b2', width: 200 });
    const msgs = validate(apt, [bed, block, block2], settings).byItem.get(bed.id) ?? [];
    expect(msgs.some((i) => i.kind === 'clearance')).toBe(true);
  });
});

describe('Heizkörper', () => {
  it('warnt, wenn ein Möbel den Heizkörper zustellt', () => {
    const t = item('bistro-70', 525, 420);
    expect(kinds([t], t.id)).toContain('warning:radiator');
  });
});

describe('Heizkörper laut Bewohner (2,00 × 0,35 × 0,65)', () => {
  it('ein Tisch vor dem Fenster kollidiert mit dem Heizkörper', () => {
    const t = item('bistro-70', 545, 420);
    expect(kinds([t], t.id)).toContain('error:overlap');
  });
  it('auch knapp davor (Abstand < 15 cm) gibt es eine Warnung', () => {
    const t = item('bistro-70', 545 - 35 - 5, 420);
    expect(kinds([t], t.id)).toContain('warning:radiator');
  });
});
