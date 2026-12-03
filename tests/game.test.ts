import { describe, expect, it } from 'vitest';
import { defaultApartment } from '../src/model/factory';
import { presetLayouts } from '../src/data/variants';
import { buildGrid, cellOf, flowField, randomCellIn, scaleApartment, scaleItems, nearestFree, cellCenter } from '../src/game/world';
import { labelPoint } from '../src/render/planData';
import { waveSpec } from '../src/game/rules';

describe('Zombie-Modus: Spielwelt', () => {
  const apt = scaleApartment(defaultApartment());
  for (const l of presetLayouts()) {
    it(`${l.name}: Balkon und Treppenhaus sind vom Flur aus erreichbar`, () => {
      const items = [...apt.fixtures, ...scaleItems(l.items)];
      const g = buildGrid(apt, items);
      const hall = apt.rooms.find((r) => r.type === 'hall')!;
      const c = labelPoint(hall.polygon);
      let i = cellOf(g, c.x, c.y);
      if (!g.free[i]) i = nearestFree(g, i);
      expect(i).toBeGreaterThanOrEqual(0);
      const dist = flowField(g, cellCenter(g, i));
      for (const type of ['balcony', 'stairwell', 'living']) {
        const r = apt.rooms.find((x) => x.type === type)!;
        expect(randomCellIn(g, r.polygon, dist), `${type} erreichbar`).not.toBeNull();
      }
    });
  }
  it('Grundriss doppelt so groß, Höhen gleich', () => {
    const a = defaultApartment();
    expect(apt.walls[0].a.x).toBe(a.walls[0].a.x * 2);
    expect(apt.rooms[0].ceilingHeight).toBe(a.rooms[0].ceilingHeight);
  });
  it('Wellen werden schwerer', () => {
    expect(waveSpec(5, false).total).toBeGreaterThan(waveSpec(1, false).total);
    expect(waveSpec(1, false).kind(0)).toBe('normal');
    expect(waveSpec(8, false).kind(0)).toBe('brute');
  });
});

describe('Zombie-Modus: Schaden pro Welle', () => {
  it('Pistole: Welle n braucht n Kopftreffer bzw. n+1 Körpertreffer', async () => {
    const { shotDamage, ZOMBIES } = await import('../src/game/rules');
    const hp = ZOMBIES.normal.hp;
    for (let n = 1; n <= 10; n++) {
      const head = shotDamage('pistole', n, true);
      const body = shotDamage('pistole', n, false);
      expect(Math.ceil(hp / head - 1e-9), `Welle ${n} Kopf`).toBe(n);
      expect(Math.ceil(hp / body - 1e-9), `Welle ${n} Körper`).toBe(n + 1);
      expect(head).toBeGreaterThan(body);
    }
  });
  it('Waffen werden pro Welle schneller, aber gedeckelt', async () => {
    const { weaponStats } = await import('../src/game/rules');
    expect(weaponStats('pistole', 5).rate).toBeGreaterThan(weaponStats('pistole', 1).rate);
    expect(weaponStats('gewehr', 50).reload).toBeGreaterThan(0.5);
  });
});
