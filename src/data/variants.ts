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
// Wohnzimmer innen x 210–580, y 224–600; Dachschräge an der linken Wand (Kniestock 1,48 m).
const livingTv: Spec[] = [
  ['lowboard-120', 272, 243, 0, { name: 'TV-Board' }],
  ['tv-48', 272, 240, 0, { name: 'Fernseher 48″' }],
];
const livingDining: Spec[] = [
  ['bistro-70', 545, 385, 0, { name: 'Esstisch 70 × 70' }],
  ['chair', 545, 323, 0],
  ['chair', 545, 447, 180],
];
const balconyCafe: Spec[] = [
  ['balcony-table', 430, 80, 0],
  ['balcony-chair', 370, 80, 270],
  ['balcony-chair', 490, 80, 90],
  ['plant-small', 305, 25, 0],
  ['plant-small', 555, 25, 0],
];
const hall: Spec[] = [['wardrobe-150', 541, 730, 90, { name: 'Garderobenschrank', width: 130, depth: 40 }]];
const bedroom160: Spec[] = [
  ['bed-160', 291, 1165, 90, { name: 'Bett 160 × 200' }],
  ['nightstand', 378.5, 1272.5, 90, { name: 'Nachttisch (Giebelseite)' }],
  ['wardrobe-100', 150, 1024, 0, { name: 'Kleiderschrank' }],
];
const officeBase: Spec[] = [
  ['desk-140', 695, 1075, 90, { name: 'Schreibtisch am Gaubenfenster' }],
  ['office-chair', 625, 1075, 90],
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
    L('modern', '1 · Modern & gemütlich', 'Ecksofa unter der Schräge, Essplatz am Fenster, Gästesofa und E-Piano im Arbeitszimmer.', [
      ['rug-160x230', 360, 440, 0, { color: '#d9cfc0' }],
      ['corner-230-low', 320, 515, 180, { name: 'Ecksofa 220 × 170', width: 220, depth: 170, color: '#7f8790', params: { chaise: 'right', seatDepth: 95 } }],
      ['coffee-table', 375, 437.5, 0, { name: 'Couchtisch 90 × 55', width: 90, depth: 55 }],
      ...livingTv,
      ...livingDining,
      ['plant-medium', 235, 300, 0],
      ['reading-lamp', 232, 410, 0],
      ...balconyCafe,
      ...bedroom160,
      ['dresser-80', 160, 1300, 270, { name: 'Kommode niedrig (unter Schräge)', height: 45 }],
      ...officeBase,
      ['desk-120', 475, 1315, 180, { name: 'Schreibtisch am Giebelfenster', depth: 70 }],
      ['chair', 475, 1255, 0],
      ['sofa-bed', 582.5, 1250, 90, { name: 'Gäste-Schlafsofa' }],
      ['keyboard-88', 427.5, 1145, 270, { name: 'E-Piano' }],
      ...hall,
    ]),

    L('minimal', '2 · Minimalistisch & platzsparend', 'Flaches Sofa, runder Couchtisch, viel freie Fläche; schmales Bett.', [
      ['sofa-3-low', 315, 552.5, 180, { name: 'Sofa flach' }],
      ['rug-round', 330, 440, 0],
      ['coffee-round', 330, 440, 0, { name: 'Couchtisch rund' }],
      ...livingTv,
      ...livingDining,
      ['plant-small', 235, 300, 0],
      ['balcony-chair', 400, 60, 180],
      ['balcony-chair', 470, 60, 180],
      ['plant-medium', 310, 40, 0],
      ['bed-140', 291, 1160, 90, { name: 'Bett 140 × 200' }],
      ['nightstand-small', 381, 1255, 90],
      ['wardrobe-100', 150, 1024, 0, { name: 'Kleiderschrank' }],
      ...officeBase,
      ['shelf-low', 429.5, 1145, 270, { name: 'Regal niedrig' }],
      ...hall,
    ]),

    L('studio', '3 · Homeoffice, Gaming & Musik', 'Gaming-Platz am Gaubenfenster, Studiotisch am Giebel, Keyboard an der Trennwand.', [
      ['rug-160x230', 360, 440, 0, { color: '#c9ccc8' }],
      ['corner-230-low', 320, 515, 180, { name: 'Ecksofa 220 × 170', width: 220, depth: 170, color: '#5e646c', params: { chaise: 'right', seatDepth: 95 } }],
      ['coffee-table', 375, 437.5, 0, { name: 'Couchtisch 90 × 55', width: 90, depth: 55 }],
      ['lowboard-120', 272, 243, 0, { name: 'TV-Board' }],
      ['tv-55', 272, 240, 0, { name: 'Fernseher 55″' }],
      ...livingDining,
      ['lounger', 380, 42.5, 90, { name: 'Sonnenliege' }],
      ['plant-medium', 555, 30, 0],
      ...bedroom160,
      ['dresser-80', 160, 1300, 270, { name: 'Kommode niedrig (unter Schräge)', height: 45 }],
      ['desk-160', 690, 1070, 90, { name: 'Gaming-/Arbeitstisch 160 × 80' }],
      ['gaming-chair', 615, 1070, 90],
      ['studio-desk', 495, 1310, 180, { name: 'Studiotisch' }],
      ['office-chair', 495, 1240, 0, { name: 'Studiostuhl' }],
      ['keyboard-88', 427.5, 1140, 270, { name: 'Keyboard 88' }],
      ['guitar-stand', 600, 1320, 0],
      ...hall,
    ]),

    L('cats', '4 · Stauraum & katzenfreundlich', 'Kniestockschränke unter den Schrägen, Regale, Kratzbäume, Katzenklo im Bad.', [
      ['sofa-3', 320, 552.5, 180, { name: 'Sofa' }],
      ['wardrobe-knee', 235, 390, 270, { name: 'Kniestockschrank' }],
      ['coffee-table', 385, 440, 0, { name: 'Couchtisch 90 × 55', width: 90, depth: 55 }],
      ...livingTv,
      ['shelf-kallax-2x4', 560.5, 561.5, 90, { name: 'Regal 2 × 4' }],
      ['cat-tree-large', 550, 275, 0, { name: 'Kratzbaum am Fenster' }],
      ['bistro-70', 545, 395, 0, { name: 'Esstisch 70 × 70' }],
      ['chair', 545, 333, 0],
      ['chair', 545, 457, 180],
      ['cat-bed', 240, 480, 0, { name: 'Katzenbett' }],
      ['balcony-table', 430, 80, 0],
      ['balcony-chair', 370, 80, 270],
      ['cat-bed', 520, 40, 0, { name: 'Katzen-Sonnenplatz (Netz am Geländer!)' }],
      ['litter-box', 200, 635, 0, { name: 'Katzenklo' }],
      ['cat-feeding', 190, 960, 180, { name: 'Futterstation' }],
      ...bedroom160,
      ['wardrobe-knee', 160, 1280, 270, { name: 'Kniestockschrank niedrig', depth: 40, height: 45 }],
      ['cat-tree-small', 330, 1320, 0],
      ...officeBase,
      ['shelf-kallax-4x4', 429.5, 1145, 270, { name: 'Regalwand 4 × 4' }],
      ['wardrobe-knee', 635, 1230, 90, { name: 'Kniestockschrank', height: 45 }],
      ['wardrobe-knee', 635, 1320, 90, { name: 'Kniestockschrank', width: 60, height: 45 }],
      ['cat-tree-ceiling', 565, 1005, 0, { name: 'Kratzbaum (raumhoch)', height: 228 }],
      ['desk-120', 475, 1315, 180, { name: 'Schreibtisch am Giebelfenster', depth: 70 }],
      ['chair', 475, 1255, 0],
      ...hall,
    ]),
  ];
}
