import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BEISPIEL_EGSLAGER, BEISPIEL_HOLZLAGER, EGS_TEILE, csvZeilen, egsAbgleich, egsLagerAusCsv, egsLagerZuCsv, holzlagerAusCsv, holzlagerZuCsv } from '../src/csvlager';
import { standardwerte } from '../src/formular';
import { rechne } from '../src/rechnen';
import { zusatzBerechnen } from '../src/zusatz';
import { STANDARD_EINSTELLUNGEN } from '../src/schnitt';

const datei = (n: string): string => readFileSync(resolve(import.meta.dirname, '..', 'public', 'beispiele', n), 'utf8');

describe('Holzlager und EGS-Lager aus CSV (Issue #19)', () => {
  it('Beispieldateien in public/beispiele entsprechen den eingebauten Beispielen', () => {
    expect(datei('holzlager-beispiel.csv')).toBe(BEISPIEL_HOLZLAGER);
    expect(datei('egs-lager-beispiel.csv')).toBe(BEISPIEL_EGSLAGER);
  });

  it('Beispiel Holzlager wird vollständig eingelesen (Dezimalkomma)', () => {
    const r = holzlagerAusCsv(BEISPIEL_HOLZLAGER);
    expect(r.meldungen).toEqual([]);
    expect(r.eintraege).toHaveLength(5);
    expect(r.eintraege[2]).toMatchObject({ b: 14, h: 16, laenge: 4.5, anzahl: 4, bemerkung: 'Unterzug' });
    expect(r.eintraege[4]).toMatchObject({ b: 4.5, h: 24 });
  });

  it('Beispiel EGS-Lager: nur bekannte Teile', () => {
    const r = egsLagerAusCsv(BEISPIEL_EGSLAGER);
    expect(r.meldungen).toEqual([]);
    expect(r.eintraege.map((e) => e.teil).every((t) => EGS_TEILE.includes(t))).toBe(true);
  });

  it('Trennzeichen, Anführungszeichen, BOM, Spaltenreihenfolge und Umlaute im Kopf', () => {
    expect(csvZeilen('\uFEFFa,b\r\n"x,""y""",2\r\n')).toEqual([['a', 'b'], ['x,"y"', '2']]);
    const r = holzlagerAusCsv('Anzahl\tLänge [m]\tHöhe [cm]\tBreite [cm]\n3\t4.0\t12\t10\n'); // alte Datei mit Länge in m
    expect(r.eintraege[0]).toMatchObject({ b: 10, h: 12, laenge: 4, anzahl: 3, bemerkung: '' });
  });

  it('Fehlerhafte Zeilen werden gemeldet und übersprungen', () => {
    const r = holzlagerAusCsv('Breite_cm;Hoehe_cm;Laenge_cm;Anzahl\n10;10;400;2\nx;10;400;2\n10;10;400;1,5\n');
    expect(r.eintraege[0]!.laenge).toBe(4);
    expect(r.eintraege).toHaveLength(1);
    expect(r.meldungen).toHaveLength(2);
    expect(holzlagerAusCsv('a;b\n1;2').meldungen[0]).toContain('Spaltenköpfe');
    const e = egsLagerAusCsv('Teil;Anzahl\nRiegel 100;4\nriegel 100;2\nUnbekannt;1\n');
    expect(e.eintraege[0]!.anzahl).toBe(6);
    expect(e.meldungen.some((m) => m.includes('Unbekannt'))).toBe(true);
  });

  it('Speichern und wieder Einlesen ergibt dieselben Werte', () => {
    const h = holzlagerAusCsv(BEISPIEL_HOLZLAGER).eintraege;
    expect(holzlagerAusCsv(holzlagerZuCsv(h)).eintraege.map(({ id: _, ...x }) => x)).toEqual(h.map(({ id: _, ...x }) => x));
    const g = egsLagerAusCsv(BEISPIEL_EGSLAGER).eintraege;
    expect(egsLagerAusCsv(egsLagerZuCsv(g)).eintraege.map(({ id: _, ...x }) => x)).toEqual(g.map(({ id: _, ...x }) => x));
  });

  it('Abgleich Bedarf/Bestand bei EGS-Stütztürmen, auch im Zusatz für Bildschirm und PDF', () => {
    const e = rechne('decke', { ...standardwerte('decke'), system: 'egs' } as never).ergebnis;
    const lagerteile = egsLagerAusCsv(BEISPIEL_EGSLAGER).eintraege;
    const ab = egsAbgleich(e.material, lagerteile)!;
    const stiel = ab.zeilen.find((z) => z.teil === 'Vertikalstiel 200')!;
    expect(stiel.bestand).toBe(16);
    expect(stiel.fehlt).toBe(Math.max(0, stiel.bedarf - 16));
    const z = zusatzBerechnen(e, 'C24', 2, [], STANDARD_EINSTELLUNGEN, lagerteile);
    expect(z.egs?.titel).toBe('EGS-Lager: Bedarf und Bestand');
    expect(egsAbgleich(e.material, [])).toBeNull();
    expect(zusatzBerechnen(rechne('kreuz', standardwerte('kreuz')).ergebnis, 'C24', 2, [], STANDARD_EINSTELLUNGEN, lagerteile).egs).toBeNull();
  });
});
