# Annahmen und fehlende Maße

## Quellen

| Quelle | Verwendung |
|---|---|
| Originalplan (schräg fotografiert, maßstäblich) | **Maßgeblich.** Beschriftete Maße direkt übernommen, übrige per perspektivkorrigierter Pixelmessung (± 5–10 cm) |
| Exposé-Grundriss (nicht maßstäblich) | Nur Topologie: Lage von Räumen, Türen, Treppe, Küche, Sanitär |
| Exposé-Fotos | Dachschrägen, Kniestock, Fenster- und Türlagen, Einbauküche, Bad |
| `grundriss-projekt/src/gen.py` | Vorhandene Auswertung des Plans (Wände, Fenster, Türen, Räume, Schrägen in m), 1:1 nach `src/data/apartment.json` übertragen (`scripts/convert_grundriss.py`) |

Jedes Element in `apartment.json` hat `source`: `plan` = beschriftetes Originalmaß, `estimated` = gemessen/abgeleitet, `measured` = von dir nachgemessen.

## Koordinatensystem

- Zentimeter. x nach rechts, y nach unten, z nach oben. **Plan-oben = Süden** (Südbalkon), Norden zeigt nach unten (≈ 161°).
- x = 0: linke Traufe des Hauptteils, x = 800: rechte Traufe. y = 0: Außenkante Balkon, y = 600: Wohnzimmer-Innenkante zum Flur, y = 1400: untere Traufe.
- Wände: Achse `a → b` + `thickness` (aus den Wandrechtecken des Plans abgeleitet).

## Gesicherte Maße (beschriftet im Originalplan)

| Maß | Wert |
|---|---|
| Hauptteil | 8,00 × 8,00 m |
| Quer (unten) | 1,30 Abseite · 0,10 Kniestockwand · 5,20 Wohnraum · 0,10 · 1,30 Abseite = 8,00 |
| Oben | 3,61 · 0,30 · 3,70 · 0,24 = 7,85 ✔ |
| Rechts | 1,00 · 1,00 · 0,24 · 3,76 (Teilsumme 5,00 ✔) · 8,00 |
| Wohnzimmer innen | 3,70 × 3,76 m (13,91 m²), Wände 0,30 links / 0,24 rechts / 0,24 zum Balkon |
| Balkon | 3,00 × 2,00 m (1,00 überdacht + 1,00 auskragend) |

Die Konsistenz dieser Ketten und ihre Übereinstimmung mit der Geometrie werden in `tests/apartment.test.ts` automatisch geprüft. Außerdem: jede Raumkante liegt exakt auf einer Wandfläche, Räume überschneiden sich nicht, alle Öffnungen liegen in ihrer Wand.

## Abgeleitete Maße (geschätzt, ± 5–10 cm)

| Raum | Breite | Tiefe | Fläche |
|---|---|---|---|
| Schlafzimmer | 2,96 (Gaube) / 2,56 (Giebelteil) – **Versprung laut Originalplan** | 3,55 (2,20 + 1,35) | 9,97 m² |
| Arbeitszimmer | 3,20 (Gaube) / 2,50 (Giebelteil) – **Versprung laut Originalplan** | 3,70 (1,78 + 1,92) | 10,50 m² |
| Küche | 2,44 oben / 1,97 | 2,33 | 4,92 m² |
| Bad | 2,31 | 1,24 | 2,86 m² |
| WC | 1,57 | 0,80 | 1,26 m² |
| Flur | 1,77 (oben) | ≈ 3,5 | 7,35 m² |

Grundfläche ohne Balkon ≈ 50,8 m²; die App berechnet zusätzlich die Wohnfläche nach WoFlV unter den Schrägen.

## Dachschrägen

| Raum | Kniestock | Volle Höhe nach | Raumhöhe | Neigung (abgeleitet) | Quelle |
|---|---|---|---|---|---|
| Wohnzimmer (linke Wand hinter der Couch) | ≈ 1,48 m | 0,59 m | ≈ 2,32 m | ≈ 55° | Fotos + Normmaße (Tür 1,97, Balkontür 2,135) |
| Schlafzimmer (außen, Giebelseite, y 12,15–13,50) | ≈ 0,50 m | **1,00 m** (pessimistisch) | 2,32 m | ≈ 61° | Fotos |
| Arbeitszimmer (außen, Giebelseite, y 11,70–13,50) | ≈ 0,50 m | **1,00 m** (pessimistisch) | 2,32 m | ≈ 61° | Fotos |
| Bad (Wannenseite) | ≈ 0,50 m (angenommen) | ≈ 0,90 m | 2,32 m | – | Annahme |

Die Schrägen von Schlaf- und Arbeitszimmer betreffen nur den Teil außerhalb der Gauben.

## Weitere Annahmen

- Raumhöhe überall 2,32 m (im Wohnzimmer aus Fotos ermittelt, für andere Räume übernommen).
- **Grundregel: Bei Unsicherheit immer die kleinere Zahl (pessimistisch planen).**
- Fensterbrüstungen 0,90 m (Küche 1,00, WC 1,20), Sturz 2,135 m; Festverglasung neben der Balkontür bodentief.
- **Heizkörper Wohnzimmer** (Angabe Bewohner) unter dem Fenster: so lang wie das Fenster ≈ 2,00 m, ragt ≥ 30 cm aus der Wand (angesetzt **35 cm**), ≈ 60 cm hoch (angesetzt **65 cm**). Davor ≥ 15 cm frei – an der Fensterwand passt kein Tisch, stattdessen ein Lift-Couchtisch. Weitere Heizkörper (unter den Schrägen in Schlafen/Büro) sind noch nicht eingezeichnet.
- Türbreiten = Rohbaumaße aus dem Plan (Wohnzimmer 0,885; sonst 0,62–0,80 aus Pixelmessung).
- Einbauküche: eine Zeile 2,44 × 0,60 an der Bad-Wand (Spüle, Kochfeld), Oberschränke 1,74 m (Unterkante 1,45). Kein Hochschrank modelliert. Platz für Siebträger + Mühle (≈ 0,60 m Arbeitsfläche) noch offen.
- Treppe vereinfacht als gerader Lauf dargestellt (im Original gewendelt); das Treppenhaus ist nicht möblierbar.
- Abseiten hinter den Kniestockwänden sind nicht als Raum modelliert.

## Ausrichtung, Sonne und Umgebung

- **Norden** laut Nordpfeil im Originalplan: 160° im Uhrzeigersinn von Plan-oben (im Foto nachgemessen). Balkon = Süden, Wohnzimmerfenster = Westen, Küche/Schlafzimmer = Osten.
- Sonnenstand: Stadtteil Stuttgart-Rohr (≈ 48,71° N, 9,10° O), astronomische Näherung (± 0,5°), Zeit immer deutsche Zeit inkl. Sommerzeit.
- **Umgebung in 3D ist stilisiert, nicht vermessen:** Wohnungsboden ≈ 6 m über Gelände angenommen, Park mit Bäumen vor dem Südbalkon, Nachbarhaus östlich (wie auf den Balkonfotos), weitere Häuser als Platzhalter. Verschattung durch echte Nachbargebäude/Bäume kann abweichen. Parkbäume 5,5–10 m hoch, ab ca. 14 m Abstand zum Balkon (Kronen etwa auf Höhe des Dachgeschosses).
- Sonneneinfall wird je Fenster per Strahlverfolgung berechnet (5 Messpunkte pro Glasfläche): verdeckt durch Bäume (Laub lässt ca. 25 % durch), Nachbarhäuser, eigenes Dach/Gauben, Balkongeländer (Holz-Sichtschutz), Balkondach und Fensterlaibung. Lichtkegel enden am ersten Hindernis im Raum (Boden, Wand, Möbel).
- Materialien nach den Exposé-Fotos: helles Eichen-Laminat, weiße Wände, Fliesen in Bad/WC/Küche, Balkon mit Sechseck-Fliesen, Holz-Sichtschutz und Holzdecke.

## Nachmessen (Priorität)

1. Balkontür-Anlage: Plan 1,51 vs. Foto ≈ 1,76 (aktuell 1,76 = 0,82 fest + 0,94 Flügel).
1. Versprung in Schlaf-/Arbeitszimmer (laut Plan 0,40 / 0,70 m, bei y 12,15 / 11,58): Lage der Ecke nachmessen (± 10 cm).
1. Heizkörper Wohnzimmer genau messen (Tiefe ab Wand, Höhe); weitere Heizkörper in allen Räumen.
2. Wohnzimmer: Ecke → Flurtür 2,32 (± 5 cm).
3. Kniestockhöhe und Schrägentiefe in Schlafzimmer, Arbeitszimmer und Bad.
4. Raumtiefen Schlafzimmer und Arbeitszimmer.
5. Brüstungshöhen aller Fenster, Raumhöhe in Schlaf-/Arbeitszimmer.
6. Küche: Länge der beiden Zeilen, Lage von Spüle/Kochfeld, ggf. Hochschrank.

## Echte Maße übertragen

- **App → Mehr → Grundriss bearbeiten → Maßketten:** Abschnitt antippen, Maß eingeben. Alles ab dieser Kante (Wände, Räume, Öffnungen, Einbauten, Dachschrägen, Möbel aller Varianten, Maßketten) wandert mit. Entspricht der Abschnitt genau einer Wanddicke, wird die Wand dicker oder dünner.
- **Einzeln:** Räume (Eckpunkte), Wände, Türen/Fenster, Dachschrägen, Einbauten – Herkunft danach auf „Gemessen“ setzen.
- **Direkt:** `src/data/apartment.json` bearbeiten.

## Möbelhöhen

Bibliotheksmöbel haben typische Standardhöhen (`heightSource: "default"`). Unter Schrägen gilt: Reserve < 10 cm oder unbekannte Höhe → Warnung, sonst Hinweis. Eine eingetragene Höhe gilt als gemessen.
