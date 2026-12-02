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

/** Verspieltes Pastell-Thema für die iPhone-App. */
export const PASTEL: PlanTheme = {
  ...LIGHT,
  bg: '#fbf7f4',
  grid: 'rgba(120,100,160,0.07)',
  gridMajor: 'rgba(120,100,160,0.16)',
  roomFill: {
    living: '#fff1e8',
    bedroom: '#f1ecff',
    office: '#e9f8f1',
    hall: '#fdfaf6',
    kitchen: '#fff6dc',
    bath: '#e8f4ff',
    wc: '#e8f4ff',
    balcony: '#eef7e6',
    stairwell: '#efedf2',
  },
  roomStroke: 'rgba(90,70,130,0.10)',
  wall: '#5b5470',
  wallInterior: '#8a83a0',
  railing: '#a59fb8',
  window: '#d9efff',
  windowLine: '#6aa5d6',
  door: '#5b5470',
  doorArc: 'rgba(91,84,112,0.4)',
  text: '#3d3652',
  textMuted: '#8a83a0',
  dim: '#9b8ad6',
  slopeA: 'rgba(255,160,140,0.26)',
  slopeB: 'rgba(255,190,150,0.16)',
  slopeC: 'rgba(255,215,170,0.10)',
  slopeLine: 'rgba(230,120,100,0.75)',
  hatch: 'rgba(240,130,110,0.30)',
  select: '#8b7cf6',
  error: '#f0597a',
  warning: '#f5a524',
  measure: '#ef6fa8',
  snap: '#33c3a8',
  distance: '#8b7cf6',
};

export const PASTEL_DARK: PlanTheme = {
  ...DARK,
  bg: '#1b1925',
  roomFill: {
    living: '#2b2530',
    bedroom: '#27243a',
    office: '#1f2c2a',
    hall: '#24222d',
    kitchen: '#2c2a22',
    bath: '#1f2733',
    wc: '#1f2733',
    balcony: '#222a20',
    stairwell: '#211f28',
  },
  wall: '#cfc8e6',
  wallInterior: '#a59fbe',
  select: '#a89bff',
  distance: '#a89bff',
  dim: '#b4a7f0',
  slopeLine: 'rgba(255,150,130,0.8)',
  hatch: 'rgba(255,150,130,0.3)',
};
