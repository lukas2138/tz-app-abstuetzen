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
