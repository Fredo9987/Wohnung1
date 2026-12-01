export interface PlanTheme {
  dark: boolean;
  bg: string;
  grid: string;
  gridMajor: string;
  roomFill: Record<string, string>;
  roomStroke: string;
  wall: string;
  wallInterior: string;
  railing: string;
  window: string;
  windowLine: string;
  door: string;
  doorArc: string;
  text: string;
  textMuted: string;
  dim: string;
  slopeA: string;
  slopeB: string;
  slopeC: string;
  slopeLine: string;
  hatch: string;
  select: string;
  error: string;
  warning: string;
  measure: string;
  snap: string;
  distance: string;
  fixtureLabel: string;
}

export const LIGHT: PlanTheme = {
  dark: false,
  bg: '#f3f2ee',
  grid: 'rgba(60,70,80,0.07)',
  gridMajor: 'rgba(60,70,80,0.16)',
  roomFill: {
    living: '#ffffff',
    bedroom: '#ffffff',
    office: '#ffffff',
    hall: '#fbfaf7',
    kitchen: '#f7f8f8',
    bath: '#f3f7f9',
    wc: '#f3f7f9',
    balcony: '#eceae4',
    stairwell: '#e8e6e1',
  },
  roomStroke: 'rgba(0,0,0,0.12)',
  wall: '#2a2c2f',
  wallInterior: '#55585d',
  railing: '#7c8086',
  window: '#dcebf5',
  windowLine: '#5b7d95',
  door: '#2a2c2f',
  doorArc: 'rgba(42,44,47,0.45)',
  text: '#1f2124',
  textMuted: '#6b7077',
  dim: '#3f6f8f',
  slopeA: 'rgba(176,112,64,0.20)',
  slopeB: 'rgba(196,140,70,0.13)',
  slopeC: 'rgba(210,170,90,0.07)',
  slopeLine: 'rgba(160,96,40,0.7)',
  hatch: 'rgba(150,90,40,0.28)',
  select: '#2f7de1',
  error: '#e5383b',
  warning: '#f0a020',
  measure: '#d0306a',
  snap: '#18a999',
  distance: '#2f7de1',
  fixtureLabel: '#80858c',
};

export const DARK: PlanTheme = {
  dark: true,
  bg: '#141518',
  grid: 'rgba(255,255,255,0.05)',
  gridMajor: 'rgba(255,255,255,0.11)',
  roomFill: {
    living: '#212327',
    bedroom: '#212327',
    office: '#212327',
    hall: '#1e2024',
    kitchen: '#1f2225',
    bath: '#1d2226',
    wc: '#1d2226',
    balcony: '#191a1d',
    stairwell: '#1a1b1e',
  },
  roomStroke: 'rgba(255,255,255,0.08)',
  wall: '#c9ccd1',
  wallInterior: '#9da1a8',
  railing: '#7d828a',
  window: '#28415a',
  windowLine: '#8db8d8',
  door: '#c9ccd1',
  doorArc: 'rgba(201,204,209,0.45)',
  text: '#eceef1',
  textMuted: '#9ba0a8',
  dim: '#7fb6db',
  slopeA: 'rgba(230,150,80,0.22)',
  slopeB: 'rgba(230,160,80,0.13)',
  slopeC: 'rgba(230,170,90,0.07)',
  slopeLine: 'rgba(240,170,100,0.75)',
  hatch: 'rgba(240,160,90,0.30)',
  select: '#5aa2ff',
  error: '#ff5a5f',
  warning: '#ffb340',
  measure: '#ff5c95',
  snap: '#2fd3bf',
  distance: '#5aa2ff',
  fixtureLabel: '#8a9098',
};
