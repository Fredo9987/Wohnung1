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
// Heizkörper unter dem Fenster (x 560–580, y 323–523) – davor 15 cm frei, deshalb kein Esstisch.
const livingTv: Spec[] = [
  ['lowboard-120', 272, 243, 0, { name: 'TV-Board' }],
  ['tv-55', 272, 240, 0, { name: 'Fernseher 55″' }],
];
const livingSofa = (color: string): Spec[] => [
  ['corner-220', 320, 515, 180, { name: 'Ecksofa 220 × 170', color }],
  ['coffee-lift', 375, 435, 0, { name: 'Couchtisch Lift 100 × 60' }],
];
const balconyCafe: Spec[] = [
  ['balcony-table', 430, 80, 0, { name: 'Bistrotisch' }],
  ['balcony-chair', 370, 80, 270],
  ['balcony-chair', 490, 80, 90],
  ['plant-small', 305, 25, 0],
  ['plant-small', 555, 25, 0],
];
const hall: Spec[] = [['hall-wardrobe', 541, 730, 90, { name: 'Garderobenschrank' }]];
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
      ['plant-large', 550, 260, 0, { name: 'Pflanze (Ecke zum Balkon)' }],
      ['reading-lamp', 232, 410, 0],
      ...balconyCafe,
      ...bedroom,
      ...officeDesks,
      ['shelf-140x35', 427.5, 1130, 270, { name: 'Regal an der Trennwand' }],
      ['sofa-bed', 587.5, 1252, 90, { name: 'Gäste-Schlafsofa' }],
      ...hall,
    ]),

    L('minimal', '2 · Minimalistisch & platzsparend', 'Flaches Sofa, runder Couchtisch, viel freie Fläche; ein großer Arbeitsplatz.', [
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

    L('studio', '3 · Homeoffice, Gaming & Musik', 'Gaming-Platz am Fenster, Keyboard an der Trennwand, Musik-Arbeitsplatz am Giebel.', [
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

    L('cats', '4 · Stauraum & katzenfreundlich', 'Kratzbaum am Fenster zur Balkonecke, Katzenklo im Bad, Regale, Kniestock-Stauraum.', [
      ['sofa-3', 320, 552.5, 180, { name: 'Sofa' }],
      ['wardrobe-knee', 235, 390, 270, { name: 'Kniestockschrank' }],
      ['coffee-lift', 385, 435, 0, { name: 'Couchtisch Lift 100 × 60' }],
      ...livingTv,
      ['shelf-kallax-2x4', 560.5, 561.5, 90, { name: 'Regal 2 × 4' }],
      ['cat-tree-large', 550, 275, 0, { name: 'Kratzbaum (Ecke zum Balkon)' }],
      ['cat-bed', 240, 480, 0, { name: 'Katzenbett' }],
      ['balcony-table', 430, 80, 0, { name: 'Bistrotisch' }],
      ['balcony-chair', 370, 80, 270],
      ['cat-bed', 520, 40, 0, { name: 'Katzen-Sonnenplatz (Netz am Geländer!)' }],
      ['litter-box', 200, 635, 0, { name: 'Katzenklo' }],
      ['cat-feeding', 190, 960, 180, { name: 'Futterstation' }],
      ...bedroom,
      ...officeDesks,
      ['shelf-140x35', 427.5, 1130, 270, { name: 'Regal an der Trennwand' }],
      ['cat-tree-small', 585, 1200, 0, { name: 'Kratzbaum klein' }],
      ...hall,
    ]),
  ];
}
