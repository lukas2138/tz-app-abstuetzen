import { describe, expect, it } from 'vitest';
import { ARTEN, standardwerte } from '../src/formular';
import { rechne } from '../src/rechnen';
import { ausnutzung, gesamtOk } from '../src/bemessung/typen';
import { groessteLast } from '../src/bemessung/tragfaehigkeit';
import { berechneKreuzstapel } from '../src/bemessung/kreuzstapel';
import { druckQuer } from '../src/bemessung/ec5';
import { HOELZER, kmod } from '../src/bemessung/material';

describe('Tragfähigkeit bei unbekannter Last (Issue #4)', () => {
  // Fenster-/Türsicherung ist konstruktiv (keine Last im Handbuch) und hat kein Berechnungsziel
  for (const a of ARTEN.filter((x) => x.id !== 'oeffnung')) {
    it(`${a.kurz}: Grenze gefunden, maßgebender Nachweis bei ≈ 100 %`, () => {
      const w = { ...standardwerte(a.id), modus: 'tragfaehigkeit' };
      const r = rechne(a.id, w);
      expect(r.tragfaehigkeit?.ok, r.ergebnis.hinweise.map((h) => h.text).join(' | ')).toBe(true);
      expect(gesamtOk(r.ergebnis)).toBe(true);
      const eta = Math.max(...r.ergebnis.nachweise.filter((n) => n.art !== 'Geometrie').map(ausnutzung));
      expect(eta).toBeGreaterThan(0.97);
      expect(eta).toBeLessThanOrEqual(1);
    });
  }

  it('Kreuzstapel 2×2 aus 12/12: Grenzlast = min(EC5-Widerstand / 1,5; Handbuchwert) – Handrechnung', () => {
    const holz = HOELZER.C24;
    const km = kmod(2, 'mittel');
    const rd = 4 * druckQuer(holz, 120, 120, 120, 120, km).Rd / 1000; // kN
    const hb = 4 * 12 * 12 * 0.2; // kN
    const erwartet = Math.min(rd / 1.5, hb);
    const g = groessteLast((F) => berechneKreuzstapel({ gk: 0, qk: F, holz: 'C24', nkl: 2, kled: 'mittel', b: 120, h: 120, holzLaenge: 1200, hoehe: 900, untergrund: 'beton', bodenSigmaRd: 100, nFest: 2 }), 10)!;
    expect(g.wert).toBeLessThanOrEqual(erwartet);
    expect(g.wert).toBeGreaterThan(erwartet * 0.995);
  });

  it('Rundung führt nie über die Grenze', () => {
    const g = groessteLast((x) => berechneKreuzstapel({ gk: 0, qk: x, holz: 'C24', nkl: 3, kled: 'kurz', b: 100, h: 100, holzLaenge: 1000, hoehe: 600, untergrund: 'beton', bodenSigmaRd: 100, nFest: 3 }), 7);
    expect(g && gesamtOk(g.ergebnis)).toBe(true);
  });

  it('unmöglicher Aufbau → nicht nachweisbar', () => {
    const w = { ...standardwerte('kreuz'), modus: 'tragfaehigkeit', hoehe: 800 }; // 800 cm hoch, Holz 120 cm → zu schlank
    expect(rechne('kreuz', w).tragfaehigkeit?.ok).toBe(false);
  });
});

describe('t-Angabe neben kN (Issue #7)', () => {
  it('rechnet mit g_n = 9,80665 m/s² um und rundet aufnehmbare Lasten ab', async () => {
    const { inT, kN, last } = await import('../src/bemessung/typen');
    expect(kN(9806.65)).toBe('9,8 kN (1,00 t)');
    expect(last(12, 'kN/m²')).toBe('12,00 kN/m² (1,22 t/m²)');
    expect(last(1000, 'kNm', 0)).toBe('1.000 kNm (102,0 t·m)');
    expect(last(0.72, 'kN/m²')).toBe('0,72 kN/m² (0,073 t/m²)');
    expect(inT(10, 'kN')).toBe(' (1,02 t)'); // 1,0197 → aufgerundet
    expect(inT(10, 'kN', true)).toBe(' (1,01 t)'); // abgerundet
  });
});
