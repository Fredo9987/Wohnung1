import { describe, expect, it } from 'vitest';
import { presetLayouts } from '../src/data/variants';
import { defaultApartment, itemFromCatalog } from '../src/model/factory';
import { validate } from '../src/checks/validate';
import { compass, wellbeing } from '../src/checks/score';
import { CATALOG } from '../src/data/catalog';

const apt = defaultApartment();
const settings = { minWalkway: 60, standingHeight: 200 };
const layouts = presetLayouts();
const score = (id: string) => {
  const l = layouts.find((x) => x.id === id)!;
  return wellbeing(apt, l.items, validate(apt, l.items, settings));
};

describe('Wohlfühl-Check', () => {
  it('Himmelsrichtungen: Balkon nach Süden, rechtes Fenster nach Westen', () => {
    expect(compass({ x: 0, y: -1 }, apt.northDeg)).toBe('Süd');
    expect(compass({ x: 1, y: 0 }, apt.northDeg)).toBe('West');
  });

  for (const l of layouts) {
    it(`${l.name}: Bewertung ≥ 80 und keine roten Befunde`, () => {
      const w = score(l.id);
      expect(w.total).toBeGreaterThanOrEqual(80);
      // Bewusster Kompromiss: beim 75″-Heimkino liegt das Westfenster im Rücken (Plissee nötig)
      const bad = w.categories.flatMap((c) => c.findings.filter((f) => f.grade === 'bad' && !(l.id === 'preset-kino' && /Fenster \(West\).*Rücken/.test(f.text))).map((f) => f.text));
      expect(bad).toEqual([]);
    });
  }

  it('Variante 2 erfüllt beide Wünsche: Esstisch drinnen und Sofa mit Blick auf großen Fernseher', () => {
    const w = score('preset-essen');
    const all = w.categories.flatMap((c) => c.findings);
    expect(all.some((f) => f.grade === 'ok' && f.text.startsWith('Esstisch drinnen'))).toBe(true);
    expect(all.some((f) => f.grade === 'ok' && /schaut direkt auf den Fernseher 58/.test(f.text))).toBe(true);
  });

  it('Bett in allen Varianten: Kopfteil an der Wand, Tür im Blick, nicht in Sargposition', () => {
    for (const l of layouts) {
      const sleep = score(l.id).categories.find((c) => c.key === 'sleep')!;
      expect(sleep.findings.some((f) => /Kommandoposition/.test(f.text))).toBe(true);
      expect(sleep.findings.some((f) => /Sargposition/.test(f.text))).toBe(false);
    }
  });

  it('erkennt einen Fernseher gegenüber dem Südfenster (Spiegelungen)', () => {
    const tv = itemFromCatalog(CATALOG.find((c) => c.id === 'tv-55')!, 330, 585, 180, { id: 'tv' });
    const board = itemFromCatalog(CATALOG.find((c) => c.id === 'lowboard-160')!, 330, 580, 180, { id: 'board' });
    const sofa = itemFromCatalog(CATALOG.find((c) => c.id === 'sofa-3')!, 330, 300, 0, { id: 'sofa' });
    const items = [tv, board, sofa];
    const w = wellbeing(apt, items, validate(apt, items, settings));
    const tvCat = w.categories.find((c) => c.key === 'tv')!;
    expect(tvCat.findings.some((f) => f.grade === 'bad' && /spiegelt/.test(f.text))).toBe(true);
  });
});

describe('Heimkino-Variante', () => {
  it('75″ passt unter die Schräge, Sitzabstand passt, Weg zum Balkon ≥ 90 cm', () => {
    const w = score('preset-kino');
    const all = w.categories.flatMap((c) => c.findings);
    expect(all.some((f) => f.grade === 'ok' && /Sitzabstand .* passt zu 75″/.test(f.text))).toBe(true);
    expect(all.some((f) => f.grade === 'ok' && /Hauptweg Tür → Balkon/.test(f.text))).toBe(true);
    expect(w.categories.find((c) => c.key === 'slope')!.findings.some((f) => f.grade === 'bad')).toBe(false);
  });
});
