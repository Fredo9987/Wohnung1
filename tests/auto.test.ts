import { describe, expect, it } from 'vitest';
import { presetLayouts } from '../src/data/variants';
import { defaultApartment } from '../src/model/factory';
import { arrange, movableInRoom } from '../src/auto/arrange';
import { footprintParts } from '../src/checks/footprint';
import { pointInPolygon } from '../src/geometry/geom';

describe('Automatisch einrichten', () => {
  const apt = defaultApartment();
  const settings = { minWalkway: 60, standingHeight: 200 };
  const l = presetLayouts()[0];
  const room = apt.rooms.find((r) => r.id === 'wohnen')!;
  const mv = movableInRoom(apt, l.items, 'wohnen');
  const res = arrange({
    apt,
    items: l.items,
    settings,
    roomId: 'wohnen',
    moveIds: mv.map((i) => i.id),
    budgetMs: 900,
    seed: 7,
  });

  it('liefert bis zu 3 Vorschläge ohne Fehler', () => {
    expect(res.length).toBeGreaterThan(0);
    expect(res.length).toBeLessThanOrEqual(3);
    expect(res[0].errors).toBe(0);
    expect(res[0].tried).toBeGreaterThan(50);
  });
  it('bewegte Möbel bleiben im Raum, andere bleiben unverändert', () => {
    const ids = new Set(mv.map((i) => i.id));
    for (const p of res) {
      for (const it of p.items) {
        const orig = l.items.find((x) => x.id === it.id)!;
        if (!ids.has(it.id)) expect({ x: it.x, y: it.y }).toEqual({ x: orig.x, y: orig.y });
        else for (const part of footprintParts(it)) for (const c of part) expect(pointInPolygon(c, room.polygon, 2)).toBe(true);
      }
      expect(p.items).toHaveLength(l.items.length);
    }
  });
  it('sortiert nach Fehlern und Punktzahl', () => {
    for (let i = 1; i < res.length; i++) expect(res[i - 1].errors * 1000 - res[i - 1].total).toBeLessThanOrEqual(res[i].errors * 1000 - res[i].total);
  });
});
