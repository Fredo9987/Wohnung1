import { describe, expect, it } from 'vitest';
import { presetLayouts } from '../src/data/variants';
import { defaultApartment } from '../src/model/factory';
import { validate } from '../src/checks/validate';
import { footprintPoints } from '../src/checks/footprint';

describe('Einrichtungsvarianten', () => {
  const apt = defaultApartment();
  const layouts = presetLayouts();
  it('enthält sechs Varianten', () => expect(layouts).toHaveLength(6));
  for (const l of layouts) {
    it(`${l.name}: keine Fehler und keine Warnungen mit realen Möbelmaßen`, () => {
      const r = validate(apt, l.items, { minWalkway: 60, standingHeight: 200 });
      const bad = r.issues.filter((i) => i.severity !== 'info').map((i) => i.message);
      expect(bad).toEqual([]);
    });
    it(`${l.name}: Sofa (bzw. beim Heimkino der Fernseher) nutzt die Dachschräge`, () => {
      const r = validate(apt, l.items, { minWalkway: 60, standingHeight: 200 });
      // Heimkino: dort nutzt der Fernseher die Schräge, das Sofa steht gegenüber
      const sofa = l.items.find((i) => (l.id === 'preset-kino' ? i.symbol === 'tv' : i.symbol === 'sofa' || i.symbol === 'cornerSofa') && r.roomOf.get(i.id) === 'wohnen');
      expect(sofa).toBeTruthy();
      const minX = Math.min(...footprintPoints(sofa!).map((p) => p.x));
      expect(minX).toBeLessThan(210 + 59); // reicht in den Schrägenbereich (Kniestock x = 210, Ausdehnung 59 cm)
    });
    it(`${l.name}: alle Objekte haben 3D-Daten`, () => {
      for (const it of l.items) {
        for (const k of ['x', 'y', 'z', 'width', 'depth', 'height', 'rotation'] as const) expect(Number.isFinite(it[k])).toBe(true);
        expect(it.color).toBeTruthy();
        expect(typeof it.material).toBe('string');
      }
    });
  }
  it('Büro: zwei Arbeitsplätze + Gästesofa (Variante 1), Musik-Equipment (Variante 3)', () => {
    const roomItems = (id: string) => {
      const l = layouts.find((x) => x.id === id)!;
      const r = validate(apt, l.items, { minWalkway: 60, standingHeight: 200 });
      return l.items.filter((i) => r.roomOf.get(i.id) === 'buero');
    };
    const modern = roomItems('preset-modern');
    expect(modern.filter((i) => i.symbol === 'desk').length).toBe(2);
    expect(modern.some((i) => i.catalogId === 'sofa-bed')).toBe(true);
    const studio = roomItems('preset-studio');
    expect(studio.some((i) => i.category === 'Musikstudio')).toBe(true);
  });

  it('kein Möbel steht vor dem Heizkörper', () => {
    for (const l of layouts) {
      const r = validate(apt, l.items, { minWalkway: 60, standingHeight: 200 });
      expect(r.issues.filter((i) => i.kind === 'radiator')).toEqual([]);
    }
  });
});
