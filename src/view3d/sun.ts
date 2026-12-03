import type { Apartment } from '../model/types';
import { mul, openingGeometry } from '../geometry/geom';

const RAD = Math.PI / 180;

/** Standort (Stadtteil-Mitte, für den Sonnenstand genau genug) und Nordrichtung im Plan. */
export const LOCATION = { lat: 48.712, lon: 9.104, label: 'Stuttgart-Rohr' };

/**
 * Sonnenstand (vereinfachte NOAA/Astronomical-Almanac-Formel, Genauigkeit ≈ 0,5°).
 * azimuth: Grad ab Nord im Uhrzeigersinn, altitude: Grad über dem Horizont.
 */
export function sunPosition(date: Date, lat = LOCATION.lat, lon = LOCATION.lon) {
  const d = date.getTime() / 86400000 - 10957.5; // Tage seit J2000.0
  const g = ((357.529 + 0.98560028 * d) % 360) * RAD;
  const q = (280.459 + 0.98564736 * d) % 360;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const ha = ((gmst * 15 + lon) * RAD - ra) % (2 * Math.PI);
  const phi = lat * RAD;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(ha));
  return { azimuth: ((az / RAD) + 360) % 360, altitude: alt / RAD };
}

// ---------------------------------------------------------------- Zeitzone Deutschland (unabhängig vom Gerät)
const TZ = 'Europe/Berlin';
const fmt = typeof Intl !== 'undefined' ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }) : null;

/** Wanduhr-Zeit in Deutschland für einen Zeitpunkt. */
export function berlinParts(d: Date) {
  if (!fmt) return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), h: d.getHours(), mi: d.getMinutes() };
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month - 1, d: +p.day, h: +p.hour % 24, mi: +p.minute };
}

/** Zeitpunkt aus deutscher Wanduhr-Zeit (berücksichtigt Sommer-/Winterzeit). */
export function fromBerlin(y: number, m: number, d: number, h: number, mi: number): Date {
  let t = Date.UTC(y, m, d, h, mi);
  for (let i = 0; i < 2; i++) {
    const p = berlinParts(new Date(t));
    const wall = Date.UTC(p.y, p.m, p.d, p.h, p.mi);
    t -= wall - Date.UTC(y, m, d, h, mi);
  }
  return new Date(t);
}

export const berlinTime = (d: Date | null) => (d ? d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '–');
export const berlinDate = (d: Date) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', timeZone: TZ });

/** Sonnenauf- und -untergang (deutsche Zeit) durch Abtasten in 2-Minuten-Schritten. */
export function sunTimes(day: Date) {
  let rise: Date | null = null;
  let set: Date | null = null;
  let prev = -90;
  const bp = berlinParts(day);
  for (let m = 0; m <= 24 * 60; m += 2) {
    const t = fromBerlin(bp.y, bp.m, bp.d, 0, m);
    const a = sunPosition(t).altitude;
    if (prev < -0.83 && a >= -0.83 && !rise) rise = t;
    if (prev >= -0.83 && a < -0.83) set = t;
    prev = a;
  }
  return { rise, set };
}

/** Richtung ZUR Sonne in Weltkoordinaten (x = Plan-x, y = oben, z = Plan-y). */
export function sunDirection(azimuth: number, altitude: number, northDeg: number) {
  const pa = (azimuth + northDeg) * RAD; // Winkel im Plan ab „oben“, Uhrzeigersinn
  const c = Math.cos(altitude * RAD);
  return { x: Math.sin(pa) * c, y: Math.sin(altitude * RAD), z: -Math.cos(pa) * c };
}

export function compassName(az: number) {
  return ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'][Math.round((((az % 360) + 360) % 360) / 45) % 8];
}

/** Durch welche Fenster/Türen scheint die Sonne gerade herein? */
export function sunnyOpenings(apt: Apartment, azimuth: number, altitude: number) {
  if (altitude <= 1) return [];
  const s = sunDirection(azimuth, altitude, apt.northDeg ?? 0);
  const out: { room: string; opening: string; strength: number }[] = [];
  for (const o of apt.openings) {
    if (!(o.kind === 'window' || o.kind === 'balconyDoor' || o.kind === 'roofWindow')) continue;
    const w = apt.walls.find((x) => x.id === o.wallId);
    if (!w) continue;
    const g = openingGeometry(o, w);
    const outN = mul(g.swingN, -1);
    let f = outN.x * s.x + outN.y * s.z;
    if (o.kind === 'roofWindow') f = 0.6 * f + 0.8 * s.y; // Dachfenster liegt geneigt in der Schräge
    if (f > 0.12) {
      const roomId = (o.rooms ?? []).find((r) => r !== 'balkon') ?? o.rooms?.[0];
      const room = apt.rooms.find((r) => r.id === roomId)?.name ?? '';
      out.push({ room, opening: o.kind === 'balconyDoor' ? 'Balkontür' : o.kind === 'roofWindow' ? 'Dachfenster' : 'Fenster', strength: f });
    }
  }
  return out;
}
