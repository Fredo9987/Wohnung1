import { describe, expect, it } from 'vitest';
import { presetLayouts } from '../src/data/variants';
import { defaultApartment } from '../src/model/factory';
import { validate } from '../src/checks/validate';

describe('Einrichtungsvarianten', () => {
  const apt = defaultApartment();
  const layouts = presetLayouts();
  it('enthält vier Varianten', () => expect(layouts).toHaveLength(4));
  for (const l of layouts) {
    it(`${l.name}: keine Fehler und keine Warnungen mit realen Möbelmaßen`, () => {
      const r = validate(apt, l.items, { minWalkway: 60, standingHeight: 200 });
      const bad = r.issues.filter((i) => i.severity !== 'info').map((i) => i.message);
      expect(bad).toEqual([]);
    });
    it(`${l.name}: Sofa im Wohnzimmer steht unter der Dachschräge`, () => {
      const sofa = l.items.find((i) => (i.symbol === 'sofa' || i.symbol === 'cornerSofa') && i.x < 200 && i.y > 0 && i.y < 608);
      expect(sofa).toBeTruthy();
      expect(sofa!.x - sofa!.depth / 2).toBeLessThan(165); // innerhalb der 1,50 m Schrägenausdehnung
    });
    it(`${l.name}: alle Objekte haben 3D-Daten`, () => {
      for (const it of l.items) {
        for (const k of ['x', 'y', 'z', 'width', 'depth', 'height', 'rotation'] as const) expect(Number.isFinite(it[k])).toBe(true);
        expect(it.color).toBeTruthy();
        expect(typeof it.material).toBe('string');
      }
    });
  }
  it('Arbeitszimmer der Studio-Variante enthält Schreibtisch, Musik und Gästesofa', () => {
    const studio = layouts.find((l) => l.id === 'preset-studio')!;
    const inOffice = studio.items.filter((i) => i.x > 825 && i.y > 605);
    expect(inOffice.some((i) => i.symbol === 'desk' || i.symbol === 'studioDesk')).toBe(true);
    expect(inOffice.some((i) => i.category === 'Musikstudio')).toBe(true);
    expect(inOffice.some((i) => i.catalogId === 'sofa-bed')).toBe(true);
  });
});
