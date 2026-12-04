/**
 * Datenmodell des Wohnungsplaners.
 *
 * Koordinatensystem (einheitlich, metrisch, Einheit = Zentimeter):
 *  - x: nach rechts (Draufsicht)
 *  - y: nach unten (Draufsicht, wie im Grundriss gelesen)
 *  - z: nach oben (Höhe über Fertigfußboden der Wohnung)
 *  - Drehwinkel in Grad, im Uhrzeigersinn in der Draufsicht (= um die z-Achse)
 *
 * Abbildung auf Three.js (später): position = (x/100, z/100, y/100) in Metern,
 * rotation.y = -rotation * PI / 180.
 */

export interface Vec2 {
  x: number;
  y: number;
}

/** Herkunft eines Maßes. */
export type MeasureSource = 'plan' | 'estimated' | 'measured';

export interface Wall {
  id: string;
  /** Anfangs- und Endpunkt der Wandachse (Mittellinie). */
  a: Vec2;
  b: Vec2;
  thickness: number;
  /** Wandhöhe (bei Außenwänden unter Dachschrägen = Kniestockhöhe). */
  height: number;
  kind: 'exterior' | 'interior' | 'loadBearing' | 'railing';
  source: MeasureSource;
  note?: string;
}

export type OpeningKind = 'door' | 'entranceDoor' | 'window' | 'balconyDoor' | 'roofWindow' | 'passage';

export interface Opening {
  id: string;
  wallId: string;
  kind: OpeningKind;
  /** Abstand der Öffnungsmitte vom Wandanfang (wall.a), entlang der Wandachse. */
  offset: number;
  width: number;
  height: number;
  /** Brüstungshöhe (0 bei Türen). */
  sill: number;
  /** Seite, zu der die Tür aufschlägt: +1 = Richtung der Normalen (-dy, dx) der Wand a→b, -1 = Gegenrichtung. */
  swingSide: 1 | -1;
  /** Bandseite: 'start' = Scharnier zum Wandanfang hin, 'end' = zum Wandende hin. */
  hinge: 'start' | 'end';
  /** Raum-IDs auf beiden Seiten (informativ). */
  rooms?: string[];
  source: MeasureSource;
  note?: string;
}

export type RoomType =
  | 'living'
  | 'bedroom'
  | 'office'
  | 'kitchen'
  | 'bath'
  | 'wc'
  | 'hall'
  | 'balcony'
  | 'stairwell';

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  /** Lichte Raumkontur (Innenkante der Wände), im Uhrzeigersinn oder gegen. */
  polygon: Vec2[];
  floorZ: number;
  /** Lichte Raumhöhe außerhalb der Dachschräge. */
  ceilingHeight: number;
  /** Möbel dürfen hier stehen (Treppenhaus = false). */
  furnishable: boolean;
  source: MeasureSource;
  note?: string;
}

/**
 * Dachschräge. Die Traufseite wird durch eine Linie (Innenkante Kniestock) beschrieben.
 * Die Decke steigt von kneeHeight an der Linie mit pitchDeg an, bis roomHeight erreicht ist.
 * extent = horizontale Ausdehnung der Schräge = (roomHeight - kneeHeight) / tan(pitch).
 */
export interface RoofSlope {
  id: string;
  name: string;
  roomIds: string[];
  line: { a: Vec2; b: Vec2 };
  /** Richtung in den Raum: +1 = Normale (-dy, dx) der Linie a→b, -1 = Gegenrichtung. */
  inwardSide: 1 | -1;
  kneeHeight: number;
  pitchDeg: number;
  roomHeight: number;
  extent: number;
  source: MeasureSource;
  note?: string;
}

/** Feste Einbauten (Küche, Sanitär, Treppe). Gleiche Geometrie wie Möbel. */
export interface Fixture {
  id: string;
  name: string;
  symbol: SymbolKind;
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotation: number;
  color: string;
  material: string;
  roomId: string;
  /** Kollisionsrelevant (Treppe z.B. nicht, sie liegt im Treppenhaus). */
  solid: boolean;
  source: MeasureSource;
}

/** Maßkette: Koordinatenfolge entlang einer Achse, gezeichnet auf Höhe pos (cm). */
export interface DimensionLine {
  id: string;
  axis: 'x' | 'y';
  pos: number;
  values: number[];
  source: MeasureSource;
  note?: string;
}

export interface Apartment {
  schema: 'wohnplaner.apartment';
  version: number;
  /** Stand der mitgelieferten Geometrie; höhere Nummer = neuere Messdaten. */
  revision?: number;
  name: string;
  unit: 'cm';
  /** Hinweise zur Herkunft der Geometrie. */
  notes: string[];
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  slopes: RoofSlope[];
  fixtures: Fixture[];
  /** Maßketten aus dem Originalplan (optional; sonst aus Wandachsen abgeleitet). */
  dimensionLines?: DimensionLine[];
  /** Richtung Norden in Grad (0 = Plan-oben, im Uhrzeigersinn). */
  northDeg?: number;
}

export type SymbolKind =
  | 'sofa'
  | 'cornerSofa'
  | 'armchair'
  | 'bed'
  | 'wardrobe'
  | 'dresser'
  | 'nightstand'
  | 'desk'
  | 'officeChair'
  | 'tv'
  | 'lowboard'
  | 'diningTable'
  | 'roundTable'
  | 'chair'
  | 'shelf'
  | 'rug'
  | 'roundRug'
  | 'plant'
  | 'floorLamp'
  | 'balconyTable'
  | 'lounger'
  | 'catTree'
  | 'catBed'
  | 'litterBox'
  | 'catShelf'
  | 'keyboard'
  | 'studioDesk'
  | 'speaker'
  | 'guitar'
  | 'box'
  // Einbauten
  | 'kitchenRun'
  | 'sink'
  | 'stove'
  | 'fridge'
  | 'toilet'
  | 'washbasin'
  | 'shower'
  | 'bathtub'
  | 'washer'
  | 'wallCabinet'
  | 'radiator'
  | 'stairs';

export type HeightSource = 'measured' | 'default' | 'unknown';

export interface FurnitureItem {
  id: string;
  catalogId: string;
  name: string;
  category: string;
  symbol: SymbolKind;
  /** Mittelpunkt der Grundfläche. */
  x: number;
  y: number;
  /** Unterkante über Fußboden (z.B. Wandregal, Fernseher auf Lowboard). */
  z: number;
  width: number;
  depth: number;
  height: number;
  heightSource: HeightSource;
  rotation: number;
  color: string;
  material: string;
  price?: number;
  /** Automatisch ermittelt, gespeichert für 3D/Listen. */
  roomId?: string;
  /** Zusätzliche Parameter, z.B. Bett-Liegefläche oder Ecksofa-Seite. */
  params?: Record<string, number | string | boolean>;
  locked?: boolean;
}

export interface Layout {
  id: string;
  name: string;
  description?: string;
  items: FurnitureItem[];
  createdAt: number;
  updatedAt: number;
}

export interface ProjectSettings {
  /** Mindestbreite von Laufwegen in cm. */
  minWalkway: number;
  /** Ab dieser Deckenhöhe gilt Stehhöhe als uneingeschränkt. */
  standingHeight: number;
}

export interface Project {
  schema: 'wohnplaner.project';
  version: number;
  apartment: Apartment;
  layouts: Layout[];
  activeLayoutId: string;
  customCatalog: CatalogEntry[];
  settings: ProjectSettings;
}

export interface CatalogEntry {
  id: string;
  name: string;
  category: string;
  symbol: SymbolKind;
  width: number;
  depth: number;
  height: number;
  color: string;
  material: string;
  z?: number;
  price?: number;
  params?: Record<string, number | string | boolean>;
  /** true, wenn die Höhe Teil eines echten Produktmaßes ist. */
  heightMeasured?: boolean;
  custom?: boolean;
}

/** Kategorien der Bibliothek (Reihenfolge = Anzeige). */
export const CATEGORIES = [
  'Sofas',
  'Ecksofas',
  'Sessel',
  'Couchtische',
  'Betten',
  'Kleiderschränke',
  'Kommoden',
  'Nachttische',
  'Schreibtische',
  'Bürostühle',
  'Fernseher',
  'TV-Lowboards',
  'Esstische',
  'Stühle',
  'Regale',
  'Teppiche',
  'Pflanzen',
  'Lampen',
  'Balkonmöbel',
  'Kratzbäume',
  'Katzenmöbel',
  'Musikstudio',
  'Eigene Möbel',
] as const;
