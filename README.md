# Wohnungsplaner – Dachgeschosswohnung

Persönlicher, maßstabsgetreuer 2D-Wohnungsplaner als Web-App (PWA). Optimiert für das iPhone (Safari, Homescreen), funktioniert ebenso auf dem MacBook. Kein Konto, kein Backend, keine kostenpflichtigen Dienste.

> **Geometrie:** Rekonstruiert aus dem maßstäblichen Originalplan (perspektivkorrigiert), dem Exposé und den Fotos der Dachgeschosswohnung (≈ 51 m² + Balkon). Beschriftete Originalmaße sind als `plan`, abgeleitete als `estimated` markiert und in der App korrigierbar. Details und Nachmess-Liste: [docs/ANNAHMEN.md](docs/ANNAHMEN.md).

## Zwei Oberflächen, eine Adresse

| Gerät | Oberfläche |
|---|---|
| **iPhone** (oder schmales Fenster) | Verspielte Pastell-App: runde Karten, Emoji-Navigation, federnde Animationen, Sprechblasen-Hinweise direkt am Möbel („🏠 Achtung Dachschräge! Nur 135 cm Platz …“, „✨ Passt!“), Kurzeinführung beim ersten Start, Installationshinweis |
| **Computer** (ab 1024 px Breite) | Nüchterne CAD-Ansicht: Lineale in Metern, Fadenkreuz, Statusleiste mit Koordinaten, Maßstab ≈ 1:x, Schalter für Raster/Fang/Maße/Schrägen, technische Hinweis-Labels |

Beide nutzen dieselben Projektdaten (JSON-Export/Import zum Übertragen).

## 3D-Ansicht

Schalter **2D | 3D** (Computer: oben in der Leiste, iPhone: 🧊 in der Navigation). Die 3D-Ansicht wird aus **denselben Projektdaten** gebaut wie der Grundriss – Änderungen in 2D sind sofort in 3D sichtbar und umgekehrt.

- Wände mit Fenster- und Türöffnungen (Brüstung, Sturz, Glas, geöffnete Türblätter); Wände unter Schrägen werden oben schräg abgeschnitten
- Dachschrägen als geneigte Flächen (Kniestock → volle Raumhöhe), Dachfenster, Decke ein/aus, „Wände halbhoch“
- Alle Möbel und Einbauten (Küche, Bad, Heizkörper) maßstabsgetreu aus Breite/Tiefe/Höhe; problematische Möbel leuchten rot/orange
- Möbel in 3D antippen und auf dem Boden verschieben (inkl. Einrasten und Prüfung)
- Kamera: Übersicht, von oben und **Rundgang** in Ich-Perspektive (iPhone: Joystick + Wischen, Mac: WASD/Pfeiltasten + Maus) mit Kollision an Wänden und Möbeln; unter Schrägen duckt sich die Kamera („Kopf einziehen!“)
- **Sonnenverlauf:** Datum + Uhrzeit (deutsche Zeit) einstellbar, ▶ spielt den Tag ab. Sonnenstand für Stuttgart-Rohr, Nordrichtung aus dem Originalplan (160°). Sonne scheint mit Schatten durch Fenster/Balkontür; exakte Verschattung per Strahlverfolgung (Bäume, Nachbarhäuser, Dach, Balkongeländer/-dach, Laibung) mit Prozentangabe je Raum, sichtbare Lichtkegel, Sonnenflecken mit indirektem Licht; Auf-/Untergang; nachts warmes Innenlicht
- **🧟 Zombie-Modus** (Chip in der 3D-Ansicht): Ego-Shooter in der eigenen Wohnung mit der aktiven Variante. Grundriss doppelt so groß (Höhen gleich), Zombies kommen über den Balkon und durch die Wohnungstür, Wellen mit steigender Schwierigkeit (normale, schnelle, große Zombies), Münzen für Abschüsse/Kopftreffer/Wellen, Shop zwischen den Wellen (Schrotflinte, Sturmgewehr, Munition, Verbandskasten, Schutzweste), Highscore. PC: WASD/Maus (Pointer-Lock), iPhone: Joystick + Wischen + Feuerknopf. Während des Spiels ist der Planer komplett ausgehängt (eigenes, schlankes Modul ohne Schatten/Effekte), Geräusche werden live erzeugt.
- **Grafik-Stufen** (Chip „Grafik“): Schnell (Standard: flüssig und klar), Schön (Glühen, Filmkurve), Ultra (zusätzlich Umgebungsverdeckung, feinste Schatten)
- **Umgebung** (stilisiert): Himmel passend zur Tageszeit, Park mit Bäumen vor dem Südbalkon, Nachbarhäuser mit Ziegeldach, eigene Dachflächen vor den Gauben
- **Materialien nach den Exposé-Fotos:** helles Eichen-Laminat, Fliesen in Bad/Küche, Sechseck-Fliesen und Holz-Sichtschutz auf dem Balkon, Holzdecke, weiße Fensterrahmen, Fußleisten
- Leistung: Wände und jedes Möbel als je eine zusammengefasste Geometrie, auf dem iPhone ohne Schatten und mit reduzierter Auflösung
- Three.js + React Three Fiber, wird erst beim ersten Öffnen nachgeladen (2D bleibt schnell)

**Native App?** Die Web-App lässt sich über Safari → Teilen → „Zum Home-Bildschirm“ wie eine App installieren (Vollbild, offline, eigenes Symbol). Eine App-Store-App wäre mit Capacitor möglich, braucht aber einen Mac mit Xcode und ein Apple-Entwicklerkonto (99 €/Jahr).

## Wohlfühl-Check (Bewertung)

Bewertet jede Variante mit 0–100 Punkten in acht Kategorien – mit verständlichen ✅/🟡/🔴-Befunden, die man antippen kann:

| Kategorie | Regeln (Auszug) |
|---|---|
| 🚶 Platz & Laufwege | Türen erreichbar, Hauptweg Tür → Balkon ≥ 90 cm, Bewegungsflächen, freie Bodenfläche je Raum |
| 🏠 Dachschrägen | keine Kollision, Schräge sinnvoll mit niedrigen Möbeln genutzt, unsichere Höhen |
| ☀️ Licht, Fenster & Heizung | Fenster/Balkontür/Heizkörper frei, Pflanzen, zusätzliche Lampe |
| 📺 Fernsehen | Sofa schaut auf den TV, Sitzabstand ↔ Bildgröße, Fenster seitlich statt gegenüber (Himmelsrichtung, Sonne) |
| 🛏️ Schlafen | Kopfteil an der Wand, Tür im Blick, keine „Sargposition“, Kopfende nicht unter der Schräge, Zugang |
| 💻 Arbeiten | Tageslicht seitlich, Tür im Blick (Kommandoposition), zwei Arbeitsplätze |
| ☯️ Wohlfühlen & Feng Shui | Sofa mit Rücken zur Wand und Blick zur Tür, Esstisch, freier Eingang, Teppich |
| 🧺 Alltag & Stauraum | Schrankfront für zwei, Kaffeestation, Gästebett, Balkon |

## Handy-Bedienung

- **Favoriten-Leiste unten:** antippen = an freier Stelle einfügen, nach oben auf den Plan ziehen = genau dort platzieren. Eigene Favoriten per ⭐ im Katalog („＋ Alle“); ohne Favoriten zeigt die Leiste zuletzt benutzte Möbel und Vorschläge.
- **Mülleimer statt Leiste:** Beim Ziehen eines Möbels wird die Leiste zum Papierkorb – dort loslassen = löschen (Rückgängig möglich).
- **Kompakte Möbel-Leiste:** Ein ausgewähltes Möbel zeigt nur eine schmale Werkzeugleiste (drehen, kopieren, sperren, löschen); „Details ›“ öffnet alles Weitere.
- **Lupe** über dem Finger beim Ziehen, **Zwei-Finger-Drehen** des ausgewählten Möbels (rastet bei 0/90/180/270° ein), **Haptik** beim Einrasten (Android; iPhone ab iOS 18 eingeschränkt).
- **Ein Menü (☰)** für Varianten, Auto-Einrichten, Vergleichen, Bewertung, Ansicht, Messen, Liste, Grundriss und Hilfe; 3D-Schalter oben rechts im Plan.

## Automatisch einrichten & Varianten vergleichen

- **✨ Automatisch einrichten** (Kopfleiste am Computer, „Varianten“ am iPhone): Raum wählen, Möbel abhaken, die umgestellt werden dürfen. Ein Web Worker probiert in ~4 s über tausend Anordnungen (Rücken an jeder Wand, frei im Raum, TV bleibt auf dem Lowboard, Stühle am Tisch) und bewertet jede mit Prüfung + Wohlfühl-Check. Die 3 besten Vorschläge lassen sich übernehmen (mit Rückgängig) oder als neue Variante speichern.
- **⚖️ Vergleichen:** zwei Varianten nebeneinander mit Plan, Punkten je Kategorie, Fehlern/Warnungen, freier Bodenfläche, Möbelanzahl und Kosten – das Bessere ist grün markiert.

## Funktionen

- Maßstabsgetreuer Grundriss (1 Einheit = 1 cm) mit Wänden, Wandstärken, Türen inkl. Aufschlag, Fenstern, Dachfenstern, Balkon, Treppenhaus, Einbauküche und Sanitär
- Dachschrägen mit Kniestock, Neigung, Raumhöhe und Ausdehnung; Schraffur < 1,50 m, Höhenlinien 1,50/1,80/2,00 m, Wohnfläche nach WoFlV
- Möbel verschieben (Finger/Maus), frei drehen (Griff, 5°/45°-Raster), Breite/Tiefe per Griff ziehen, duplizieren, löschen, sperren
- Einrasten an Wänden und Möbelkanten, optionales 5/10-cm-Raster, Live-Abstände zu Wänden und Nachbarmöbeln, Messwerkzeug mit Eckfang
- Pinch-Zoom und Verschieben ohne Gestenkonflikte (siehe „Touch-Konzept“)
- Rückgängig / Wiederholen (120 Schritte)
- Möbelbibliothek (21 Kategorien, ~85 Möbel, Draufsicht-Symbole) + eigene Möbel mit Produktmaßen
- Bewegungsflächen sinngemäß DIN 18011: vor Schränken (≥ 70, empf. 90 cm), Kommoden (≥ 60/80), Regalen (≥ 50/70), Schreibtischen (≥ 70/100), mindestens eine Bett-Längsseite ≥ 50 cm
- Kollisionsprüfung mit gedrehten Formen (SAT): Überschneidung, außerhalb/Treppenhaus, Wände, Türen, Balkontür, Fenster, Dachschrägen, Raumhöhe, enge Laufwege, Erreichbarkeit aller Türen (Rasteranalyse)
- Unsichere Höhen (Standardwert/unbekannt) und geschätzte Schrägenmaße werden ausdrücklich als unsicher gemeldet
- Vier geprüfte Einrichtungsvarianten, beliebig viele eigene Varianten (umbenennen, duplizieren, leeren)
- Automatische lokale Speicherung (IndexedDB), Export PNG/SVG/JSON/CSV, Import JSON
- Möbelliste nach Räumen mit Preisen und Gesamtkosten
- Grundriss nachträglich bearbeiten: Achs-Maßketten strecken, Räume (Eckpunkte), Wände, Öffnungen, Dachschrägen, Einbauten
- Light/Dark Mode, Vollbild/Fokusmodus, deutsche Oberfläche

## Schnellstart

```bash
npm install
npm run dev        # Entwicklungsserver auf http://localhost:5173 (auch im WLAN erreichbar)
npm test           # 89 automatisierte Tests (Geometrie, Prüfungen, Varianten, Store, Export)
npm run build      # Produktionsbuild nach dist/ (inkl. Service Worker + Manifest)
npm run preview    # Produktionsbuild lokal ansehen (Port 4173)
```

Voraussetzung: Node.js ≥ 20.

## Auf dem iPhone testen (vom MacBook aus)

**Variante A – im selben WLAN (am schnellsten):**

1. Auf dem Mac `npm run dev` starten. Vite zeigt eine Zeile wie `Network: http://192.168.178.23:5173/`.
2. Diese Adresse in Safari auf dem iPhone öffnen (iPhone und Mac im selben WLAN).
3. Falls nichts lädt: macOS-Firewall (Systemeinstellungen → Netzwerk → Firewall) erlaubt eingehende Verbindungen für `node`?

Hinweis: Über `http://<IP>` funktioniert der Editor vollständig, aber **Service Worker / „Zum Home-Bildschirm“ als echte PWA** benötigen HTTPS (Ausnahme: `localhost`). Für den PWA-Test Variante B oder C nutzen.

**Variante B – HTTPS-Tunnel (PWA-Test ohne Deployment):**

```bash
npm run build && npm run preview
# zweites Terminal, z. B. mit Cloudflare Tunnel (kostenlos, ohne Konto):
npx cloudflared tunnel --url http://localhost:4173
```
Die ausgegebene `https://….trycloudflare.com`-Adresse in Safari öffnen → Teilen → **Zum Home-Bildschirm**.

**Debugging:** iPhone per Kabel verbinden, auf dem iPhone *Einstellungen → Safari → Erweitert → Web-Inspektor* aktivieren, auf dem Mac in Safari *Entwickler → [iPhone] → Seite*.

## Dauerhaft über HTTPS bereitstellen

Die App ist rein statisch (`dist/`), relative Pfade (`base: './'`) – sie läuft auf jedem statischen Hoster, auch in Unterordnern:

| Anbieter | Vorgehen |
|---|---|
| **GitHub Pages** | Repo pushen → Settings → Pages → „GitHub Actions“ → Workflow mit `npm ci && npm run build`, Artefakt `dist` veröffentlichen. Adresse `https://<name>.github.io/<repo>/` |
| **Netlify** | „Add new site“ → Repo wählen → Build `npm run build`, Publish `dist` (oder `dist`-Ordner per Drag & Drop hochladen) |
| **Cloudflare Pages / Vercel** | Repo verbinden, Build `npm run build`, Output `dist` |

Danach die HTTPS-Adresse in Safari öffnen → Teilen → **Zum Home-Bildschirm**. Die App startet dann im Vollbild ohne Browserleiste und funktioniert offline. Daten bleiben lokal auf dem Gerät; zum Übertragen zwischen Mac und iPhone *Mehr → Projekt (JSON)* exportieren und auf dem anderen Gerät importieren.

## Touch-Konzept (Gestenkonflikte vermeiden)

| Geste | Wirkung |
|---|---|
| 1 Finger auf freier Fläche oder auf **nicht** ausgewähltem Möbel ziehen | Grundriss verschieben |
| Tippen auf Möbel / Raum / Wand / Tür | Auswählen (Eigenschaften-Panel öffnet sich) |
| 1 Finger auf **ausgewähltem** Möbel ziehen | Möbel verschieben |
| Langes Drücken (≈0,4 s) auf Möbel | auswählen und sofort verschieben |
| Runder Griff | drehen (Raster 5°, Magnet bei 45°) |
| Blaue Quadrate | Breite/Tiefe ändern |
| 2 Finger | Zoomen + Verschieben; ein laufendes Verschieben wird dabei abgebrochen und zurückgesetzt |

Alle Gesten laufen über eine eigene Pointer-Event-Zustandsmaschine (`src/editor/PlanCanvas.tsx`), Konva selbst hört nicht auf Events (`listening=false`). Dadurch gibt es keine konkurrierenden Drag-Handler.

## Technik & Bibliotheksbewertung

| Bereich | Wahl | Begründung |
|---|---|---|
| UI | React 19 + TypeScript | Standard, gute Typisierung, später React Three Fiber |
| Build | Vite 8 | schnell, PWA-Plugin |
| 2D | Konva 10 + react-konva 19 | Canvas-Rendering mit vielen Formen, flüssig auf iOS; Interaktion bewusst selbst implementiert (präziser als Konva-Drag bei Multi-Touch) |
| Zustand | Zustand 5 | minimal, außerhalb von React nutzbar (Gesten, Export), einfacher Undo-Verlauf über unveränderliche Snapshots |
| Styling | Tailwind CSS 3.4 | schnelles, konsistentes UI, Dark Mode per Klasse |
| Speicher | IndexedDB über `idb-keyval` | robust, größer als localStorage, asynchron |
| PWA | `vite-plugin-pwa` (Workbox) | Manifest + Service Worker, Offline |
| Tests | Vitest | gleiche Vite-Pipeline |
| 3D | Three.js 0.187 + React Three Fiber 9 + drei 10 | gleiche Projektdaten, lazy geladen |

Alle Bibliotheken sind miteinander kompatibel (react-konva 19 ↔ React 19, vite-plugin-pwa 2 ↔ Vite 8).

## Projektstruktur

```
src/
  data/apartment.json   Wohnungsgeometrie (editierbar, Herkunft jedes Maßes markiert)
  data/catalog.ts       Möbelbibliothek mit Standardmaßen
  data/variants.ts      4 Einrichtungsvorschläge
  model/types.ts        Datenmodell (2D + 3D)
  geometry/geom.ts      Vektoren, SAT, Polygone, Wände, Türen, Dachschrägen
  checks/validate.ts    Alle Prüfungen inkl. Laufweg-Rasteranalyse
  editor/               Konva-Zeichnung, Gesten, Einrasten, Abstände
  render/               Symbole (für Canvas + SVG), SVG/PNG-Export, Farben
  store/                Zustand-Store, Undo/Redo, IndexedDB
  ui/                   Panels, Bottom Sheet, Formulare, Hinweise
  view3d/               3D-Geometrie (Wände/Schrägen/Böden) und 3D-Möbel
tests/                  Vitest
scripts/                Übernahme der Geometrie aus dem Grundriss-Projekt
docs/                   Annahmen, Architektur/3D
```

Weitere Details: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md) · [docs/ANNAHMEN.md](docs/ANNAHMEN.md)
