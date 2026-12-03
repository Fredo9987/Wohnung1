import { describe, expect, it } from 'vitest';
import { findFreeSpot, fitsAt } from '../src/editor/placement';
import { defaultApartment } from '../src/model/factory';
import { presetLayouts } from '../src/data/variants';
import { CATALOG } from '../src/data/catalog';
import { validate } from '../src/checks/validate';
import { itemFromCatalog } from '../src/model/factory';

const apt = defaultApartment();
const e = (id: string) => CATALOG.find((c) => c.id === id)!;

describe('Einfügen an freier Stelle', () => {
  it('findet in einer vollen Variante einen freien Platz ohne Kollision', () => {
    const items = presetLayouts()[0].items;
    const entry = e('dresser-80');
    const p = findFreeSpot(apt, items, entry, { x: 380, y: 430 })!;
    expect(p).toBeTruthy();
    const it = itemFromCatalog(entry, p.x, p.y, 0, { id: 'neu' });
    const r = validate(apt, [...items, it], { minWalkway: 60, standingHeight: 200 });
    const errs = (r.byItem.get('neu') ?? []).filter((i) => i.severity === 'error');
    expect(errs).toEqual([]);
  });
  it('hohe Möbel landen nicht unter der Schräge', () => {
    expect(fitsAt(apt, [], e('wardrobe-100'), { x: 245, y: 420 })).toBe(false); // Schräge Wohnzimmer
    expect(fitsAt(apt, [], e('wardrobe-100'), { x: 400, y: 420 })).toBe(true);
  });
});
