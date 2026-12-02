import { describe, expect, it } from 'vitest';
import { presetLayouts } from '../src/data/variants';
import { defaultApartment } from '../src/model/factory';
import { validate } from '../src/checks/validate';
import { footprintPoints } from '../src/checks/footprint';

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
      const r = validate(apt, l.items, { minWalkway: 60, standingHeight: 200 });
      const sofa = l.items.find((i) => (i.symbol === 'sofa' || i.symbol === 'cornerSofa') && r.roomOf.get(i.id) === 'wohnen');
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
  it('Arbeitszimmer enthält Schreibtisch und Musik; Variante 1 zusätzlich ein Gästesofa', () => {
    for (const id of ['preset-modern', 'preset-studio']) {
      const l = layouts.find((x) => x.id === id)!;
      const r = validate(apt, l.items, { minWalkway: 60, standingHeight: 200 });
      const inOffice = l.items.filter((i) => r.roomOf.get(i.id) === 'buero');
      expect(inOffice.some((i) => i.symbol === 'desk' || i.symbol === 'studioDesk')).toBe(true);
      expect(inOffice.some((i) => i.category === 'Musikstudio')).toBe(true);
    }
    const modern = layouts.find((x) => x.id === 'preset-modern')!;
    expect(modern.items.some((i) => i.catalogId === 'sofa-bed')).toBe(true);
  });
});
