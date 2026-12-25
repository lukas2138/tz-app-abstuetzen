# Regeln für Änderungen an tz-app-abstuetzen

## Anleitung immer mitpflegen (verbindlich, Issue #1)

`anleitung.html` beschreibt die Nutzung und alle Möglichkeiten der App. **Bei jeder Änderung** an Funktionen,
Bedienung, Knopf- oder Feldbeschriftungen, Abstützarten, Rechenansätzen, Ausgaben (Skizzen, Materialliste, Bohrungen,
Druck) oder Grenzen **wird `anleitung.html` im selben Commit angepasst**. Die Anleitung darf nie etwas beschreiben, das es
nicht (mehr) gibt, und muss jede neue Funktion enthalten. Danach `README.md` auf Stimmigkeit prüfen.
`test/anleitung.test.ts` prüft, dass jeder Knopf, jede Abstützart, jede Eingabegruppe und jedes Feld genannt wird.

Ausnahme: rein interne Änderungen ohne sichtbare Auswirkung (Refactoring, Tests, Build).

## Rechenwerte

- Keine Kennwerte, Beiwerte oder Formeln ohne belegte Quelle (Norm, Praxishandbuch, FEMA, Herstellerangabe).
  Quelle im Code-Kommentar und im Nachweis (`quelle`) angeben. Im Zweifel den ungünstigeren Wert.
- Jede Abstützung wird nach EC5 (Bemessungsniveau) UND gegen Handbuch-/Herstellerwerte (Gebrauchslast) nachgewiesen.

## Weitere Arbeitsweise

- Vom Nutzer im Chat genannte Issues als GitHub-Issue im Repo anlegen und mit `Fixes #n` im Commit schließen.
- Sprache in Oberfläche, Anleitung, Commits und Issues: Deutsch.
- `npm run build` (Typprüfung + Tests + Build) muss vor dem Push durchlaufen.
- Darstellung hell/dunkel über `src/thema.ts` (Schlüssel `tz-thema`; gilt je Adresse, also nur für diese App); Druck immer schwarz auf weiß.
- Verbindung zu einem Einsatztagebuch auf einem anderen Gerät (Issue #2): `src/kopplung.ts` (Technik, gleichlautend in
  tz-app-einsatztagebuch, tz-app-meldung, tz-app-einsatzauftrag, tz-app-atemschutzueberwachung und tz-app-abstuetzen, samt
  `test/kopplung.test.ts`) und `src/geraete.ts` (Bedienung, gleichlautend in den vier sendenden Apps). Änderungen überall
  nachziehen, sonst verstehen sich die Apps nicht mehr. `VITE_PEER_SERVER` muss in allen Apps gleich sein.
- Kopplung ohne Internet (Issue #3): `src/offline.ts` (Code und Leitung), `src/codeaustausch.ts` (QR-Code, Datei, Kamera, Handscanner),
  `src/qrleser.ts` und `test/offline.test.ts`, ebenfalls gleichlautend in allen fünf Apps. Ändert sich der Aufbau des Codes, die Ziffer im
  Kennzeichen (`TKA1`/`TKB1`) erhöhen. `public/sw.js` ist bis auf den Namen des Zwischenspeichers in allen fünf gleich; was die
  Übergabe braucht, muss ohne Netz verfügbar sein (nicht erst bei Bedarf laden).
- Übergabe ans Einsatztagebuch: `src/etb.ts` wie in tz-app-meldung, Nachricht `tz-abstuetzung` { pdf }, neuer Tab über
  `#abstuetzung-empfang`. Die PDF (`src/pdf.ts`) trägt die Eckdaten als `tz-abstuetzung.json`; das ETB liest sie in `src/abstuetzung.ts`.
  PDF und Bildschirm müssen dieselben Werte zeigen (gemeinsam in `src/darstellung.ts`).
  Die Eckdaten tragen optional `ausfuehrung` (Ausführungsstand aus `src/zusatz.ts`); das ETB liest es in `src/abstuetzung.ts`
  (tz-app-einsatztagebuch#28) – Feldnamen nur gemeinsam ändern.
  `src/pdfdaten.ts` gibt es gleichlautend in tz-app-meldung, tz-app-atemschutzueberwachung und tz-app-einsatztagebuch.
- Zusatzauswertungen (Issues #4–#6): Tragfähigkeit `src/bemessung/tragfaehigkeit.ts` (Last vollständig veränderlich, Ergebnis abrunden),
  Gewichte `src/gewicht.ts`, Schnittplan `src/schnitt.ts`, Varianten/Planstände/Ausführung `src/fuehrung.ts`, gemeinsam für Bildschirm und PDF
  in `src/zusatz.ts`. Bemessungsfunktionen liefern dafür `werte` und `baugruppen` (`src/bemessung/typen.ts`).
  Traglast je Einsatzkraft und Bestelllängen sind Einstellwerte, keine Normwerte – nie als solche ausgeben.
- Kurzmaske und geführte Eingabe (Issue #8): `WEITERE` (Felder unter „Weitere Angaben“), `QUERSCHNITTE` und `qsOptionen` in `src/formular.ts`,
  Schritte in `src/assistent.ts`. Neue Felder in `SCHRITTE` eintragen – `test/eingabe.test.ts` prüft, dass jedes Feld genau einmal vorkommt.
- Zuschnittkarten (Issue #9): Bemessungsfunktionen liefern `teile` (`Teilkarte` in `src/bemessung/typen.ts`) aus denselben Variablen wie
  `zuschnitt` und `bohrungen` – keine eigenen Maße erfinden; Angaben, die die Bemessung nicht macht (z. B. Schnittart), weglassen.
  Karten, Skizze und Rohholz in `src/zuschnittkarten.ts`, gemeinsam für Bildschirm und PDF über `Zusatz.karten`.
- EGS (Issue #11): Werte der Regelausführungen nach dem Ausbildungshandbuch EGS der THW-Leitung (09/2019) in `src/bemessung/egs.ts`.
  Nur Zahlenwerte mit Quelle übernehmen, keine Texte oder Bilder im Wortlaut (Veröffentlichung nur mit Genehmigung der THW-Leitung, Referat EA 3).
  Gewichte der EGS-Teile nur als Richtwerte (EGS-Handbuch 2005, herstellerabhängig, `EGS_GEWICHTE` in `src/gewicht.ts`).
- EGS-Wandabstützung und Schnellabstützung PKW (Issue #12): `src/bemessung/egswand.ts` (Abstützsystem `wandSystem` in der Strebstütze) und
  `src/bemessung/pkw.ts` (eigene Abstützart `pkw`). Teilelisten über mehr Scheiben sind aus der Regelausführung abgeleitet – als Richtwerte kennzeichnen.
- EGS-Skizzen (Issue #13): Teile in `src/bemessung/egsteile.ts` (`EgsZeichner`), je Abstützung Seiten-, Vorder- und Draufsicht. Nur Maße mit Quelle
  (Plettac-Broschüre 08/2022), alles andere schematisch mit `EGS_VERMERK`; keine Grafiken von Plettac oder THW übernehmen.
- Drei Ansichten (Issue #14): jede Abstützart liefert Seitenansicht, Vorderansicht und Draufsicht (Titel beginnen so), nur aus den Variablen der
  Bemessung. `test/bemessung.test.ts` prüft das.
- Spindelstütze TITAN HV (Issue #15): Tabellen in `src/bemessung/titanhv.ts` (Ischebeck-Broschüre 07/2013, Z-8.312-938; zulässige Lasten,
  nächsthöhere Auszugshöhe, Iflonscheibe ≤ 40 kN). System `titan` der Decke (`berechneTitanTurm` für Türme) und `titan` der schrägen Decke (lotrechte Methode).
  Plattengröße ist nicht belegt – Querdruck mit dem Maß „Stempel“ rechnen und darauf hinweisen.
- Detaillierte Skizzen (Issue #16): Bausteine in `src/bemessung/details.ts`, TITAN HV in `src/bemessung/titanzeichnung.ts` (Rohr/Platten schematisch,
  `TITAN_VERMERK`). Stil nach Praxishandbuch S. 40–60, aber eigene Zeichnungen – keine Abbildungen übernehmen.
- Weitere Bauformen (Issues #17, #18): einfache Strebstütze mit Erdwiderlager (`fuss: 'erde'` in `src/bemessung/strebe.ts`), verstärkte Spreize und
  klassisches Sprengwerk (`bauform`, `gestossen` in `src/bemessung/spreize.ts`), Fenster- und Türsicherung (`src/bemessung/oeffnung.ts`, konstruktiv,
  ohne Lastnachweis), Europaletten-Stapel, Sonderform und Überblattung (`src/bemessung/kreuzstapel.ts`), Einzelstütze (`einzel` in `src/bemessung/lotrecht.ts`).
- Holzlager/EGS-Lager als CSV (Issue #19): `src/csvlager.ts` (Einlesen, Speichern, Abgleich `egsAbgleich`, Tabelle `Zusatz.egs` für Bildschirm und PDF).
  Beispieldateien `public/beispiele/*.csv` müssen den Konstanten `BEISPIEL_*` entsprechen (`test/csvlager.test.ts`). Spaltenaufbau nur zusammen mit der
  Anleitung (Abschnitt „Aufbau der CSV-Dateien“) ändern.
- Lesbare Skizzentexte (Issue #20): `Skizze` in `src/bemessung/zeichnung.ts` setzt Texte erst in `svg()` – Maßzahlen neben der Maßlinie, Ausweichen vor
  Bauteilen, Linien und anderen Texten, weißer Rand. Beschriftungen mit Hinweislinie über `Skizze.hinweis` bzw. `beschriftung` (details.ts), nicht als
  Linie plus Text. Texte, die genau an ihrer Stelle bleiben müssen, mit `fest: true`. `test/zeichnung.test.ts`.
- Maße nur in cm (Issue #21): Eingabefelder, Ausgaben, Skizzen, Materialliste, Zuschnittkarten, PDF, Bestelllängen und CSV (`Laenge_cm`, `Laenge_m` wird
  noch erkannt). Ausgabe über `m()` in `src/bemessung/typen.ts` (liefert cm; `st` = frühere Nachkommastellen in m). Intern rechnen die Bemessungen in mm,
  Holzlager und Bestelllängen intern in m. Lasten behalten ihren Bezug auf m/m² (kN/m, kN/m², kNm/m). Früher in m gespeicherte Eingaben rechnet `laden()`
  in `src/main.ts` mit `FRUEHER_M` um – neue Längenfelder gleich in cm anlegen.
