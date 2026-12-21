import type { CatalogEntry } from '../model/types';

/**
 * Integrierte Möbelbibliothek mit realistischen Standardmaßen (cm).
 * width = Breite (lokale x-Achse), depth = Tiefe (lokale y-Achse, Vorderseite zeigt nach +y), height = Höhe.
 * Die Höhen sind typische Werte – sie gelten als nicht gesichert (heightSource = 'default'),
 * bis der Nutzer ein echtes Produktmaß einträgt.
 */
const c = (
  id: string,
  name: string,
  category: string,
  symbol: CatalogEntry['symbol'],
  width: number,
  depth: number,
  height: number,
  color: string,
  material: string,
  extra: Partial<CatalogEntry> = {},
): CatalogEntry => ({ id, name, category, symbol, width, depth, height, color, material, ...extra });

export const CATALOG: CatalogEntry[] = [
  // Sofas
  c('sofa-2', '2-Sitzer-Sofa', 'Sofas', 'sofa', 160, 90, 85, '#8c9a8f', 'Stoff', { params: { seats: 2 } }),
  c('sofa-loveseat', 'Loveseat 1,5-Sitzer 120 × 85', 'Sofas', 'sofa', 120, 85, 82, '#b08d6e', 'Stoff', { params: { seats: 2 } }),
  c('sofa-2-small', '2-Sitzer kompakt 145 × 80', 'Sofas', 'sofa', 145, 80, 80, '#7d8a99', 'Stoff', { params: { seats: 2 } }),
  c('sofa-3', '3-Sitzer-Sofa', 'Sofas', 'sofa', 220, 95, 85, '#7d8a99', 'Stoff', { params: { seats: 3 } }),
  c('sofa-3-low', '3-Sitzer flach (Dachschräge)', 'Sofas', 'sofa', 210, 95, 72, '#a39486', 'Cord', { params: { seats: 3 } }),
  c('sofa-bed', 'Schlafsofa (Gäste)', 'Sofas', 'sofa', 190, 95, 85, '#9aa3a8', 'Stoff', { params: { seats: 2, sleeper: true } }),
  // Ecksofas
  c('corner-260', 'Ecksofa 260 × 160', 'Ecksofas', 'cornerSofa', 260, 160, 85, '#80868f', 'Stoff', { params: { chaise: 'right', chaiseDepth: 160, seatDepth: 95 } }),
  c('corner-280', 'Ecksofa 280 × 200', 'Ecksofas', 'cornerSofa', 280, 200, 82, '#9b8b7a', 'Stoff', { params: { chaise: 'left', chaiseDepth: 200, seatDepth: 95 } }),
  c('corner-220', 'Ecksofa 220 × 170 (passt ins Wohnzimmer)', 'Ecksofas', 'cornerSofa', 220, 170, 80, '#7f8790', 'Stoff', { params: { chaise: 'right', chaiseDepth: 170, seatDepth: 95 } }),
  c('corner-230-low', 'Ecksofa kompakt 230 × 150', 'Ecksofas', 'cornerSofa', 230, 150, 75, '#7f8f86', 'Stoff', { params: { chaise: 'right', chaiseDepth: 150, seatDepth: 90 } }),
  c('corner-180-140', 'Mini-Ecksofa 180 × 140', 'Ecksofas', 'cornerSofa', 180, 140, 78, '#8a8f96', 'Stoff', { params: { chaise: 'right', chaiseDepth: 140, seatDepth: 82 } }),
  c('corner-200-140', 'Ecksofa klein 200 × 140', 'Ecksofas', 'cornerSofa', 200, 140, 80, '#6f7780', 'Stoff', { params: { chaise: 'right', chaiseDepth: 140, seatDepth: 85 } }),
  c('corner-210-150', 'Ecksofa mit Recamiere 210 × 150', 'Ecksofas', 'cornerSofa', 210, 150, 82, '#9a958c', 'Cord', { params: { chaise: 'left', chaiseDepth: 150, seatDepth: 88 } }),
  c('corner-210-low', 'Ecksofa flach 210 × 155 (Dachschräge)', 'Ecksofas', 'cornerSofa', 210, 155, 70, '#7d8a99', 'Stoff', { params: { chaise: 'right', chaiseDepth: 155, seatDepth: 88 } }),
  c('corner-200-200', 'L-Ecksofa 200 × 200 (zwei Schenkel)', 'Ecksofas', 'cornerSofa', 200, 200, 80, '#5e646c', 'Stoff', { params: { chaise: 'right', chaiseDepth: 200, seatDepth: 85 } }),
  c('corner-240-160', 'Ecksofa 240 × 160', 'Ecksofas', 'cornerSofa', 240, 160, 82, '#80868f', 'Stoff', { params: { chaise: 'right', chaiseDepth: 160, seatDepth: 90 } }),
  c('corner-250-170-bed', 'Ecksofa mit Schlaffunktion 250 × 170', 'Ecksofas', 'cornerSofa', 250, 170, 85, '#7f8f86', 'Stoff', { params: { chaise: 'left', chaiseDepth: 170, seatDepth: 92, sleeper: true } }),
  // Sessel
  c('armchair', 'Sessel', 'Sessel', 'armchair', 80, 85, 90, '#b08d6e', 'Stoff'),
  c('armchair-lounge', 'Loungesessel', 'Sessel', 'armchair', 85, 90, 100, '#6f6a64', 'Leder'),
  c('armchair-small', 'Sessel klein (Cocktailsessel)', 'Sessel', 'armchair', 65, 70, 78, '#b5a48f', 'Stoff'),
  c('armchair-mini', 'Sessel mini 60 × 62', 'Sessel', 'armchair', 60, 62, 75, '#8c9a8f', 'Bouclé'),
  c('armchair-swivel', 'Drehsessel kompakt', 'Sessel', 'armchair', 72, 75, 85, '#7f8790', 'Stoff'),
  c('armchair-wing', 'Ohrensessel', 'Sessel', 'armchair', 76, 85, 105, '#6f7780', 'Stoff'),
  c('armchair-rattan', 'Rattansessel', 'Sessel', 'armchair', 70, 72, 80, '#c8a675', 'Rattan'),
  c('beanbag', 'Sitzsack / Bodensessel', 'Sessel', 'armchair', 75, 85, 65, '#9a958c', 'Stoff'),
  c('pouf', 'Pouf / Hocker', 'Sessel', 'roundTable', 50, 50, 42, '#c9b79c', 'Strick'),
  // Couchtische (Sofatische) & Beistelltische
  c('coffee-table', 'Couchtisch 110 × 60', 'Couchtische', 'diningTable', 110, 60, 40, '#cdb594', 'Eiche', { params: { chairs: 0 } }),
  c('coffee-120', 'Couchtisch groß 120 × 65', 'Couchtische', 'diningTable', 120, 65, 40, '#8b6f52', 'Nussbaum', { params: { chairs: 0 } }),
  c('coffee-lift', 'Couchtisch Lift 100 × 60 (auch zum Essen)', 'Couchtische', 'diningTable', 100, 60, 45, '#cdb594', 'Eiche', { params: { chairs: 0 } }),
  c('coffee-90', 'Couchtisch 90 × 55', 'Couchtische', 'diningTable', 90, 55, 42, '#cdb594', 'Eiche', { params: { chairs: 0 } }),
  c('coffee-round', 'Couchtisch rund Ø 80', 'Couchtische', 'roundTable', 80, 80, 40, '#cdb594', 'Eiche'),
  c('coffee-round-60', 'Couchtisch rund Ø 60', 'Couchtische', 'roundTable', 60, 60, 42, '#e6e1d8', 'Weiß lackiert'),
  c('side-table-45', 'Beistelltisch rund Ø 45', 'Couchtische', 'roundTable', 45, 45, 50, '#3b3f46', 'Metall'),
  c('side-table-sq', 'Beistelltisch 40 × 40', 'Couchtische', 'diningTable', 40, 40, 55, '#cdb594', 'Eiche', { params: { chairs: 0 } }),
  // Betten
  c('bed-180', 'Doppelbett 180 × 200', 'Betten', 'bed', 190, 210, 95, '#d8d2c8', 'Holz', { params: { mattressWidth: 180, mattressLength: 200, headboard: 6 } }),
  c('bed-160-slim', 'Bett 160 × 200 schmaler Rahmen (164 × 206)', 'Betten', 'bed', 164, 206, 90, '#d8d2c8', 'Holz', { params: { mattressWidth: 160, mattressLength: 200, headboard: 3 } }),
  c('bed-160', 'Doppelbett 160 × 200', 'Betten', 'bed', 170, 210, 95, '#d8d2c8', 'Holz', { params: { mattressWidth: 160, mattressLength: 200, headboard: 6 } }),
  c('bed-140', 'Bett 140 × 200', 'Betten', 'bed', 150, 210, 90, '#d8d2c8', 'Holz', { params: { mattressWidth: 140, mattressLength: 200, headboard: 6 } }),
  c('bed-90', 'Einzelbett 90 × 200', 'Betten', 'bed', 98, 208, 85, '#d8d2c8', 'Holz', { params: { mattressWidth: 90, mattressLength: 200, headboard: 5 } }),
  c('bed-futon', 'Futonbett flach 180 × 200', 'Betten', 'bed', 190, 205, 40, '#c8b9a6', 'Holz', { params: { mattressWidth: 180, mattressLength: 200, headboard: 0 } }),
  // Kleiderschränke
  c('wardrobe-200', 'Kleiderschrank 200 × 60', 'Kleiderschränke', 'wardrobe', 200, 60, 220, '#ece8e1', 'Holzwerkstoff', { params: { doors: 4 } }),
  c('wardrobe-150', 'Kleiderschrank 150 × 60', 'Kleiderschränke', 'wardrobe', 150, 60, 200, '#ece8e1', 'Holzwerkstoff', { params: { doors: 3 } }),
  c('wardrobe-80', 'Kleiderschrank 80 × 58', 'Kleiderschränke', 'wardrobe', 80, 58, 200, '#ece8e1', 'Holzwerkstoff', { params: { doors: 2 } }),
  c('wardrobe-100', 'Kleiderschrank 100 × 58', 'Kleiderschränke', 'wardrobe', 100, 58, 200, '#ece8e1', 'Holzwerkstoff', { params: { doors: 2 } }),
  c('wardrobe-knee', 'Kniestockschrank 120 × 50', 'Kleiderschränke', 'wardrobe', 120, 50, 90, '#ece8e1', 'Holzwerkstoff', { params: { doors: 2 } }),
  c('wardrobe-slope', 'Schrank niedrig 200 × 60 × 140', 'Kleiderschränke', 'wardrobe', 200, 60, 140, '#ece8e1', 'Holzwerkstoff', { params: { doors: 4 } }),
  // Kommoden
  c('dresser-120', 'Kommode 120 × 45', 'Kommoden', 'dresser', 120, 45, 80, '#d7c6ae', 'Eiche', { params: { drawers: 3 } }),
  c('dresser-80', 'Kommode 80 × 40', 'Kommoden', 'dresser', 80, 40, 90, '#d7c6ae', 'Eiche', { params: { drawers: 4 } }),
  c('sideboard-180', 'Sideboard 180 × 45', 'Kommoden', 'dresser', 180, 45, 75, '#b89b7a', 'Nussbaum', { params: { drawers: 4 } }),
  c('hall-wardrobe', 'Garderobenschrank 130 × 40', 'Kleiderschränke', 'wardrobe', 130, 40, 200, '#ece8e1', 'Holzwerkstoff', { params: { doors: 3 } }),
  c('espresso-station', 'Kaffeestation (Siebträger + Mühle) 80 × 40', 'Kommoden', 'dresser', 80, 40, 90, '#b89b7a', 'Nussbaum', { params: { drawers: 2 } }),
  c('shoe-cabinet', 'Schuhschrank 80 × 30', 'Kommoden', 'dresser', 80, 30, 100, '#ece8e1', 'Holzwerkstoff', { params: { drawers: 2 } }),
  // Nachttische
  c('nightstand', 'Nachttisch 45 × 40', 'Nachttische', 'nightstand', 45, 40, 55, '#d7c6ae', 'Eiche'),
  c('nightstand-small', 'Nachttisch schmal 35 × 30', 'Nachttische', 'nightstand', 35, 30, 45, '#d7c6ae', 'Eiche'),
  // Schreibtische
  c('desk-140', 'Schreibtisch 140 × 70', 'Schreibtische', 'desk', 140, 70, 75, '#e6dccd', 'Eiche', { params: { monitor: true } }),
  c('desk-160', 'Schreibtisch 160 × 80 (höhenverstellbar)', 'Schreibtische', 'desk', 160, 80, 75, '#e8e8e6', 'Melamin', { params: { monitor: true } }),
  c('desk-120', 'Schreibtisch 120 × 60', 'Schreibtische', 'desk', 120, 60, 75, '#e6dccd', 'Eiche', { params: { monitor: false } }),
  c('desk-gaming', 'Gaming-Tisch 180 × 80', 'Schreibtische', 'desk', 180, 80, 75, '#3b3f45', 'Stahl/Holz', { params: { monitor: true, dual: true } }),
  // Bürostühle
  c('office-chair', 'Bürostuhl', 'Bürostühle', 'officeChair', 65, 65, 120, '#3c4047', 'Netzstoff'),
  c('gaming-chair', 'Gaming-Stuhl', 'Bürostühle', 'officeChair', 70, 70, 135, '#2d2f33', 'Kunstleder'),
  // Fernseher
  c('tv-55', 'Fernseher 55″', 'Fernseher', 'tv', 123, 25, 77, '#1d1f22', 'Kunststoff', { z: 50, params: { stand: true } }),
  c('tv-58', 'Fernseher 58″ (max. für die Wand neben der Balkontür)', 'Fernseher', 'tv', 129, 25, 83, '#1d1f22', 'Kunststoff', { z: 48, params: { stand: true } }),
  c('tv-75', 'Fernseher 75″ (168 × 97 cm Bild)', 'Fernseher', 'tv', 168, 35, 104, '#1d1f22', 'Kunststoff', { z: 40, params: { stand: true } }),
  c('tv-65', 'Fernseher 65″', 'Fernseher', 'tv', 145, 27, 90, '#1d1f22', 'Kunststoff', { z: 50, params: { stand: true } }),
  c('tv-48', 'Fernseher 48″', 'Fernseher', 'tv', 107, 23, 68, '#1d1f22', 'Kunststoff', { z: 50, params: { stand: true } }),
  c('projector-screen', 'Beamer-Leinwand 200 cm', 'Fernseher', 'tv', 210, 10, 10, '#d8d8d8', 'Gewebe', { z: 190, params: { stand: false } }),
  // TV-Lowboards
  c('lowboard-180-low', 'TV-Lowboard flach 180 × 40 × 40', 'TV-Lowboards', 'lowboard', 180, 40, 40, '#c2a888', 'Eiche', { params: { doors: 3 } }),
  c('lowboard-160', 'TV-Lowboard 160 × 40', 'TV-Lowboards', 'lowboard', 160, 40, 50, '#c2a888', 'Eiche', { params: { doors: 3 } }),
  c('lowboard-200', 'TV-Lowboard 200 × 42', 'TV-Lowboards', 'lowboard', 200, 42, 45, '#3e3a36', 'Nussbaum dunkel', { params: { doors: 4 } }),
  c('lowboard-120', 'TV-Lowboard 120 × 38', 'TV-Lowboards', 'lowboard', 120, 38, 48, '#ece8e1', 'Holzwerkstoff', { params: { doors: 2 } }),
  // Esstische
  c('dining-120', 'Esstisch 120 × 80', 'Esstische', 'diningTable', 120, 80, 75, '#d6c2a3', 'Eiche', { params: { chairs: 0 } }),
  c('dining-160', 'Esstisch 160 × 90', 'Esstische', 'diningTable', 160, 90, 75, '#c8ae8a', 'Eiche', { params: { chairs: 0 } }),
  c('dining-round-80', 'Esstisch rund Ø 80 (2–3 Personen)', 'Esstische', 'roundTable', 80, 80, 75, '#d6c2a3', 'Eiche'),
  c('dining-round-100', 'Esstisch rund Ø 100', 'Esstische', 'roundTable', 100, 100, 75, '#d6c2a3', 'Eiche'),
  c('bistro-70', 'Bistrotisch 70 × 70', 'Esstische', 'diningTable', 70, 70, 75, '#e8e4dc', 'Holz', { params: { chairs: 0 } }),
  // Stühle
  c('chair', 'Stuhl', 'Stühle', 'chair', 45, 52, 82, '#9c8b75', 'Holz'),
  c('chair-upholstered', 'Polsterstuhl', 'Stühle', 'chair', 50, 56, 85, '#8b9490', 'Stoff'),
  c('stool', 'Hocker', 'Stühle', 'roundTable', 38, 38, 45, '#9c8b75', 'Holz'),
  // Regale
  c('shelf-kallax-4x4', 'Regal 147 × 39 (4 × 4)', 'Regale', 'shelf', 147, 39, 147, '#f1efea', 'Holzwerkstoff', { params: { columns: 4 } }),
  c('shelf-kallax-2x4', 'Regal 77 × 39 (2 × 4)', 'Regale', 'shelf', 77, 39, 147, '#f1efea', 'Holzwerkstoff', { params: { columns: 2 } }),
  c('shelf-140x35', 'Regal 140 × 35', 'Regale', 'shelf', 140, 35, 180, '#e9e2d6', 'Holz', { params: { columns: 4 } }),
  c('shelf-low', 'Regal niedrig 147 × 39 × 77', 'Regale', 'shelf', 147, 39, 77, '#f1efea', 'Holzwerkstoff', { params: { columns: 4 } }),
  c('bookcase', 'Bücherregal 80 × 28 × 202', 'Regale', 'shelf', 80, 28, 202, '#e9e2d6', 'Holz', { params: { columns: 2 } }),
  c('wall-shelf', 'Wandregal 100 × 25 (hängend)', 'Regale', 'shelf', 100, 25, 30, '#d6c2a3', 'Eiche', { z: 140, params: { columns: 1 } }),
  // Teppiche
  c('rug-200x300', 'Teppich 200 × 300', 'Teppiche', 'rug', 300, 200, 1, '#d9cfc0', 'Wolle'),
  c('rug-160x230', 'Teppich 160 × 230', 'Teppiche', 'rug', 230, 160, 1, '#cfd6d1', 'Wolle'),
  c('rug-runner', 'Läufer 80 × 250', 'Teppiche', 'rug', 250, 80, 1, '#c9b8a5', 'Baumwolle'),
  c('rug-round', 'Teppich rund Ø 160', 'Teppiche', 'roundRug', 160, 160, 1, '#d8cbb8', 'Jute'),
  // Pflanzen
  c('plant-large', 'Zimmerpflanze groß', 'Pflanzen', 'plant', 60, 60, 160, '#5f8f63', 'Pflanze'),
  c('plant-medium', 'Zimmerpflanze mittel', 'Pflanzen', 'plant', 40, 40, 90, '#6a9a6e', 'Pflanze'),
  c('plant-small', 'Pflanze klein', 'Pflanzen', 'plant', 25, 25, 40, '#76a679', 'Pflanze'),
  // Lampen
  c('floor-lamp', 'Stehlampe', 'Lampen', 'floorLamp', 35, 35, 160, '#e2c78a', 'Metall'),
  c('arc-lamp', 'Bogenlampe', 'Lampen', 'floorLamp', 40, 40, 200, '#c9c9c9', 'Metall'),
  c('reading-lamp', 'Leselampe', 'Lampen', 'floorLamp', 28, 28, 140, '#2f3236', 'Metall'),
  // Balkonmöbel
  c('balcony-table', 'Balkontisch 70 × 70', 'Balkonmöbel', 'balconyTable', 70, 70, 74, '#9aa4ab', 'Metall'),
  c('balcony-chair', 'Balkonstuhl', 'Balkonmöbel', 'chair', 48, 55, 85, '#9aa4ab', 'Metall'),
  c('balcony-bench', 'Balkonbank 120 × 50', 'Balkonmöbel', 'sofa', 120, 55, 80, '#b39b7d', 'Akazie', { params: { seats: 2 } }),
  c('lounger', 'Liege 190 × 65', 'Balkonmöbel', 'lounger', 65, 190, 35, '#c4b59f', 'Akazie'),
  c('planter', 'Pflanzkasten 80 × 30', 'Balkonmöbel', 'shelf', 80, 30, 60, '#7a8a6b', 'Kunststoff', { params: { columns: 1 } }),
  // Kratzbäume
  c('cat-tree-large', 'Kratzbaum groß', 'Kratzbäume', 'catTree', 60, 50, 170, '#c7b199', 'Sisal/Plüsch'),
  c('cat-tree-small', 'Kratzbaum klein', 'Kratzbäume', 'catTree', 45, 45, 90, '#c7b199', 'Sisal/Plüsch'),
  c('cat-tree-ceiling', 'Kratzbaum deckenhoch', 'Kratzbäume', 'catTree', 50, 50, 245, '#b9a184', 'Sisal/Plüsch'),
  // Katzenmöbel
  c('litter-box', 'Katzenklo (Haube)', 'Katzenmöbel', 'litterBox', 55, 45, 45, '#b7c3c0', 'Kunststoff'),
  c('litter-cabinet', 'Katzenklo-Schrank', 'Katzenmöbel', 'dresser', 90, 50, 70, '#ece8e1', 'Holzwerkstoff', { params: { drawers: 1 } }),
  c('cat-bed', 'Katzenbett', 'Katzenmöbel', 'catBed', 50, 50, 15, '#d7c0a8', 'Filz'),
  c('cat-shelf', 'Katzen-Wandpfad (Stufe)', 'Katzenmöbel', 'catShelf', 40, 25, 3, '#c49a6c', 'Holz', { z: 120 }),
  c('cat-feeding', 'Futterstation', 'Katzenmöbel', 'box', 45, 30, 12, '#cfd8d4', 'Keramik'),
  // Musikstudio
  c('studio-desk', 'Studiotisch 160 × 80', 'Musikstudio', 'studioDesk', 160, 80, 85, '#3a3c40', 'Holz/Stahl'),
  c('keyboard-88', 'Keyboard / E-Piano 88', 'Musikstudio', 'keyboard', 135, 35, 80, '#202124', 'Kunststoff'),
  c('keyboard-61', 'Masterkeyboard 61', 'Musikstudio', 'keyboard', 100, 30, 80, '#202124', 'Kunststoff', { params: { keys: 61 } }),
  c('monitor-speaker', 'Studiomonitor (Ständer)', 'Musikstudio', 'speaker', 25, 30, 130, '#24262a', 'Holz'),
  c('guitar-stand', 'Gitarre mit Ständer', 'Musikstudio', 'guitar', 40, 45, 105, '#a0522d', 'Holz'),
  c('rack-19', '19″-Rack 55 × 50', 'Musikstudio', 'box', 55, 50, 90, '#2a2c30', 'Metall'),
  c('edrums', 'E-Drum-Set', 'Musikstudio', 'box', 140, 120, 130, '#3c3f45', 'Metall'),
  c('vocal-booth', 'Mikrofonständer + Reflexionsfilter', 'Musikstudio', 'floorLamp', 60, 60, 170, '#55595f', 'Metall'),
];

export function catalogById(id: string, custom: CatalogEntry[] = []): CatalogEntry | undefined {
  return CATALOG.find((e) => e.id === id) ?? custom.find((e) => e.id === id);
}
