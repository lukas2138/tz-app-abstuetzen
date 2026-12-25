# TZ-App Abstützungen

Web-App zur Berechnung von Abstützungen bei Gebäudeschäden – mit Lastermittlung, Nachweisen, maßstäblicher Montageskizze, Zuschnittmaßen und -winkeln, Bohrplan, Materialliste und Montageablauf. Läuft im Browser (auch offline als PWA), Eingaben bleiben lokal auf dem Gerät.

**Live:** https://abstuetzen.tz-lehrte.de/

Die ausführliche Bedienungsanleitung steht in der App unter **„Anleitung“** (auf dem Handy „?“) (`anleitung.html`). Im Kopf: **„← Alle Apps“** zur Startseite der TZ-Apps und **„Darstellung“** (Automatisch → Hell → Dunkel).

## Abstützarten

| Art | Inhalt |
|---|---|
| Decke lotrecht | Einzelstütze (lotrechte Stütze) oder Holzstützen/Schwelljoch, Schalungsstützen (EN 1065), EGS-Stütztürme (Regelausführungen nach Ausbildungshandbuch EGS 2019, 20 kN je Stiel), Spindelstützen ISCHEBECK TITAN HV (Einzelstütze, zusammengesetzt, 4-stieliger Turm nach Herstellertabelle Z-8.312-938) |
| Kreuzholzstapel | Cribbing 2×2 … 10×10, Schlankheit, solid plate; Sonderform, Überblattung; Stapel aus Europaletten (270 kN je Stapel) |
| Wand – Strebstütze | einfache Strebstütze mit Erdwiderlager, Strebstützbock 1- bis 3-fach, Klauenschnitt, Knaggen, Zangen, Verbolzung; EGS-Wandabstützung 400 × 200 cm und 200 × 100 cm (Plettac) mit Ballast und Verschiebesicherung |
| Spreize / Sprengwerk | Spreize, verstärkte Spreize, Sprengwerk (auch klassisch mit gestoßenem, gelaschtem Spreizbalken) |
| Schräge Decke | lotrechte und Rechtwinkelmethode; bei der lotrechten Methode Stempel wahlweise aus TITAN HV |
| PKW (EGS) | Schnellabstützung PKW nach Ausbildungshandbuch EGS 2019 (10 kN je Abstützung) |
| Fenster/Tür | Fenster- und Türsicherung mit Holzrahmen und Verkeilung (konstruktiv, ohne Lastnachweis – Handbuch nennt keine Lasten) |

Jede Abstützung hat drei Skizzen – Seitenansicht, Vorderansicht und Draufsicht – mit den Maßen der Bemessung, technisch detailliert nach dem Vorbild der Skizzen im Praxishandbuch S. 40–60 (eigene Zeichnungen; Bausteine wie Mauerwerk, Beton, Bolzen, Keilpaare, Lochband und Beschriftungen in `src/bemessung/details.ts`, Spindelstütze TITAN HV in `src/bemessung/titanzeichnung.ts`).

EGS-Skizzen zeigen die Systemteile (Stiele mit Lochscheiben, Riegel, Diagonalen, Gewindefußplatten, Adapter, Konsolen) in Seiten-, Vorder- und Draufsicht mit Positionsnummern der Materialliste – eigene Zeichnungen, Teile schematisch, Maße nach Plettac (`src/bemessung/egsteile.ts`).

## Eingabe

- **Kurzmaske** (Standard): nur die nötigen Angaben; Querschnitte als Auswahl (gängige Maße, Holzlager, „eigene Maße …“),
  Felder mit Standardwert unter „Weitere Angaben“ (zugeklappt, geltende und geänderte Werte sichtbar). `WEITERE`, `QUERSCHNITTE` in `src/formular.ts`.
- **Geführte Eingabe**: Assistent in Schritten mit einer Frage je Schritt, enthält alle Felder. `src/assistent.ts`.

## Planung und Einsatzführung

- **Berechnungsziel**: „Last bekannt – Abstützung bemessen“ oder „Last unbekannt – Tragfähigkeit ermitteln“ – bei festgelegtem Aufbau
  (Stützen je Joch, Stapelgröße, Böcke, Spreizen, Stempel) wird die größte Gebrauchslast gesucht, bei der alle Nachweise erfüllt sind
  (Last vollständig veränderlich, γ = 1,5; auf drei Stellen abgerundet). `src/bemessung/tragfaehigkeit.ts`, `src/rechnen.ts`.
- **Varianten und Variantenvergleich** je Abstützart, abweichende Werte hervorgehoben. `src/fuehrung.ts`.
- **Gewichte** in der Materialliste (ρ_mean nach DIN EN 338 / EN 14080, NKL 3 mit 10 kN/m³, Stahl 7850 kg/m³), **Vormontage** mit Trägern
  und Rundschlinge nach DIN EN 1492-2, **Holzlager** und **Schnittplan** (Best-Fit-Decreasing, Schnittfuge, Bestelllängen).
  `src/gewicht.ts`, `src/schnitt.ts`, `src/zusatz.ts`.
- **CSV-Import** für Holzlager und **EGS-Lager** (Bedarf/Bestand/fehlende Teile bei EGS-Abstützungen), Speichern als CSV, Beispieldateien in
  `public/beispiele/` (Aufbau in der Anleitung). `src/csvlager.ts`.
- **Zuschnittkarten** je Holzbauteil: maßstäbliche Skizze (Klaue/Gehrung, Winkel, Bohrungen, Anrisse), Maße, Sägeeinstellung, Bohrbild,
  Rohholz aus dem Schnittplan, Abhaken „zugeschnitten und gebohrt“; eigener Druck und eigener Abschnitt in der PDF. Werte aus `Ergebnis.teile`
  der Bemessung, aufbereitet in `src/zuschnittkarten.ts`.
- **Ausführung**: Gruppen, Status je Montageschritt, Materialbereitstellung, Hinweise für die Ablösung, Planstände mit Änderungsliste.
  Steht in PDF und ETB-Eintrag.

## Übergabe ans Einsatztagebuch

- **„→ An ETB übergeben“**: Montageplan als PDF mit Eckdaten (samt Ausführungsstand, falls erfasst) an die App „Einsatztagebuch“ auf demselben Gerät.
- **Verbindung zu einem anderen Gerät**: „⇆ Mit ETB verbinden“ koppelt die App über einen 6-stelligen Code mit dem Einsatztagebuch
  auf einem anderen PC (WebRTC über PeerJS, Internet nötig). „→ An ETB übergeben“ geht dann in dessen Posteingang.
  Ohne Internet, im selben WLAN: „Ohne Internet koppeln“ per QR-Code, Datei oder Handscanner in beide Richtungen.

Alle Maße (Eingaben, Ausgaben, Skizzen, Materialliste, PDF, CSV) stehen in cm; Lasten behalten ihren Bezug auf m bzw. m².
Berechnete Lasten stehen in kN-Einheiten mit dem Wert in t in Klammern (1 t ≙ 9,80665 kN, g_n nach DIN 1305; `inT`/`last` in
`src/bemessung/typen.ts`, aufnehmbare Lasten abgerundet).

## Rechengrundlagen

Jede Abstützung wird **doppelt** nachgewiesen; maßgebend ist der ungünstigere Wert:

1. **EC5** (DIN EN 1995-1-1 mit NA): Bemessungslast 1,35 g + 1,5 q gegen k_mod·f_k/γ_M (γ_M = 1,3). Knicken nach 6.3.2, Querdruck nach 6.1.5 (k_c,90 = 1,0), Druck schräg zur Faser Gl. 6.16, Biegung/Schub, Bolzen nach Johansen (Gl. 8.6/8.10) mit n_ef (Gl. 8.34). Kennwerte DIN EN 338:2016 / EN 14080.
2. **Praxishandbuch** (F. Blockhaus, *Praxishandbuch Abstütztechnik*): Gebrauchslast g + q gegen die zulässigen Tabellenwerte (Stützen, Kreuzholzstapel, Doppelschwelljoch, Sprengwerk, Strebstützbock-Abstände, Zangenabstand); NKL 3 → Tabellenwerte × 2/3. Zwischen Tabellenhöhen wird nicht interpoliert, sondern die nächstgrößere Höhe verwendet.

Lasten: Wichten nach Handbuch (Beton/Mauerwerk 25 kN/m³), Schutt 18,9 kN/m³ (FEMA SOG), Nutzlasten DIN EN 1991-1-1/NA bzw. FEMA (Rettungskräfte 0,72 kN/m²), Wind DIN EN 1991-1-4/NA Tab. NA.B.3 (Binnenland), c_p,net 1,6 (Gebäudewand: Bereich A c_pe,1 −1,4 + c_pi +0,2) bzw. 3,4 (freistehende Wand). Wandabstützung: starre Wand, Drehung um den Fußpunkt, Mindesthorizontallast 2 % (10 % bei Nachbeben, FEMA).

Die Tests (`npm test`) prüfen u. a. Handrechnungen, die Kraftzerlegung nach Handbuch S. 84 und gleichen die EC5-Knickformel gegen die gesamte Stützentabelle des Handbuchs ab.

## Grenzen

Hilfsmittel für die Einsatzplanung – ersetzt nicht Baufachberater oder Statiker. Nicht erfasst: Tragfähigkeit der geschädigten Bauteile selbst, Verankerung im Mauerwerk/Beton (nur Holzseite der Bolzen nachgewiesen), Bodenkennwerte (Eingabe), Küsten-/Höhenlagen beim Wind, Gebäude > 2500 cm.

## Entwicklung

```bash
npm ci
npm run dev     # Entwicklungsserver
npm run build   # Typprüfung + Tests + Build nach dist/
```

Regeln für Änderungen (u. a. Anleitung immer mitpflegen): `CLAUDE.md`.

Veröffentlichung über GitHub Actions (`.github/workflows/pages.yml`) bei jedem Push auf `main`.

Kontakt: webmaster@tz-lehrte.de
