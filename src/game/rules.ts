import { create } from 'zustand';

export type WeaponId = 'pistole' | 'schrot' | 'gewehr';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  emoji: string;
  damage: number;
  pellets: number;
  spreadDeg: number;
  /** Schüsse pro Sekunde */
  rate: number;
  auto: boolean;
  mag: number;
  reload: number;
  /** Startmunition in Reserve (Infinity = unbegrenzt) */
  reserve: number;
  price: number;
  color: string;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistole: { id: 'pistole', name: 'Pistole', emoji: '🔫', damage: 34, pellets: 1, spreadDeg: 0.8, rate: 4, auto: false, mag: 12, reload: 1.05, reserve: Infinity, price: 0, color: '#3b3f46' },
  schrot: { id: 'schrot', name: 'Schrotflinte', emoji: '💥', damage: 16, pellets: 9, spreadDeg: 7, rate: 1.15, auto: false, mag: 6, reload: 2.0, reserve: 18, price: 250, color: '#6b4a2f' },
  gewehr: { id: 'gewehr', name: 'Sturmgewehr', emoji: '⚡', damage: 24, pellets: 1, spreadDeg: 1.6, rate: 10, auto: true, mag: 30, reload: 1.7, reserve: 90, price: 600, color: '#2e3a2c' },
};
export const WEAPON_ORDER: WeaponId[] = ['pistole', 'schrot', 'gewehr'];

export type ZombieKind = 'normal' | 'runner' | 'brute';
export const ZOMBIES: Record<ZombieKind, { hp: number; speed: number; damage: number; coins: number; size: number }> = {
  normal: { hp: 90, speed: 1.35, damage: 12, coins: 10, size: 1 },
  runner: { hp: 55, speed: 2.6, damage: 8, coins: 15, size: 0.9 },
  brute: { hp: 420, speed: 1.0, damage: 28, coins: 45, size: 1.35 },
};

/** Zusammensetzung einer Welle. */
export function waveSpec(n: number, mobile: boolean) {
  const total = 5 + 3 * n + Math.floor(n * n * 0.25);
  return {
    total,
    interval: Math.max(0.35, 1.5 - 0.09 * n),
    maxAlive: Math.min(mobile ? 12 : 20, 6 + 2 * n),
    hpScale: 1 + 0.1 * (n - 1),
    speedScale: Math.min(1.6, 1 + 0.04 * (n - 1)),
    kind: (r: number): ZombieKind => (n >= 5 && r < 0.08 + 0.01 * n ? 'brute' : n >= 3 && r < 0.35 ? 'runner' : 'normal'),
  };
}

export const WAVE_BONUS = (n: number) => 20 + 10 * n;
export const HEADSHOT_BONUS = 5;

export type ShopItem = { id: string; name: string; emoji: string; price: number; desc: string };
export const SHOP: ShopItem[] = [
  { id: 'schrot', name: 'Schrotflinte', emoji: '💥', price: WEAPONS.schrot.price, desc: '9 Schrotkugeln, stark auf kurze Distanz' },
  { id: 'gewehr', name: 'Sturmgewehr', emoji: '⚡', price: WEAPONS.gewehr.price, desc: 'Dauerfeuer, 30 Schuss' },
  { id: 'ammo-schrot', name: 'Schrot-Munition +12', emoji: '🟥', price: 45, desc: 'für die Schrotflinte' },
  { id: 'ammo-gewehr', name: 'Gewehr-Munition +60', emoji: '🟨', price: 55, desc: 'für das Sturmgewehr' },
  { id: 'medikit', name: 'Verbandskasten', emoji: '🩹', price: 40, desc: '+50 Leben' },
  { id: 'weste', name: 'Schutzweste', emoji: '🦺', price: 120, desc: '+50 Panzerung (halbiert Schaden)' },
];

export type Phase = 'start' | 'wave' | 'pause' | 'over';

/** Anzeige-Zustand (HUD), wird aus der Spielschleife höchstens ~12× pro Sekunde aktualisiert. */
export interface Hud {
  phase: Phase;
  wave: number;
  left: number;
  hp: number;
  armor: number;
  coins: number;
  kills: number;
  score: number;
  weapon: WeaponId;
  owned: WeaponId[];
  mag: number;
  reserve: number;
  reloading: boolean;
  countdown: number;
  banner: string;
  hurtAt: number;
  hitAt: number;
  headAt: number;
  locked: boolean;
  shopOpen: boolean;
  paused: boolean;
}

export const initialHud = (): Hud => ({
  phase: 'start',
  wave: 0,
  left: 0,
  hp: 100,
  armor: 0,
  coins: 0,
  kills: 0,
  score: 0,
  weapon: 'pistole',
  owned: ['pistole'],
  mag: WEAPONS.pistole.mag,
  reserve: Infinity,
  reloading: false,
  countdown: 0,
  banner: '',
  hurtAt: 0,
  hitAt: 0,
  headAt: 0,
  locked: false,
  shopOpen: false,
  paused: false,
});

export const useHud = create<Hud>(() => initialHud());

/** Spielmodus an/aus (App zeigt dann nur noch das Spiel). */
export const useGameMode = create<{ active: boolean; set: (a: boolean) => void }>((set) => ({ active: false, set: (active) => set({ active }) }));

const HS_KEY = 'wohnplaner.zombie.highscore';
export function loadHighscore(): { score: number; wave: number } {
  try {
    const v = JSON.parse(localStorage.getItem(HS_KEY) ?? 'null');
    if (v && typeof v.score === 'number') return v;
  } catch {
    /* ohne Speicher */
  }
  return { score: 0, wave: 0 };
}
export function saveHighscore(score: number, wave: number) {
  const hs = loadHighscore();
  if (score <= hs.score) return false;
  try {
    localStorage.setItem(HS_KEY, JSON.stringify({ score, wave }));
  } catch {
    /* egal */
  }
  return true;
}
