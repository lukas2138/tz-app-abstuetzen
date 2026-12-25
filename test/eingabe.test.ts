// Vereinfachte Eingabe (Issue #8): Kurzmaske, Querschnitt-Auswahl und geführte Eingabe decken alle Felder ab.
import { describe, expect, it } from 'vitest';
import { SCHRITTE } from '../src/assistent';
import { ARTEN, FORMULARE, QUERSCHNITTE, WEITERE, qsOptionen, standardwerte } from '../src/formular';

describe('Vereinfachte Eingabe', () => {
  it.each(ARTEN.map((a) => a.id))('%s: geführte Eingabe enthält jedes Feld genau einmal', (art) => {
    const ids = FORMULARE[art].flatMap((g) => g.felder.map((f) => f.id));
    const schritte = SCHRITTE[art].flatMap((s) => s.felder);
    const felder = schritte.filter((x) => !x.startsWith('qs:'));
    expect([...felder].sort()).toEqual([...new Set(ids)].sort());
    expect(felder.length).toBe(new Set(felder).size);
    for (const q of schritte.filter((x) => x.startsWith('qs:'))) expect(QUERSCHNITTE[art].some((x) => `qs:${x.key}` === q)).toBe(true);
  });

  it.each(ARTEN.map((a) => a.id))('%s: „Weitere Angaben“ und Querschnitte verweisen auf vorhandene Felder', (art) => {
    const ids = new Set(FORMULARE[art].flatMap((g) => g.felder.map((f) => f.id)));
    expect(WEITERE[art].filter((x) => !ids.has(x))).toEqual([]);
    for (const q of QUERSCHNITTE[art]) expect(ids.has(q.b) && ids.has(q.h)).toBe(true);
  });

  it('Querschnitt-Auswahl enthält den Standardwert, Lagerhölzer und hält die Feldgrenzen ein', () => {
    const w = standardwerte('wand');
    const q = QUERSCHNITTE.wand[1]!; // Streichbalken 24/20, Dicke ≥ 8 cm
    const o = qsOptionen('wand', q, w, [[6, 26]]);
    expect(o.some((x) => x.b === 24 && x.h === 20)).toBe(true);
    expect(o.every((x) => x.h >= 8 && x.b >= 8)).toBe(true);
    const sp = qsOptionen('spreize', QUERSCHNITTE.spreize[2]!, standardwerte('spreize'), [[6, 26]]);
    expect(sp.find((x) => x.b === 26 && x.h === 6)?.lager).toBe(true);
  });
});
