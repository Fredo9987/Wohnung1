import { describe, expect, it } from 'vitest';
import { sunPosition, sunTimes, sunnyOpenings, sunDirection } from '../src/view3d/sun';
import { defaultApartment } from '../src/model/factory';

const apt = defaultApartment();

describe('Sonnenstand Stuttgart', () => {
  it('Mittag am 21. Juni: Sonne im Süden, ca. 64–65° hoch', () => {
    const p = sunPosition(new Date(Date.UTC(2027, 5, 21, 11, 24)));
    expect(p.azimuth).toBeGreaterThan(170);
    expect(p.azimuth).toBeLessThan(190);
    expect(p.altitude).toBeGreaterThan(63);
    expect(p.altitude).toBeLessThan(66);
  });
  it('Mittag am 21. Dezember: ca. 18° hoch', () => {
    const p = sunPosition(new Date(Date.UTC(2027, 11, 21, 11, 24)));
    expect(p.altitude).toBeGreaterThan(16.5);
    expect(p.altitude).toBeLessThan(19.5);
  });
  it('Sonnenauf-/-untergang im Juni plausibel (≈ 5:20 / 21:30 MESZ)', () => {
    const t = sunTimes(new Date(2027, 5, 21));
    expect(t.rise).toBeTruthy();
    expect(t.set).toBeTruthy();
    const dayLen = (t.set!.getTime() - t.rise!.getTime()) / 3600000;
    expect(dayLen).toBeGreaterThan(15.8);
    expect(dayLen).toBeLessThan(16.4);
  });
  it('Nordpfeil 160°: Sonne aus Süden kommt im Plan von oben (Balkonseite)', () => {
    const d = sunDirection(180, 30, apt.northDeg!);
    expect(d.z).toBeLessThan(-0.8); // Richtung Plan-oben = −z
  });
  it('Mittags scheint die Sonne durch die Balkontür, abends durchs Westfenster', () => {
    const noon = sunnyOpenings(apt, 180, 40).map((s) => s.opening + ' ' + s.room);
    expect(noon).toContain('Balkontür Wohnzimmer');
    const evening = sunnyOpenings(apt, 270, 15).map((s) => s.room);
    expect(evening).toContain('Wohnzimmer');
    expect(sunnyOpenings(apt, 180, -5)).toEqual([]);
  });
});

describe('Deutsche Zeit', () => {
  it('21. Juni 14:00 Uhr (MESZ) = 12:00 UTC', async () => {
    const { fromBerlin, berlinParts } = await import('../src/view3d/sun');
    const d = fromBerlin(2027, 5, 21, 14, 0);
    expect(d.toISOString()).toBe('2027-06-21T12:00:00.000Z');
    expect(berlinParts(d)).toEqual({ y: 2027, m: 5, d: 21, h: 14, mi: 0 });
    expect(fromBerlin(2027, 11, 21, 14, 0).toISOString()).toBe('2027-12-21T13:00:00.000Z');
  });
  it('Sonnenaufgang 21. Juni gegen 5:20 Uhr deutscher Zeit', async () => {
    const { fromBerlin, sunTimes, berlinParts } = await import('../src/view3d/sun');
    const t = sunTimes(fromBerlin(2027, 5, 21, 12, 0));
    const p = berlinParts(t.rise!);
    expect(p.h * 60 + p.mi).toBeGreaterThan(5 * 60 + 5);
    expect(p.h * 60 + p.mi).toBeLessThan(5 * 60 + 35);
  });
});
