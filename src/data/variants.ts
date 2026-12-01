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
const balconyCafe: Spec[] = [
  ['balcony-table', 135, -100, 0],
  ['balcony-chair', 135, -150, 0],
  ['balcony-chair', 135, -48, 180],
  ['plant-medium', 72, -158, 0],
];

const hallBasic: Spec[] = [
  ['wardrobe-100', 521, 650, 270, { name: 'Garderobenschrank' }],
  ['shoe-cabinet', 507, 800, 270],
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
    L('modern', '1 · Modern & gemütlich', 'Ecksofa unter der Schräge, Essplatz am Fenster, Gästesofa im Arbeitszimmer.', [
      // Wohnzimmer
      ['rug-200x300', 225, 395, 90, { color: '#d9cfc0' }],
      ['corner-260', 95, 380, 270, { name: 'Ecksofa', color: '#7f8790' }],
      ['coffee-table', 200, 440, 90, { name: 'Couchtisch' }],
      ['lowboard-160', 448, 380, 90, { name: 'TV-Lowboard' }],
      ['tv-55', 452, 380, 90, { name: 'Fernseher 55″' }],
      ['dining-120', 325, 215, 0, { name: 'Esstisch' }],
      ['chair', 295, 155, 0],
      ['chair', 355, 155, 0],
      ['chair', 295, 275, 180],
      ['chair', 355, 275, 180],
      ['arc-lamp', 150, 532, 0],
      ['plant-large', 435, 52, 0],
      ['armchair', 255, 550, 180, { name: 'Lesesessel' }],
      // Balkon
      ...balconyCafe,
      ['lounger', 350, -137.5, 90, { name: 'Sonnenliege' }],
      // Schlafzimmer
      ['bed-180', 1070, 235, 90, { name: 'Doppelbett 180 × 200' }],
      ['nightstand', 1167.5, 117.5, 90],
      ['nightstand', 1167.5, 352.5, 90],
      ['wardrobe-200', 855.75, 165, 270, { name: 'Kleiderschrank' }],
      ['dresser-120', 1080, 571.75, 180, { name: 'Kommode (Nische)' }],
      ['rug-runner', 935, 235, 90, { color: '#cdbfae' }],
      // Arbeitszimmer
      ['desk-140', 1000, 950, 180, { name: 'Schreibtisch' }],
      ['office-chair', 1000, 885, 0],
      ['sofa-bed', 1137.5, 760, 90, { name: 'Gäste-Schlafsofa' }],
      ['keyboard-88', 843.25, 827.5, 270, { name: 'E-Piano' }],
      ['shelf-kallax-2x4', 845.25, 650, 270, { name: 'Regal' }],
      // Flur
      ...hallBasic,
    ]),

    L('minimal', '2 · Minimalistisch & platzsparend', 'Wenige, flache Möbel – viel freie Bodenfläche, kompakte Arbeitsecke.', [
      ['sofa-3-low', 62.5, 360, 270, { name: 'Sofa (flach)' }],
      ['rug-round', 200, 360, 0],
      ['coffee-round', 200, 360, 0, { name: 'Couchtisch rund' }],
      ['lowboard-120', 449, 360, 90],
      ['tv-48', 452, 360, 90],
      ['dining-round-100', 330, 190, 0, { name: 'Esstisch rund' }],
      ['chair', 255, 190, 270],
      ['chair', 405, 190, 90],
      ['plant-medium', 440, 50, 0],
      ['balcony-chair', 120, -60, 180],
      ['balcony-chair', 200, -60, 180],
      ['bistro-70', 160, -140, 0, { name: 'Balkontisch', color: '#9aa4ab' }],
      // Schlafzimmer
      ['bed-futon', 1082.5, 235, 90, { name: 'Futonbett 180 × 200' }],
      ['nightstand-small', 1170, 122.5, 90],
      ['nightstand-small', 1170, 347.5, 90],
      ['wardrobe-150', 855.75, 160, 270, { name: 'Kleiderschrank' }],
      // Arbeitszimmer
      ['desk-120', 1000, 955, 180],
      ['office-chair', 1000, 890, 0],
      ['shelf-low', 845.25, 860, 270, { name: 'Regal niedrig' }],
      ['armchair', 1130, 700, 90, { name: 'Lesesessel' }],
      // Flur
      ['shoe-cabinet', 507, 800, 270],
    ]),

    L('studio', '3 · Homeoffice, Gaming & Musik', 'Arbeitszimmer als Studio mit Gaming-Platz, Wohnzimmer mit großem TV.', [
      // Wohnzimmer
      ['rug-200x300', 225, 385, 90, { color: '#c9ccc8' }],
      ['corner-280', 115, 330, 270, { name: 'Ecksofa (Gaming-Couch)', color: '#5e646c' }],
      ['coffee-table', 270, 430, 90],
      ['lowboard-200', 447, 380, 90],
      ['tv-65', 452, 380, 90, { name: 'Fernseher 65″' }],
      ['dining-120', 310, 215, 0],
      ['chair', 280, 155, 0],
      ['chair', 340, 155, 0],
      ['plant-large', 435, 52, 0],
      ['floor-lamp', 140, 560, 0],
      ...balconyCafe,
      // Schlafzimmer
      ['bed-180', 1070, 235, 90],
      ['nightstand', 1167.5, 117.5, 90],
      ['nightstand', 1167.5, 352.5, 90],
      ['wardrobe-200', 855.75, 165, 270],
      ['dresser-80', 1060, 574.25, 180],
      // Arbeitszimmer: Studio + Gaming
      ['studio-desk', 865.75, 830, 270, { name: 'Studiotisch' }],
      ['monitor-speaker', 843, 805, 270, { z: 85, height: 30, name: 'Studiomonitor L', heightSource: 'default' }],
      ['monitor-speaker', 843, 855, 270, { z: 85, height: 30, name: 'Studiomonitor R', heightSource: 'default' }],
      ['office-chair', 945, 830, 90, { name: 'Studiostuhl' }],
      ['desk-gaming', 1040, 945, 180, { name: 'Gaming-Tisch' }],
      ['gaming-chair', 1040, 875, 0],
      ['sofa-bed', 1137.5, 715, 90, { name: 'Gästesofa', width: 160 }],
      ['guitar-stand', 1000, 640, 0],
      ['rack-19', 1000, 712, 180, { name: '19″-Rack' }],
      // Flur
      ...hallBasic,
    ]),

    L('cats', '4 · Stauraum & katzenfreundlich', 'Kniestockschränke, Regalwände, Kratzbäume und Katzenwege.', [
      // Wohnzimmer
      ['sofa-3', 62.5, 375, 270, { name: 'Sofa' }],
      ['wardrobe-knee', 40, 555, 270, { name: 'Kniestockschrank', width: 90 }],
      ['coffee-table', 200, 375, 90],
      ['rug-160x230', 210, 375, 90],
      ['lowboard-160', 448, 360, 90],
      ['tv-55', 452, 360, 90],
      ['shelf-kallax-4x4', 448.5, 175, 90, { name: 'Regalwand 4 × 4' }],
      ['cat-tree-ceiling', 330, 560, 0, { name: 'Kratzbaum deckenhoch' }],
      ['cat-shelf', 440, 470, 90, { name: 'Katzenstufe 1', z: 120 }],
      ['cat-bed', 120, 70, 0, { name: 'Katzenbett am Fenster' }],
      ['dining-round-100', 300, 210, 0],
      ['chair', 225, 210, 270],
      ['chair', 300, 285, 180],
      // Balkon (Netz am Geländer empfohlen)
      ['balcony-table', 135, -100, 0],
      ['balcony-chair', 135, -150, 0],
      ['cat-bed', 400, -130, 0, { name: 'Katzen-Sonnenplatz' }],
      // Küche
      ['cat-feeding', 700, 280, 180, { name: 'Futterstation' }],
      // Bad
      ['litter-box', 690, 870, 0],
      // Schlafzimmer
      ['bed-160', 1070, 225, 90, { name: 'Bett 160 × 200 mit Bettkasten' }],
      ['nightstand', 1167.5, 117.5, 90],
      ['nightstand', 1167.5, 332.5, 90],
      ['wardrobe-200', 855.75, 165, 270],
      ['wardrobe-knee', 1160, 524.25, 90, { name: 'Kniestockschrank Nische' }],
      ['dresser-120', 1070, 571.75, 180, { name: 'Kommode Nische', width: 100 }],
      ['cat-tree-small', 1160, 400, 0],
      // Arbeitszimmer
      ['desk-140', 1000, 950, 180],
      ['office-chair', 1000, 885, 0],
      ['wardrobe-knee', 1160, 690, 90, { name: 'Kniestockschrank' }],
      ['wardrobe-knee', 1160, 900, 90, { name: 'Kniestockschrank' }],
      ['shelf-kallax-4x4', 845.25, 830, 270, { name: 'Regalwand' }],
      ['cat-tree-large', 1095, 632, 0, { name: 'Kratzbaum unter der Schräge', height: 150 }],
      // Flur
      ...hallBasic,
    ]),
  ];
}
