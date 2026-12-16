import type { FurnitureItem, Layout } from '../model/types';
import { CATALOG } from './catalog';
import { itemFromCatalog } from '../model/factory';

/**
 * Vier vorbereitete Einrichtungsvarianten (2 Personen).
 * Rotation: 0 = Vorderseite nach Süden (+y), 90 = nach Westen, 180 = nach Norden, 270 = nach Osten.
 * Alle Varianten werden in tests/variants.test.ts mit den echten Möbelmaßen geprüft (keine Fehler zulässig).
 */
type Spec = [catalogId: string, x: number, y: number, rotation: number, overrides?: Partial<FurnitureItem>];

let counter = 0;
function build(variantKey: string, specs: Spec[]): FurnitureItem[] {
  return specs.map(([cid, x, y, rot, ov]) => {
    const e = CATALOG.find((c) => c.id === cid);
    if (!e) throw new Error(`Katalogeintrag fehlt: ${cid}`);
    return itemFromCatalog(e, x, y, rot, { id: `${variantKey}-${++counter}`, ...ov });
  });
}

// Gemeinsame Bausteine ------------------------------------------------------
// Wohnzimmer innen x 210–580, y 224–600; Schräge an der linken Wand (Kniestock 1,48 m);
// Nachtspeicher unter dem Fenster (x 551–580, y 344–458, Aufmaß 12/2026) – davor frei halten, deshalb kein Esstisch.
const livingTv: Spec[] = [
  ['lowboard-120', 272, 243, 0, { name: 'TV-Board' }],
  ['tv-55', 272, 240, 0, { name: 'Fernseher 55″' }],
];
const livingSofa = (color: string): Spec[] => [
  ['corner-220', 310, 515, 180, { name: 'Ecksofa 200 × 170', width: 200, color }],
  ['coffee-lift', 375, 435, 0, { name: 'Couchtisch Lift 100 × 60' }],
];
const balconyCafe: Spec[] = [
  ['balcony-table', 430, 80, 0, { name: 'Bistrotisch' }],
  ['balcony-chair', 370, 80, 270],
  ['balcony-chair', 490, 80, 90],
  ['plant-small', 305, 25, 0],
  ['plant-small', 555, 25, 0],
];
// Flur: Garderobe rechts, Kaffeestation (Siebträger + Mühle) links gegenüber – Steckdose dort prüfen.
const hall: Spec[] = [
  ['hall-wardrobe', 541, 730, 90, { name: 'Garderobenschrank' }],
  ['espresso-station', 404, 745, 270, { name: 'Kaffeestation (Siebträger + Mühle)' }],
];
// Schlafzimmer: Gaube x 100–396 (y 995–1215), Giebelteil x 140–396 (y 1215–1350) mit Schräge an x = 140.
const bedroom: Spec[] = [
  ['bed-160-slim', 293, 1213, 90, { name: 'Bett 160 × 200' }],
  ['nightstand', 376, 1317.5, 90, { name: 'Nachttisch (Giebelseite)' }],
  ['nightstand-small', 381, 1113.5, 90, { name: 'Nachttisch (Türseite)' }],
  ['wardrobe-100', 150, 1024, 0, { name: 'Kleiderschrank 100' }],
];
// Arbeitszimmer: Gaube x 410–730 (y 980–1158), Giebelteil x 410–660 (y 1158–1350) mit Schräge an x = 660.
const officeDesks: Spec[] = [
  ['desk-140', 695, 1075, 90, { name: 'Schreibtisch am Gaubenfenster' }],
  ['office-chair', 625, 1075, 90],
  ['desk-120', 475, 1315, 180, { name: 'Schreibtisch am Giebelfenster', depth: 70 }],
  ['office-chair', 475, 1245, 0],
];

export function presetLayouts(): Layout[] {
  counter = 0;
  const now = Date.now();
  const L = (key: string, name: string, description: string, specs: Spec[]): Layout => ({
    id: `preset-${key}`,
    name,
    description,
    items: build(key, specs),
    createdAt: now,
    updatedAt: now,
  });

  return [
    L('modern', '1 · Modern & gemütlich', 'Ecksofa unter der Schräge, Lift-Couchtisch statt Esstisch (Heizkörper), zwei Arbeitsplätze und Gästesofa im Büro.', [
      ['rug-160x230', 360, 440, 0, { color: '#d9cfc0' }],
      ...livingSofa('#7f8790'),
      ...livingTv,
      ['plant-large', 557, 254, 0, { name: 'Pflanze (Ecke zum Balkon)', width: 44, depth: 44 }],
      ['reading-lamp', 232, 410, 0],
      ...balconyCafe,
      ...bedroom,
      ...officeDesks,
      ['shelf-140x35', 427.5, 1130, 270, { name: 'Regal an der Trennwand' }],
      ['sofa-bed', 587.5, 1252, 90, { name: 'Gäste-Schlafsofa' }],
      ...hall,
    ]),

    L('essen', '2 · Esstisch, Sofa & großer TV', 'Für beide: runder Esstisch im Licht unter der Schräge, 3-Sitzer, Fernseher 58″ (größer passt neben der Balkontür nicht).', [
      ['rug-160x230', 375, 455, 0, { color: '#d9cfc0' }],
      ['sofa-3', 310, 552.5, 180, { name: 'Sofa 3-Sitzer (200)', width: 200, color: '#7d8a99' }],
      ['lowboard-120', 272, 243, 0, { name: 'TV-Board' }],
      ['tv-58', 276.5, 240, 0, { name: 'Fernseher 58″' }],
      ['dining-round-80', 257, 390, 0, { name: 'Esstisch rund Ø 80' }],
      ['chair', 257, 324, 0],
      ['chair', 257, 456, 180],
      ['chair', 322, 390, 90, { name: 'Stuhl (3. Platz)' }],
      ['coffee-round', 390, 450, 0, { name: 'Beistell-/Couchtisch' }],
      ['reading-lamp', 230, 282, 0, { name: 'Leselampe' }],
      ['plant-large', 557, 254, 0, { name: 'Pflanze (Ecke zum Balkon)', width: 44, depth: 44 }],
      ...balconyCafe,
      ...bedroom,
      ...officeDesks,
      ['shelf-140x35', 427.5, 1130, 270, { name: 'Regal an der Trennwand' }],
      ['sofa-bed', 587.5, 1252, 90, { name: 'Gäste-Schlafsofa' }],
      ...hall,
    ]),

    L('minimal', '3 · Minimalistisch & platzsparend', 'Flaches Sofa, runder Couchtisch, viel freie Fläche; ein großer Arbeitsplatz.', [
      ['sofa-3-low', 315, 552.5, 180, { name: 'Sofa flach' }],
      ['rug-round', 340, 430, 0],
      ['coffee-round', 340, 430, 0, { name: 'Couchtisch rund' }],
      ['lowboard-120', 272, 243, 0, { name: 'TV-Board' }],
      ['tv-48', 272, 240, 0, { name: 'Fernseher 48″' }],
      ['plant-medium', 550, 260, 0],
      ['balcony-table', 430, 80, 0, { name: 'Bistrotisch' }],
      ['balcony-chair', 370, 80, 270],
      ['balcony-chair', 490, 80, 90],
      ['bed-160-slim', 293, 1213, 90, { name: 'Bett 160 × 200' }],
      ['nightstand-small', 381, 1317.5, 90],
      ['wardrobe-80', 140, 1024, 0, { name: 'Kleiderschrank 80' }],
      ['desk-160', 690, 1075, 90, { name: 'Schreibtisch 160 am Gaubenfenster' }],
      ['office-chair', 615, 1075, 90],
      ['shelf-low', 429.5, 1140, 270, { name: 'Regal niedrig' }],
      ...hall,
    ]),

    L('studio', '4 · Homeoffice, Gaming & Musik', 'Gaming-Platz am Fenster, Keyboard an der Trennwand, Musik-Arbeitsplatz am Giebel.', [
      ['rug-160x230', 360, 440, 0, { color: '#c9ccc8' }],
      ...livingSofa('#5e646c'),
      ...livingTv,
      ['plant-medium', 550, 260, 0],
      ['lounger', 380, 42.5, 90, { name: 'Sonnenliege' }],
      ['plant-medium', 555, 30, 0],
      ...bedroom,
      ['desk-160', 690, 1075, 90, { name: 'Gaming-/Arbeitstisch 160 × 80' }],
      ['gaming-chair', 615, 1075, 90],
      ['studio-desk', 495, 1310, 180, { name: 'Studiotisch', width: 150 }],
      ['office-chair', 495, 1240, 0, { name: 'Studiostuhl' }],
      ['keyboard-88', 427.5, 1130, 270, { name: 'Keyboard 88' }],
      ['guitar-stand', 600, 1240, 0],
      ...hall,
    ]),

    L('kino', '6 · Heimkino 75″ an der Schräge', 'Fernseher 75″ an der Kniestockwand (passt unter die Schräge), Sofa gegenüber mit 30 cm Abstand zum Nachtspeicher, kleiner Esstisch am Balkon.', [
      ['rug-160x230', 340, 415, 90, { color: '#cfc6b8' }],
      ['lowboard-180-low', 233, 410, 270, { name: 'TV-Lowboard flach 180' }],
      ['tv-75', 235.5, 410, 270, { name: 'Fernseher 75″' }],
      ['sofa-3', 467.5, 415, 90, { name: 'Sofa 2,5-Sitzer (190)', width: 190, color: '#5e646c' }],
      ['coffee-round', 380, 480, 0, { name: 'Beistelltisch rund Ø 60', width: 60, depth: 60 }],
      ['dining-round-80', 290, 265, 0, { name: 'Esstisch rund Ø 80' }],
      ['chair', 236, 265, 270],
      ['chair', 290, 328, 180],
      ['plant-large', 557, 254, 0, { name: 'Pflanze (Ecke zum Balkon)', width: 44, depth: 44 }],
      ['reading-lamp', 232, 520, 0, { name: 'Leselampe' }],
      ...balconyCafe,
      ...bedroom,
      ...officeDesks,
      ['shelf-140x35', 427.5, 1130, 270, { name: 'Regal an der Trennwand' }],
      ['sofa-bed', 587.5, 1252, 90, { name: 'Gäste-Schlafsofa' }],
      ...hall,
    ]),

    L('fengshui', '5 · Wohlfühlen & Feng Shui', 'Sofa mit dem Rücken zur Wand und Blick auf Tür und Fenster, Essplatz im Licht, Arbeitsplätze mit Blick zur Tür.', [
      ['sofa-3', 257.5, 490, 270, { name: 'Sofa (Rücken zur Schräge)', color: '#8c9a8f' }],
      ['rug-round', 370, 490, 0, { color: '#e3d6c3' }],
      ['coffee-round', 370, 490, 0, { name: 'Couchtisch rund' }],
      ['dining-round-80', 300, 324, 0, { name: 'Esstisch rund Ø 80' }],
      ['chair', 237, 324, 270],
      ['chair', 370, 324, 90],
      ['plant-large', 557, 254, 0, { name: 'Pflanze (Ecke zum Balkon)', width: 44, depth: 44 }],
      ['reading-lamp', 232, 362, 0, { name: 'Leselampe' }],
      ...balconyCafe,
      ...bedroom,
      ['desk-140', 630, 1035, 0, { name: 'Schreibtisch (Blick zur Tür)' }],
      ['office-chair', 630, 1100, 180],
      ['desk-120', 445, 1210, 270, { name: 'Schreibtisch 2 (Tür im Blick, Licht seitlich)', depth: 70 }],
      ['office-chair', 515, 1210, 90],
      ['shelf-low', 595, 1315, 180, { name: 'Regal niedrig unter der Schräge', height: 60, width: 90 }],
      ...hall,
    ]),
  ];
}
