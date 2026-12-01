# Architektur und Vorbereitung auf 3D

## Datenfluss

```
apartment.json ─┐
catalog.ts ─────┼─► Project (Zustand-Store) ──► validate() ──► Markierungen / Meldungen
variants.ts ────┘        │   ▲                     
                         │   └── Undo/Redo (unveränderliche Snapshots)
                         ├──► Konva-Ebenen (2D-Editor)
                         ├──► exportSvg() ──► SVG / PNG
                         ├──► IndexedDB (Autosave, 400 ms)
                         └──► (später) React Three Fiber
```

Alle Darstellungen sind reine Funktionen der Projektdaten. Die Zeichensymbole (`render/symbols.ts`) sind neutrale Primitive und werden sowohl vom Canvas als auch vom SVG-Export verwendet.

## Projektformat (`wohnplaner.project`, Version 1)

```ts
Project {
  apartment: { walls[], openings[], rooms[], slopes[], fixtures[], notes[] }
  layouts:   [{ id, name, items: FurnitureItem[] }]
  activeLayoutId, customCatalog[], settings { minWalkway, standingHeight }
}
FurnitureItem { x, y, z, width, depth, height, heightSource, rotation, color, material, roomId, price?, params? }
```

Jedes Objekt (Möbel und Einbau) hat bereits **x/y/z, Breite/Tiefe/Höhe, Drehwinkel, Material, Farbe und Raumzugehörigkeit**.

## 3D-Abbildung (für die spätere Three.js-Ansicht)

| 2D-Daten | Three.js |
|---|---|
| Punkt (x, y) cm, Höhe z | `position.set(x/100, z/100, y/100)` (Meter, y-oben) |
| `rotation` (Grad, Uhrzeigersinn in Draufsicht) | `rotation.y = -rotation * Math.PI / 180` |
| Möbel `width × depth × height` | `BoxGeometry(width/100, height/100, depth/100)` bzw. GLTF-Modell skaliert, Ursprung in Bodenmitte (`y += height/200`) |
| Wand `a → b`, `thickness`, `height` | Extrusion des Wandpolygons (`wallSegmentPolygon`) um `height`; Öffnungen als Aussparungen (`offset`, `width`, `sill`, `height`) |
| Kniestockwand + `RoofSlope` | Dachfläche als geneigte Ebene von Höhe `kneeHeight` an der Linie bis `roomHeight` im Abstand `extent`; Decke darüber waagerecht |
| Dachfenster | Rechteck in der Dachebene ab Unterkante `sill`, Länge `height` entlang der Schräge |
| Raum `polygon` | `ShapeGeometry` für Boden (y = floorZ) und Decke |

Vorgesehene Struktur: `src/view3d/Scene3D.tsx` (React Three Fiber, `@react-three/drei` für Kamera/Orbit). Beide Ansichten lesen denselben Store; Auswahl (`selection`) und Änderungen sind automatisch synchron. Die 3D-Ansicht kann per `React.lazy` nachgeladen werden, damit der 2D-Editor schlank bleibt.

## Prüfungen (`checks/validate.ts`)

| Prüfung | Verfahren |
|---|---|
| Überschneidung | Separating-Axis-Theorem auf gedrehten Polygonen (Ecksofa = 2 konvexe Teile, runde Möbel = 16-Eck) + Höhenüberlappung (z-Bereich). Stühle unter Tischen und Teppiche sind erlaubt. |
| Wand | SAT gegen massive Wandabschnitte (Öffnungen ausgespart) |
| Außerhalb / Treppenhaus | Rasterabtastung (10 cm) der Grundfläche gegen Raumpolygone |
| Türen / Balkontür | Schwenkbereich (Viertelkreis) + Durchgangszonen beidseitig |
| Fenster | Zone vor dem Fenster, nur wenn Möbel über die Brüstung ragt |
| Dachschräge | Deckenhöhe an jedem Eckpunkt (linear → Minimum an den Ecken) vs. `z + height` |
| Unsicherheit | Standard-/unbekannte Höhen und geschätzte Schrägen → Hinweis/Warnung |
| Laufwege | (a) gegenüberliegende Kanten mit 25 cm < Spalt < Mindestbreite, beidseitig offen, nicht durch Wand getrennt; (b) Rasteranalyse 5 cm mit Abstandstransformation: jede Tür muss von der Wohnungstür aus mit ≥ (Mindestbreite − 10 cm) erreichbar sein |

Während des Ziehens läuft die schnelle Prüfung, nach dem Loslassen zusätzlich die Erreichbarkeitsanalyse.
