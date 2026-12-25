import { describe, expect, it } from 'vitest';
import { einzelgewicht, gewichte, baugruppenGewichte, rundschlinge, NASS_KG_M3 } from '../src/gewicht';
import { STANDARD_EINSTELLUNGEN, schnittplaene, qsSchluessel, schnittZusammenfassung } from '../src/schnitt';
import { rechne } from '../src/rechnen';
import { standardwerte } from '../src/formular';
import type { Position } from '../src/bemessung/typen';

const pos = (p: Partial<Position>): Position => ({ pos: 'X', bezeichnung: 'Holz', querschnitt: '10/10 cm', laenge: 1000, anzahl: 1, ...p });

describe('Gewichte (Issue #5)', () => {
  it('Kantholz 10/10, 100 cm, C24 trocken: 0,01 m³ × 420 kg/m³ = 4,2 kg', () => {
    expect(einzelgewicht(pos({}), 420)).toBeCloseTo(4.2, 6);
  });
  it('Gewindestange M20, 50 cm, 2 Scheiben 60×60×6: Stahl 7850 kg/m³', () => {
    const p = pos({ querschnitt: 'M20', laenge: 500, bezeichnung: 'Gewindestange M20, 2 Scheiben ≥ 60×60×6 mm, 2 Muttern' });
    const erwartet = (Math.PI * 0.02 ** 2 / 4 * 0.5 + 2 * 0.06 * 0.06 * 0.006) * 7850;
    expect(einzelgewicht(p, 420)).toBeCloseTo(erwartet, 6);
  });
  it('nasses Holz: 10 kN/m³ ≙ 1019 kg/m³', () => {
    expect(NASS_KG_M3).toBeCloseTo(1019.4, 1);
  });
  it('Stückgut ohne Länge wird nicht geschätzt', () => {
    expect(einzelgewicht(pos({ laenge: 0, querschnitt: '–' }), 420)).toBeNull();
  });
  it('Rundschlinge: 1200 kg direkt → grün, 900 kg Schnürgang → grün (violett 800 kg)', () => {
    expect(rundschlinge(1200, 1)?.farbe).toBe('grün');
    expect(rundschlinge(900, 0.8)?.farbe).toBe('grün');
    expect(rundschlinge(800, 0.8)?.farbe).toBe('violett');
  });
  it('Baugruppe Joch: Gewicht = Unterzug + n Stempel', () => {
    const r = rechne('decke', standardwerte('decke')).ergebnis;
    const g = gewichte(r, 'C24', 2);
    const bg = baugruppenGewichte(r, g, 25)[0]!;
    const u = r.material.find((p) => p.pos === 'U')!;
    const s = r.material.find((p) => p.pos === 'S')!;
    const n = r.werte!.stuetzenJeJoch!;
    const erwartet = (0.14 * 0.16 * u.laenge / 1000 + n * 0.14 * 0.14 * s.laenge / 1000) * 420;
    expect(bg.gewicht).toBeCloseTo(erwartet, 6);
    expect(bg.traeger).toBe(Math.ceil(erwartet / 25));
  });
});

describe('Schnittplan (Issue #5)', () => {
  const lager = [{ id: 'a', b: 12, h: 10, laenge: 4, anzahl: 2, bemerkung: '' }];
  it('Querschnitt unabhängig von der Reihenfolge', () => {
    expect(qsSchluessel(12, 10)).toBe(qsSchluessel(10, 12));
  });
  it('3 × 130 cm aus 400-cm-Hölzern: alle in ein Holz (3 × (1300 + 4) ≤ 4000)', () => {
    const p = schnittplaene([pos({ querschnitt: '10/12 cm', laenge: 1300, anzahl: 3 })], lager, { fuge: 4, bestelllaengen: [], tragelast: 25 })[0]!;
    expect(p.stangen).toHaveLength(1);
    expect(p.stangen[0]!.rest).toBe(4000 - 3 * 1304);
  });
  it('Lager reicht nicht → Bestelllänge; zu lang → gemeldet', () => {
    const plan = schnittplaene([pos({ querschnitt: '10/12 cm', laenge: 3500, anzahl: 3 }), pos({ pos: 'L', querschnitt: '10/12 cm', laenge: 7000 })], lager, { fuge: 4, bestelllaengen: [5, 6], tragelast: 25 })[0]!;
    const z = schnittZusammenfassung(plan);
    expect(z.lager.get(4000)).toBe(2);
    expect(z.bestellung.get(5000)).toBe(1);
    expect(plan.zuLang).toEqual([{ pos: 'L', laenge: 7000 }]);
  });
  it('jeder Zuschnitt erscheint genau einmal (Strebstützbock)', () => {
    const r = rechne('wand', standardwerte('wand')).ergebnis;
    const plaene = schnittplaene(r.material, [], { fuge: 4, bestelllaengen: [6, 8], tragelast: 25 });
    const stueck = plaene.reduce((s, p) => s + p.stangen.reduce((t, x) => t + x.schnitte.length, 0) + p.zuLang.length, 0);
    const soll = r.material.filter((p) => /cm$/.test(p.querschnitt) && p.laenge > 0).reduce((s, p) => s + p.anzahl, 0);
    expect(stueck).toBe(soll);
    for (const p of plaene) for (const s of p.stangen) expect(s.schnitte.reduce((t, x) => t + x.laenge, 0)).toBeLessThanOrEqual(s.rohlaenge);
  });
});

describe('Zuschnittkarten (Issue #9)', () => {
  it('Strebstütze: Strebe mit Klaue, Streichbalken mit Bohrungen aus derselben Rechnung wie die Bohrungstabelle', async () => {
    const { rechne } = await import('../src/rechnen');
    const { standardwerte } = await import('../src/formular');
    const { zuschnittkarten, bohrgruppen } = await import('../src/zuschnittkarten');
    const e = rechne('wand', standardwerte('wand')).ergebnis;
    const k = zuschnittkarten(e, []);
    const s1 = k.find((x) => x.pos === 'S1')!;
    expect(s1.umriss?.length).toBe(6);
    expect(s1.angaben.some((a) => a.wert === '554,3 cm')).toBe(true);
    const sb = k.find((x) => x.pos === 'SB')!;
    const anzahl = e.bohrungen.filter((b) => b.bauteil === 'Streichbalken' || b.bauteil.includes('Kopfknagge')).reduce((s, b) => s + b.anzahl, 0);
    expect(sb.bohrungen!.length * sb.anzahl).toBe(anzahl);
    // Kopfknagge: erste Bohrung a3t = max(7d, 80) = 140 mm über Knaggen-Unterkante, dann alle 5d = 100 mm
    expect(k.find((x) => x.pos === 'KK1')!.bohrungen!.map((b) => b.x)).toEqual([140, 240, 340]);
    expect(bohrgruppen([140, 240, 340, 2750])).toEqual([{ x: 140, n: 3, a: 100 }, { x: 2750, n: 1, a: 0 }]);
    // keine Karte für Stahlteile und Stückgut
    expect(k.some((x) => x.pos.startsWith('B') || x.pos === 'Ke' || x.pos === 'EN')).toBe(false);
  });

  it('jede Holzposition mit Länge bekommt eine Karte, mit Herkunft aus dem Schnittplan', async () => {
    const { rechne } = await import('../src/rechnen');
    const { ARTEN, standardwerte } = await import('../src/formular');
    const { zuschnittkarten } = await import('../src/zuschnittkarten');
    for (const a of ARTEN) {
      const e = rechne(a.id, standardwerte(a.id)).ergebnis;
      const plaene = schnittplaene(e.material, [], { ...STANDARD_EINSTELLUNGEN, bestelllaengen: [4, 5, 6, 8] });
      const k = zuschnittkarten(e, plaene);
      const holz = e.material.filter((p) => p.laenge > 0 && p.anzahl > 0 && /^\d+(,\d+)?\/\d+(,\d+)? cm$/.test(p.querschnitt));
      expect(k.map((x) => x.pos)).toEqual([...new Set(holz.map((p) => p.pos))]);
      for (const x of k) expect(x.rohlaenge).toMatch(/Bestellung|fehlt/);
      for (const x of k) expect(x.svg.startsWith('<svg')).toBe(true);
    }
  });
});
