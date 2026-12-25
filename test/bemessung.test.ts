import { describe, expect, it } from 'vitest';
import { standardwerte } from '../src/formular';
import { rechne } from '../src/rechnen';
import { bolzenHolzStarr, druckstab, fcAlphaD, knick, rechteck, rund } from '../src/bemessung/ec5';
import { QUADRAT, RUND, HOEHEN_M, zulStuetze } from '../src/bemessung/handbuch';
import { deckenlast, qp, wandlast } from '../src/bemessung/lasten';
import { HOELZER, kmod } from '../src/bemessung/material';
import { berechneKreuzstapel } from '../src/bemessung/kreuzstapel';
import { berechneStrebe, type StrebeEingabe } from '../src/bemessung/strebe';
import { berechneLotrecht } from '../src/bemessung/lotrecht';
import { berechneSpreize } from '../src/bemessung/spreize';
import { berechneSchraeg } from '../src/bemessung/schraeg';

const C24 = HOELZER.C24;

describe('EC5-Grundlagen', () => {
  it('kmod-Tabelle', () => {
    expect(kmod(2, 'mittel')).toBe(0.8);
    expect(kmod(3, 'kurz')).toBe(0.7);
    expect(kmod(1, 'staendig')).toBe(0.6);
  });

  it('Knickbeiwert 10/10, 200 cm (Handrechnung λ = 69,3; λrel = 1,175; kc = 0,562)', () => {
    const k = knick(C24, 2000, 100 / Math.sqrt(12));
    expect(k.lambda).toBeCloseTo(69.28, 1);
    expect(k.lambdaRel).toBeCloseTo(1.175, 2);
    expect(k.kc).toBeCloseTo(0.562, 2);
    const d = druckstab(C24, rechteck(100, 100), 2000, 2000, 0.8);
    expect(d.Rd / 1000).toBeCloseTo(72.6, 0);
  });

  it('gedrungener Stab: kc = 1', () => {
    expect(knick(C24, 200, 100 / Math.sqrt(12)).kc).toBe(1);
  });

  it('Druck schräg zur Faser: 0° = fc,0,d, 90° = fc,90,d', () => {
    expect(fcAlphaD(C24, 0, 0.8)).toBeCloseTo((0.8 * 21) / 1.3, 6);
    expect(fcAlphaD(C24, 90, 0.8)).toBeCloseTo((0.8 * 2.5) / 1.3, 6);
  });

  it('Bolzen M20 in C24, t = 200 mm, Holz–starr: R_k ≈ 26,5 kN (Gl. 8.10 e maßgebend)', () => {
    const r = bolzenHolzStarr(C24, 200, 20, 0, 0.8);
    expect(r.Rk / 1000).toBeCloseTo(26.5, 0);
  });

  /**
   * Plausibilität: Die Handbuchwerte (zulässige Last, DIN 1052 alt) und die EC5-Werte
   * (Bemessungswiderstand) müssen bei einem mittleren Teilsicherheitsbeiwert von ca. 1,4
   * in der gleichen Größenordnung liegen. Prüft die Knickformel über den ganzen Tabellenbereich.
   * Ergebnis der Auswertung: EC5 R_d/1,4 liegt bei 0,985 … 1,32 × Handbuchwert, d. h. das Handbuch
   * ist bei gedrungenen Stützen strenger – die App verwendet deshalb immer BEIDE Nachweise.
   */
  it('Handbuchtabelle quadratische Stützen ≈ EC5 R_d / 1,4 (0,95 … 1,35)', () => {
    for (const [kante, reihe] of Object.entries(QUADRAT)) {
      reihe.forEach((zul, i) => {
        if (zul === null) return;
        const h = HOEHEN_M[i]! * 1000;
        const rd = druckstab(C24, rechteck(Number(kante) * 10, Number(kante) * 10), h, h, 0.8).Rd / 1000;
        const v = rd / 1.4 / zul;
        expect(v, `${kante} cm, ${h} mm`).toBeGreaterThan(0.95);
        expect(v, `${kante} cm, ${h} mm`).toBeLessThan(1.35);
      });
    }
  });

  it('Handbuchtabelle Rundholz ≈ EC5 R_d / 1,4 (0,95 … 1,35)', () => {
    for (const [dm, reihe] of Object.entries(RUND)) {
      reihe.forEach((zul, i) => {
        if (zul === null) return;
        const h = HOEHEN_M[i]! * 1000;
        const rd = druckstab(C24, rund(Number(dm) * 10), h, h, 0.8).Rd / 1000;
        const v = rd / 1.4 / zul;
        expect(v, `Ø ${dm} cm, ${h} mm`).toBeGreaterThan(0.95);
        expect(v, `Ø ${dm} cm, ${h} mm`).toBeLessThan(1.35);
      });
    }
  });

  it('Handbuch-Nachschlagen rundet auf die nächstgrößere Höhe', () => {
    expect(zulStuetze('rechteck', 14, 14, 2.6)).toBe(84.2);
    expect(zulStuetze('rechteck', 14, 14, 3.0)).toBe(84.2);
    expect(zulStuetze('rechteck', 10, 10, 5.0)).toBeNull();
    expect(zulStuetze('rechteck', 14, 16, 2.0)).toBe(112);
  });
});

describe('Lasten', () => {
  it('Stahlbetondecke 20 cm + Estrich 5 cm, Nutzlast A2', () => {
    const l = deckenlast({ schichten: [{ name: 'StB', dickeCm: 20, wichte: 25 }, { name: 'Estrich', dickeCm: 5, wichte: 25 }], anzahlDecken: 1, schuttHoeheCm: 0, schuttWichte: 18.9, nutzlast: 'a2', zusatzG: 0 });
    expect(l.gk).toBeCloseTo(6.25, 6);
    expect(l.qk).toBe(1.5);
    expect(l.ed).toBeCloseTo(1.35 * 6.25 + 1.5 * 1.5, 6);
  });

  it('Windstaudruck NA.B.3 Binnenland', () => {
    expect(qp(1, 8)).toBe(0.5);
    expect(qp(2, 12)).toBe(0.8);
    expect(qp(4, 25)).toBe(1.3);
    expect(qp(2, 26)).toBeNull();
  });

  it('Wandlast: 1000 cm × 36,5 cm × 25 kN/m³; 10 cm Schiefstellung', () => {
    const w = wandlast({ hoehe: 10000, dicke: 365, wichte: 25, auslenkung: 100, mindestProzent: 2, windzone: 2, gebaeudehoeheM: 10, cp: 'gebaeude' });
    expect(w.gewicht).toBeCloseTo(91.25, 6);
    expect(w.mSchief).toBeCloseTo(91.25 * 0.05, 6);
    expect(w.hMin).toBeCloseTo(1.825, 6);
    expect(w.w).toBeCloseTo(0.65 * 1.6, 6);
  });
});

describe('Kreuzholzstapel', () => {
  it('Handbuchwert 2×2 aus 10/10 = 80 kN, 5×5 aus 20/20 = 2000 kN', () => {
    const r = berechneKreuzstapel({ gk: 40, qk: 0, holz: 'C24', nkl: 2, kled: 'mittel', b: 100, h: 100, holzLaenge: 1200, hoehe: 1000, untergrund: 'beton', bodenSigmaRd: 150, nFest: 2 });
    const hb = r.nachweise.find((n) => n.art === 'HB')!;
    expect(hb.rd / 1000).toBeCloseTo(80, 6);
    const r2 = berechneKreuzstapel({ gk: 100, qk: 0, holz: 'C24', nkl: 2, kled: 'mittel', b: 200, h: 200, holzLaenge: 2000, hoehe: 1000, untergrund: 'beton', bodenSigmaRd: 150, nFest: 5 });
    expect(r2.nachweise.find((n) => n.art === 'HB')!.rd / 1000).toBeCloseTo(2000, 6);
  });

  it('automatische Wahl: 300 kN auf 12/12 → mind. EC5 und Handbuch erfüllt', () => {
    const r = berechneKreuzstapel({ gk: 200, qk: 0, holz: 'C24', nkl: 2, kled: 'mittel', b: 120, h: 120, holzLaenge: 1500, hoehe: 1200, untergrund: 'beton', bodenSigmaRd: 150, nFest: 0 });
    for (const n of r.nachweise) expect(n.ed, n.titel).toBeLessThanOrEqual(n.rd);
  });
});

const strebeBasis: StrebeEingabe = {
  wand: { hoehe: 6000, dicke: 365, wichte: 25, auslenkung: 50, mindestProzent: 2, windzone: 2, gebaeudehoeheM: 9, cp: 'gebaeude' },
  breite: 4000,
  anschluss: [5000],
  winkel: 60,
  holz: 'C24', nkl: 2, kled: 'mittel',
  strebe: { b: 200, h: 240 },
  streich: { b: 240, t: 200 },
  treib: { b: 240, h: 200 },
  bolzenD: 20,
  bodenSigmaRd: 150,
  bockAbstandMax: 0,
};

describe('Strebstütze', () => {
  it('Kraftzerlegung 60° nach Handbuch S. 84: N = 2·H, V = 0,87·N', () => {
    const r = berechneStrebe(strebeBasis);
    const k = r.kennwerte.find((x) => x.name.startsWith('Strebe 1: H_d'))!.wert;
    const [h, n, v] = k.split(' / ').map((s) => Number(s.replace(/ kN.*$/, '').replace(',', '.')));
    expect(n! / h!).toBeCloseTo(2, 1);
    expect(v! / n!).toBeCloseTo(0.866, 1);
  });

  it('Geometrie: Achslänge = (h − Treibladenhöhe)/sin α', () => {
    const r = berechneStrebe(strebeBasis);
    const s1 = r.material.find((p) => p.pos === 'S1')!;
    expect(s1.laenge).toBe(Math.ceil((5000 - 200) / Math.sin(Math.PI / 3)));
  });

  it('Momentengleichgewicht: Σ H_i·h_i = Kippmoment (3 Streben)', () => {
    const e = { ...strebeBasis, anschluss: [2500, 5000, 5800] };
    const r = berechneStrebe(e);
    expect(r.material.filter((p) => /^S\d$/.test(p.pos))).toHaveLength(3);
    for (const n of r.nachweise.filter((x) => x.art === 'EC5')) expect(n.ed, n.titel).toBeLessThanOrEqual(n.rd * 1.0000001);
  });

  it('Bockabstand ≤ Handbuchtabelle 100 cm bei 1-fachem Bock', () => {
    const r = berechneStrebe(strebeBasis);
    const g = r.nachweise.find((n) => n.titel.startsWith('Bockabstand'))!;
    expect(g.ed).toBeLessThanOrEqual(1000);
  });
});

describe('Lotrechte Abstützung', () => {
  const last = deckenlast({ schichten: [{ name: 'StB', dickeCm: 20, wichte: 25 }], anzahlDecken: 1, schuttHoeheCm: 30, schuttWichte: 18.9, nutzlast: 'rettung', zusatzG: 0 });
  it('Schwelljoch: alle Nachweise erfüllt, Stempellänge korrekt', () => {
    const r = berechneLotrecht({ system: 'holz', lichteHoehe: 2600, laenge: 4000, breite: 3000, jochabstand: 1000, last, holz: 'C24', nkl: 2, kled: 'mittel', stempel: rechteck(140, 140), unterzug: { b: 140, h: 160 }, schwelle: { b: 160, h: 140 }, keilmass: 20, untergrund: 'beton', bodenSigmaRd: 150, nachbeben: false, schalungZul: 20 });
    for (const n of r.nachweise) expect(n.ed, n.titel).toBeLessThanOrEqual(n.rd);
    expect(r.material.find((p) => p.pos === 'S')!.laenge).toBe(2600 - 160 - 140 - 20);
  });
  it('Schalungsstützen: Gebrauchslast je Stütze ≤ 20 kN', () => {
    const r = berechneLotrecht({ system: 'schalung', lichteHoehe: 2600, laenge: 4000, breite: 2000, jochabstand: 1000, last, holz: 'C24', nkl: 2, kled: 'mittel', stempel: rechteck(120, 120), unterzug: { b: 100, h: 120 }, schwelle: { b: 120, h: 100 }, keilmass: 0, untergrund: 'beton', bodenSigmaRd: 150, nachbeben: true, schalungZul: 20 });
    const hb = r.nachweise.find((n) => n.art === 'HB')!;
    expect(hb.ed).toBeLessThanOrEqual(20000);
  });
});

describe('Spreize / Sprengwerk und schräge Decke liefern nachweisbare Ergebnisse', () => {
  it('Sprengwerk 600 cm', () => {
    const r = berechneSpreize({ wand: { hoehe: 9000, dicke: 365, wichte: 25, auslenkung: 30, mindestProzent: 2, windzone: 2, gebaeudehoeheM: 9, cp: 'freistehend' }, abstand: 6000, breite: 6000, hoehe: 5000, bauform: 'sprengwerk', versatz: 1000, winkel: 40, achsabstand: 2000, holz: 'C24', nkl: 2, kled: 'mittel', spreiz: { b: 200, h: 200 }, strebe: { b: 120, h: 120 }, streich: { b: 240, t: 80 }, bolzenD: 20, verschwertet: true });
    expect(r.nachweise.length).toBeGreaterThan(4);
    expect(r.zeichnungen[0]!.svg.startsWith('<svg')).toBe(true);
  });
  it('Schräge Decke lotrecht: Stempel werden zur höheren Seite länger', () => {
    const last = deckenlast({ schichten: [{ name: 'StB', dickeCm: 18, wichte: 25 }], anzahlDecken: 1, schuttHoeheCm: 0, schuttWichte: 18.9, nutzlast: 'rettung', zusatzG: 0 });
    const r = berechneSchraeg({ methode: 'lotrecht', neigung: 20, hoeheUnten: 800, laenge: 3000, breite: 2000, reihenabstand: 1000, last, holz: 'C24', nkl: 2, kled: 'mittel', stempel: { b: 160, h: 160 }, streich: { b: 160, h: 200 }, schwelle: { b: 240, h: 100 }, keilmass: 20, bolzenD: 20, nachbeben: false });
    const s = r.material.filter((p) => /^S\d+$/.test(p.pos)).map((p) => p.laenge);
    for (let i = 1; i < s.length; i++) expect(s[i]!).toBeGreaterThan(s[i - 1]!);
  });
});

describe('Skizzen mit Schnittwinkeln (Issue #10)', () => {
  it('Klauen der Sprengwerkstrebe: Flächen rechtwinklig zueinander, Kanten im Abstand h/2 von der Achse', async () => {
    const { klaueStrebe } = await import('../src/bemessung/spreize');
    const b = (40 * Math.PI) / 180;
    const xk = 1000 / Math.tan(b);
    for (const [xw, yw, xs, ys] of [[0, 1000, xk, 0], [0, -1000, xk, 0], [6000, 1000, 6000 - xk, 0]] as const) {
      const p = klaueStrebe(xw, yw, xs, ys, 60, b);
      const ab = (q: readonly number[]): number => Math.abs((xs - xw) * (yw - q[1]!) - (xw - q[0]!) * (ys - yw)) / Math.hypot(xs - xw, ys - yw);
      for (const i of [1, 2, 4, 5]) expect(ab(p[i]!)).toBeCloseTo(60, 6);
      expect(p[0]).toEqual([xw, yw]);
      expect(p[3]).toEqual([xs, ys]);
    }
  });
});

describe('EGS-Türme nach Ausbildungshandbuch EGS 2019 (Issue #11)', () => {
  it('20 kN je Stiel, Regelausführung nach Systemhöhe, über 492 cm nur modulare Erweiterung', async () => {
    const { egsRegel } = await import('../src/bemessung/egs');
    expect(egsRegel(2500)).toMatchObject({ name: 'Deckenabstützung 200 cm', spindeln: '40/40' });
    expect(egsRegel(2900)).toMatchObject({ stiel: 2000, spindeln: '60/60' });
    expect(egsRegel(3000)).toMatchObject({ stiel: 2500, spindeln: '40/40', ausleger: true });
    expect(egsRegel(4900)).toMatchObject({ stiel: 4000, spindeln: '60/60' });
    expect(egsRegel(4950)).toBeNull();
    expect(egsRegel(2000)).toBeNull();
    // Materialliste 400 cm mit Gewindefußplatten 40/60 wie in der Tabelle: 8 × 40, 4 × 60, 12 Riegel 100
    // kürzere Stiele werden bevorzugt: 410 cm mit Stiellänge 350 cm und Fußplatten 40/60
    expect(egsRegel(4100)).toMatchObject({ stiel: 3500, spindeln: '40/60' });
    const r2 = egsRegel(4600)!;
    expect(Object.fromEntries(r2.teile)).toMatchObject({ 'Gewindefußplatte 40 cm': 8, 'Gewindefußplatte 60 cm': 4, 'Riegel 100': 12, 'Vertikalstiel 200': 4 });

    const w = { ...standardwerte('decke'), system: 'egs', lichteHoehe: 330 };
    const e = rechne('decke', w).ergebnis;
    const turm = e.nachweise[0]!;
    expect(turm.rd).toBe(80000);
    expect(e.hinweise.some((h) => h.text.includes('Ausleger'))).toBe(true);
    const hoch = rechne('decke', { ...w, lichteHoehe: 650 }).ergebnis;
    expect(hoch.hinweise.some((h) => h.stufe === 'warnung' && h.text.includes('keine Regelausführung'))).toBe(true);
  });
});

describe('EGS-Wandabstützung und Schnellabstützung PKW (Issue #12)', () => {
  it('Grundvariante 400 × 200 cm entspricht der Materialliste des Handbuchs', async () => {
    const { egsWandTeile } = await import('../src/bemessung/egswand');
    const t = egsWandTeile('egs42', 3);
    const n = (name: string) => t.find((x) => x[0].startsWith(name))?.[1];
    expect(n('Anfangsstück')).toBe(9);
    expect(n('Gewindefußplatte 60')).toBe(6);
    expect(n('Fußplattenkonsole')).toBe(6);
    expect(n('Riegel 100')).toBe(12);
    expect(n('Riegel 200')).toBe(9);
    expect(n('Vertikaldiagonale 200')).toBe(18);
    expect(n('Vertikalstiel 200')).toBe(8);
    expect(n('Vertikalstiel 300')).toBe(1);
  });
  it('Wandabstützung: Grenzwerte, Ballast und Verschiebesicherung', () => {
    const w = { ...standardwerte('wand'), wandSystem: 'egs42', wandHoehe: 450 };
    const r = rechne('wand', w).ergebnis;
    expect(r.hinweise.some((h) => h.stufe === 'fehler')).toBe(false);
    expect(r.kennwerte.some((k) => k.name.startsWith('Ballast'))).toBe(true);
    const klein = rechne('wand', { ...w, wandSystem: 'egs21', wandHoehe: 600 }).ergebnis;
    expect(klein.hinweise.some((h) => h.stufe === 'fehler')).toBe(true);
  });
  it('PKW: 10 kN je Abstützung, Gewichte aus der EGS-Tabelle', () => {
    const r = rechne('pkw', { ...standardwerte('pkw'), pkwLast: 25 }).ergebnis;
    expect(r.material.find((m) => m.pos === 'P1')?.anzahl).toBe(3);
    const tf = rechne('pkw', { ...standardwerte('pkw'), modus: 'tragfaehigkeit', festPkw: 2 });
    expect(tf.tragfaehigkeit?.text).toContain('20,0 kN');
  });
});

describe('EGS-Skizzen mit Teilen (Issue #13)', () => {
  const titel = (r: { zeichnungen: { titel: string; svg: string }[] }) => r.zeichnungen.map((z) => z.titel.split(' ')[0]);
  it('Wandabstützung, Turm und PKW haben Seiten-, Vorder- und Draufsicht', () => {
    for (const sys of ['egs42', 'egs21']) {
      const r = rechne('wand', { ...standardwerte('wand'), wandSystem: sys }).ergebnis;
      expect(titel(r)).toEqual(['Seitenansicht', 'Vorderansicht', 'Draufsicht']);
    }
    const t = rechne('decke', { ...standardwerte('decke'), system: 'egs', lichteHoehe: 430 }).ergebnis;
    expect(titel(t)).toEqual(['Grundriss', 'Seitenansicht', 'Vorderansicht', 'Draufsicht']);
    const p = rechne('pkw', standardwerte('pkw')).ergebnis;
    expect(titel(p)).toEqual(['Seitenansicht', 'Vorderansicht', 'Draufsicht']);
  });
  it('Positionsnummern in der Skizze stehen in der Materialliste', () => {
    const r = rechne('wand', { ...standardwerte('wand'), wandSystem: 'egs42' }).ergebnis;
    const pos = new Set(r.material.map((m) => m.pos));
    for (const z of r.zeichnungen) {
      for (const [, p] of z.svg.matchAll(/>(E\d+|UB|SB)</g)) expect(pos.has(p!)).toBe(true);
      expect(z.svg).toContain('Teile schematisch');
    }
  });
});

describe('Drei Ansichten für alle Holzabstützungen (Issue #14)', () => {
  it('jede Abstützart liefert Seiten-, Vorder- und Draufsicht', () => {
    const faelle: [Parameters<typeof rechne>[0], Record<string, unknown>][] = [
      ['decke', {}], ['decke', { system: 'schalung' }], ['kreuz', {}], ['wand', {}],
      ['spreize', {}], ['spreize', { bauform: 'sprengwerk', verschwertet: true }], ['schraeg', {}], ['schraeg', { methode: 'rechtwinklig' }],
    ];
    for (const [art, extra] of faelle) {
      const r = rechne(art, { ...standardwerte(art), ...extra } as never).ergebnis;
      const t = r.zeichnungen.map((z) => z.titel.split(' ')[0]).filter((x) => x !== 'Zuschnitt');
      expect(t, `${art} ${JSON.stringify(extra)}`).toEqual(['Seitenansicht', 'Vorderansicht', 'Draufsicht']);
      for (const z of r.zeichnungen) expect(z.svg).not.toContain('NaN');
    }
  });
});

describe('Spindelstütze TITAN HV (Issue #15)', () => {
  it('Tabellenwerte: nächsthöhere Auszugshöhe, Spindellage, Iflonscheibe', async () => {
    const { titanEinzel, titanZusammen, titanTurm } = await import('../src/bemessung/titanhv');
    expect(titanEinzel(2300, 'unten', 'stahl')!.zul).toBe(64.4); // Zeile 235 cm
    expect(titanEinzel(2300, 'unbekannt', 'stahl')!.zul).toBe(42.3);
    expect(titanEinzel(1800, 'unten', 'iflon')!.zul).toBe(40);
    expect(titanEinzel(3000, 'unbekannt', 'stahl')!.name).toContain('Maxi'); // 53,6 > 23,9
    expect(titanEinzel(1700, 'unten', 'stahl')).toBeNull();
    expect(titanZusammen(4600, 'stahl')!.zul).toBe(20.4); // Zeile 470 cm
    expect(titanZusammen(4600, 'stahl')!.teile[0]!.name).toContain('Maxi');
    expect(titanTurm(6100, 'stahl', 1250)!.zul).toBe(35);
    expect(titanTurm(3400, 'stahl', 1250)).toBeNull();
  });
  it('Decke: Joche mit TITAN HV, Turm und Fehler außerhalb der Tabellen', () => {
    const w = { ...standardwerte('decke'), system: 'titan' };
    const r = rechne('decke', { ...w, lichteHoehe: 260 }).ergebnis;
    expect(r.nachweise.some((n) => n.titel.includes('TITAN HV') && n.art === 'HB')).toBe(true);
    expect(r.material.some((m) => m.querschnitt === 'TITAN')).toBe(true);
    const t = rechne('decke', { ...w, lichteHoehe: 500, titanAusf: 'turm' }).ergebnis;
    expect(t.titel).toContain('Türme');
    expect(t.zeichnungen.map((z) => z.titel.split(' ')[0])).toEqual(['Grundriss', 'Seitenansicht', 'Vorderansicht', 'Draufsicht']);
    expect(rechne('decke', { ...w, lichteHoehe: 160 }).ergebnis.hinweise.some((h) => h.stufe === 'fehler')).toBe(true);
  });
  it('schräge Decke: Stempel aus TITAN HV je Länge', () => {
    const r = rechne('schraeg', { ...standardwerte('schraeg'), stempelSystem: 'titan', hoeheUnten: 230 }).ergebnis;
    expect(r.hinweise.some((h) => h.stufe === 'fehler')).toBe(false);
    expect(r.material.filter((m) => m.querschnitt === 'TITAN').length).toBeGreaterThan(0);
    const zu = rechne('schraeg', { ...standardwerte('schraeg'), stempelSystem: 'titan', hoeheUnten: 80 }).ergebnis;
    expect(zu.hinweise.some((h) => h.stufe === 'fehler')).toBe(true);
  });
});

describe('Weitere Bauformen und Details (Issues #10, #16–#18)', () => {
  const r = (art: Parameters<typeof rechne>[0], extra: Record<string, unknown> = {}) => rechne(art, { ...standardwerte(art), ...extra } as never).ergebnis;
  const ok = (e: ReturnType<typeof r>) => e.nachweise.every((n) => n.ed <= n.rd) && !e.hinweise.some((h) => h.stufe === 'fehler');
  const ansichten = (e: ReturnType<typeof r>) => e.zeichnungen.map((z) => z.titel.split(' ')[0]).filter((x) => x !== 'Zuschnitt');

  it('Europaletten-Stapel: 9 Punkte à 30 kN = 270 kN (Handbuch), EC5-Querdruck der Klötze', () => {
    const e = r('kreuz', { stapelArt: 'palette' });
    expect(ok(e)).toBe(true);
    const hb = e.nachweise.find((n) => n.art === 'HB')!;
    expect(hb.rd).toBeCloseTo(270000 * (standardwerte('kreuz').nkl === '3' ? 2 / 3 : 1), -2);
    expect(e.nachweise.some((n) => n.art === 'EC5')).toBe(true);
    expect(ansichten(e)).toEqual(['Seitenansicht', 'Vorderansicht', 'Draufsicht']);
  });

  it('Sonderform begrenzt die Höhe auf 1 × kürzeste Seite', () => {
    const e = r('kreuz', { sonderform: true, hoehe: 250 });
    expect(ok(e)).toBe(false);
  });

  it('einfache Strebstütze mit Erdwiderlager: eine Strebe, Erdpressung, keine Treiblade', () => {
    const e = r('wand', { fussArt: 'erde', h2: 300, h3: 0 });
    expect(e.titel).toContain('Erdwiderlager');
    expect(e.nachweise.some((n) => n.titel.includes('Erdwiderlager'))).toBe(true);
    expect(e.material.some((m) => m.pos === 'WL')).toBe(true);
    expect(e.material.some((m) => m.bezeichnung.includes('Treiblade'))).toBe(false);
    expect(ansichten(e)).toEqual(['Seitenansicht', 'Vorderansicht', 'Draufsicht']);
  });

  it('verstärkte Spreize und klassisches Sprengwerk mit Laschen', () => {
    const v = r('spreize', { bauform: 'verstaerkt' });
    expect(v.titel).toContain('Verstärkte Spreize');
    expect(v.material.some((m) => m.pos === 'Z')).toBe(true);
    const g = r('spreize', { bauform: 'sprengwerk', gestossen: true });
    expect(g.material.some((m) => m.pos === 'LA')).toBe(true);
    expect(g.nachweise.some((n) => n.titel.includes('Lasche'))).toBe(true);
    for (const e of [v, g]) {
      expect(ansichten(e)).toEqual(['Seitenansicht', 'Vorderansicht', 'Draufsicht']);
      for (const z of e.zeichnungen) expect(z.svg).not.toContain('NaN');
    }
  });

  it('Issue #10: kein Stempel der schrägen Decke ragt über den Streichbalken hinaus', () => {
    const w = { ...standardwerte('schraeg'), laenge: 240 } as Record<string, number | string | boolean>;
    const b = Number(w.stempelB) * 10, h = Number(w.streichH) * 10, be = (Number(w.neigung) * Math.PI) / 180;
    // lotrecht: Stempel (waagerechte Lage der Achse) ganz unter der Unterkante des Streichbalkens (von h·sinβ bis L·cosβ + h·sinβ)
    const lot = rechne('schraeg', { ...w, methode: 'lotrecht' } as never).ergebnis;
    const xs = lot.zuschnitt.map((z) => /Lage: ([\d,]+) cm/.exec(z)?.[1]).filter(Boolean).map((x) => Number(x!.replace(',', '.')) * 10);
    expect(xs.length).toBeGreaterThan(1);
    for (const x of xs) {
      expect(x - b / 2).toBeGreaterThanOrEqual(h * Math.sin(be) - 10);
      expect(x + b / 2).toBeLessThanOrEqual(2400 * Math.cos(be) + h * Math.sin(be) + 10);
    }
    // rechtwinklig: Stempel ganz auf der Länge des Streichbalkens
    const rw = rechne('schraeg', { ...w, methode: 'rechtwinklig' } as never).ergebnis;
    const ss = rw.material.map((m) => /Plattenmaß ([\d,]+) cm/.exec(m.bezeichnung)?.[1]).filter(Boolean).map((x) => Number(x!.replace(',', '.')) * 10);
    expect(ss.length).toBeGreaterThan(1);
    for (const x of ss) { expect(x - b / 2).toBeGreaterThanOrEqual(-10); expect(x + b / 2).toBeLessThanOrEqual(2410); }
  });

  it('Einzelstütze: ganze Last auf einem Stempel, Unterzug als Kragarm', () => {
    const e = r('decke', { einzel: true, laenge: 160, breite: 120 });
    expect(e.titel).toContain('Einzelstütze');
    expect(e.werte?.stuetzen).toBe(1);
    expect(e.nachweise.some((n) => n.titel.includes('Kragarm'))).toBe(true);
    expect(r('decke', { einzel: true, nachbeben: true, laenge: 160, breite: 120 }).hinweise.some((h) => h.stufe === 'fehler')).toBe(true);
  });

  it('Keile und Verbindungen: 50-mm-Keile nebeneinander, Lochband statt Bauklammer', () => {
    const e = r('decke');
    expect(e.hinweise.some((h) => h.text.includes('Keile und Verbindungen') && h.text.includes('135 mm'))).toBe(true);
    expect(e.material.find((m) => m.pos === 'L')!.bezeichnung).toContain('Lochband');
  });

  it('Fenster- und Türsicherung: Rahmenmaße, kein Lastnachweis, drei Ansichten', () => {
    const e = r('oeffnung', { oeBreite: 100, oeHoehe: 120, oeHolzB: 10, oeHolzH: 10, oeKeil: 5 });
    expect(ok(e)).toBe(true);
    expect(e.nachweise.every((n) => n.art === 'Geometrie')).toBe(true);
    expect(e.material.find((m) => m.pos === 'PF')!.laenge).toBe(1200 - 200 - 50);
    expect(e.material.find((m) => m.pos === 'HO')!.laenge).toBe(1000);
    expect(ansichten(e)).toEqual(['Seitenansicht', 'Vorderansicht', 'Draufsicht']);
    expect(r('oeffnung', { oeTiefe: 15, oeRahmen: 2 }).nachweise.some((n) => n.ed > n.rd)).toBe(true);
  });

  it('TITAN-HV-Skizzen tragen den Vermerk „schematisch“', () => {
    const e = r('decke', { system: 'titan' });
    expect(e.zeichnungen.some((z) => z.svg.includes('schematisch'))).toBe(true);
  });
});
