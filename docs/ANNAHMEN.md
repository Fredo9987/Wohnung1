# Annahmen und fehlende Maße

## Ausgangslage

Im Projektordner lagen beim Erstellen **keine Dateien** vor (kein bemaßter Originalgrundriss, kein Exposé-Grundriss, keine Fotos). Eine Analyse der Pläne und Fotos war daher nicht möglich. Damit die App sofort vollständig nutzbar ist, wurde eine **plausible Platzhalter-Wohnung** modelliert, die alle geforderten Räume und Besonderheiten enthält:

- Wohnzimmer mit Dachschräge an der linken (westlichen) Wand, Balkon am Nordgiebel
- Schlafzimmer und Arbeitszimmer mit Dachschräge an der äußeren (östlichen) Seite, Schlafzimmer mit Nische unter der Schräge
- Küche mit Einbauküche (L-Form + Kühl-Hochschrank), Bad mit Wanne, Waschtisch, Waschmaschine, separates WC
- L-förmiger Flur, Treppenhaus mit Eingang

**Jedes** Element in `src/data/apartment.json` trägt `"source": "estimated"`. In der App erscheint deshalb oben links der Hinweis „Maße geschätzt“, und die Dachschrägen-Prüfungen weisen auf die Unsicherheit hin.

## Koordinatensystem

- Einheit: Zentimeter. Ursprung: Achsschnittpunkt der Außenwände im Nordwesten.
- x nach Osten (rechts), y nach Süden (unten), z nach oben (über Fertigfußboden).
- Wände: Achse (Mittellinie) `a → b` + `thickness`. Räume: lichte Innenkontur.
- Öffnungen: `offset` = Abstand der Öffnungsmitte vom Wandanfang `a`. `swingSide` +1 = Normale (−dy, dx) der Wand.
- Dachschrägen: Kniestock-Linie (Innenkante) + `inwardSide`, `kneeHeight`, `pitchDeg`, `roomHeight`, `extent` (= (Raumhöhe − Kniestock) / tan(Neigung), wird beim Ändern konsistent gehalten).

## Platzhalter-Maße (geschätzt)

| Element | Wert | Bemerkung |
|---|---|---|
| Achsmaß gesamt | 1200 × 1000 cm | außen 1230 × 1030 cm |
| Wandachsen x | 0 · 480 · 640 · 820 · 1006 · 1200 | Maßkette oben |
| Wandachsen y | 0 · 306 · 460 · 600 · 620 · 1000 | Maßkette links |
| Außenwände | 30 cm | Giebel 260 cm, Kniestock 100 cm hoch |
| Tragende Wände | 24 cm | Mittelwand x = 480, Wand Wohnen/Treppenhaus |
| Innenwände | 11,5 cm | |
| Raumhöhe | 250 cm | |
| Kniestock | 100 cm | beide Traufseiten |
| Dachneigung | 45° | → Schrägenausdehnung 150 cm |
| Innentüren | 88,5 × 201 cm (WC 76, Bad 80) | Wohnungstür 101 cm |
| Fenster | 100–110 × 120–130 cm, Brüstung 90–100 cm | Bad 60 × 90, Brüstung 140 |
| Dachfenster | 78 × 140 cm, Unterkante 100 cm | |
| Balkon | 400 × 165 cm | Geländer 100 cm |

Lichte Raummaße (aus den Achsen abgeleitet): Wohnzimmer 4,53 × 5,93 m (26,9 m²), Küche 3,22 × 2,85 m, WC 1,69 × 1,43 m, Bad 1,69 × 3,79 m, Schlafzimmer 3,59 × 4,39 m + Nische 1,73 × 1,40 m, Arbeitszimmer 3,59 × 3,79 m, Flur 14,3 m², Treppenhaus 4,53 × 3,53 m.

## Mathematische Konsistenz

Automatisch geprüft in `tests/apartment.test.ts`:

- Jede Raumkante liegt exakt auf einer Wandfläche (Achse ± halbe Wanddicke).
- Räume überschneiden sich nicht.
- Achs-Maßketten summieren sich zum Gesamtachsmaß (1200 / 1000 cm), Außenmaße = Achsmaß + Außenwanddicke.
- Alle Öffnungen liegen innerhalb ihrer Wand.
- Schrägenausdehnung passt zu Kniestock, Neigung und Raumhöhe.

## Was du nachmessen / aus dem Originalgrundriss übernehmen solltest

Priorität 1 (beeinflusst Platzierung stark):
1. Alle Achs- bzw. lichten Raummaße (Maßketten des Originalplans).
2. Kniestockhöhe und Lage der Kniestockwand in Wohn-, Schlaf- und Arbeitszimmer.
3. Höhe, ab der die Decke waagerecht wird (Raumhöhe / Kehlbalkenlage) bzw. Dachneigung.
4. Lage und Breite aller Türen inkl. Aufschlagrichtung, Balkontür.

Priorität 2:
5. Fensterbreiten, Brüstungshöhen, Dachfensterlage.
6. Wandstärken (tragend / nichttragend).
7. Lage und Maße von Einbauküche, Wanne/Dusche, WC, Waschtisch, Waschmaschinenplatz.
8. Nischen, Vorsprünge, Schornstein, Steigschächte (bisher nicht modelliert).

## So überträgst du die echten Maße

- **Schnell und konsistent:** App → Mehr → Grundriss bearbeiten → *Maßketten*: Achsabschnitt antippen, echtes Maß eingeben. Der Grundriss wird an dieser Wandachse gestreckt; Räume, Wände, Öffnungen, Einbauten und Möbel aller Varianten wandern mit.
- **Fein:** Räume (Eckpunkte), Wände, Türen/Fenster, Dachschrägen und Einbauten einzeln bearbeiten und die Herkunft auf „Grundriss“ oder „Gemessen“ setzen.
- **Direkt:** `src/data/apartment.json` bearbeiten (oder in der App *Nur Grundriss (JSON)* exportieren, ändern, wieder importieren).

Sobald du mir den Originalgrundriss und die Fotos bereitstellst, kann die Geometrie anhand der echten Maße rekonstruiert werden.

## Möbelhöhen

Bibliotheksmöbel haben typische Standardhöhen (`heightSource: "default"`). Die Dachschrägen-Prüfung behandelt diese nicht als gesichert: Reserve < 10 cm oder unbekannte Höhe → Warnung, sonst Hinweis. Sobald du eine Höhe einträgst, gilt sie als gemessen.
