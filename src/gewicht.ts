// Gewichte, Vormontage-Baugruppen und Anschlagmittel (Issue #5). Bildschirm und PDF verwenden diese Werte.
//
// Holz: mittlere Rohdichte ρ_mean nach DIN EN 338:2016 / EN 14080 (bei 20 °C / 65 % rel. Luftfeuchte).
//       Nasses oder frisches Holz (NKL 3): oberer Handbuchwert 10 kN/m³ (Praxishandbuch, Lastbeispiele) ≙ 1020 kg/m³ –
//       bewusst hoch, damit Träger- und Hebemittelbedarf nicht unterschätzt werden.
// Stahl: 7850 kg/m³ (DIN EN 1991-1-1, Tab. A.4: 77–78,5 kN/m³). Bolzen als Vollzylinder mit Nenndurchmesser,
//       Scheiben als Platten mit den angegebenen Maßen. Muttern, Keile, Lochband, Schrauben und Schalungsstützen sind nicht erfasst;
//       EGS-Teile mit Richtwerten aus EGS_GEWICHTE.
//       Teile der Spindelstütze TITAN HV nach Herstellerangabe (TITAN_GEWICHTE, Ischebeck 07/2013).
// Rundschlingen: DIN EN 1492-2, Kennfarben und Tragfähigkeiten nach DGUV/BG BAU h 905.
import type { Baugruppe, Ergebnis, Position } from './bemessung/typen';
import { TITAN_GEWICHTE } from './bemessung/titanhv';
import { HOELZER, type HolzId, type Nkl } from './bemessung/material';

export const STAHL_KG_M3 = 7850;
export const NASS_KG_M3 = 10000 / 9.81;

export function holzDichte(holz: HolzId, nkl: Nkl): number {
  return nkl === 3 ? NASS_KG_M3 : HOELZER[holz].rhoMean;
}

const zahlDe = (t: string): number => Number(t.replace(',', '.'));

/** Querschnitt „b/h cm“ → [b, h] in mm, sonst null */
export function holzQuerschnitt(q: string): [number, number] | null {
  const m = /^(\d+(?:,\d+)?)\/(\d+(?:,\d+)?) cm$/.exec(q.trim());
  return m ? [zahlDe(m[1]!) * 10, zahlDe(m[2]!) * 10] : null;
}

/**
 * Gewichte der EGS-Teile in kg (Issue #12) – Richtwerte, herstellerabhängig. EGS-Handbuch 2005 (3. Auflage), Materialtabelle S. I/6–I/8
 * und Bausatzlisten S. II/4–II/9; bei abweichenden Angaben jeweils der höhere Wert. Schwenkbare Gewindefußplatte mit Schäkel: Summe beider Teile.
 */
export const EGS_GEWICHTE: Record<string, number> = {
  'Anfangsstück': 2.7,
  'Gewindefußplatte 40 cm': 2.9,
  'Gewindefußplatte 60 cm': 3.6,
  'Gewindefußplatte schwenkbar mit Schäkel': 9.1,
  'Vertikalstiel 100': 6.4,
  'Vertikalstiel 150': 8.2,
  'Vertikalstiel 200': 10.3,
  'Vertikalstiel 300': 15.4,
  'Riegel 100': 5.8,
  'Riegel 150': 6.0,
  'Riegel 200': 7.9,
  'Riegel 300': 11.7,
  'Doppelrohrriegel 200': 12.4,
  'Vertikaldiagonale 100 × H': 8.2,
  'Vertikaldiagonale 200 × H': 9.9,
  'Vertikaldiagonale 300 × H': 12.1,
  'Stahlboden 100 × 32 cm': 8.0,
  'Stahlboden 100 × 24 cm': 5.8,
  'Fußplattenadapter': 2.0,
  'Fußplattenkonsole': 6.0,
  'Kopfplatte (statt oberer Gewindefußplatte, bei Bedarf)': 2.5,
  'Normalkupplung': 1.1,
  'Drehkupplung': 1.3,
  'EGS-Gewinderohr': 4.0,
  'Zurrgurt 2000 daN': 2.5,
};

/** Gewicht eines EGS-Teils (Bezeichnung ohne Zusatz in Klammern); null = nicht bekannt */
export function egsGewicht(bezeichnung: string): number | null {
  return EGS_GEWICHTE[bezeichnung] ?? EGS_GEWICHTE[bezeichnung.replace(/\s*\([^)]*\)$/, '')] ?? null;
}

/** Einzelgewicht einer Position in kg; null = nicht erfasst */
export function einzelgewicht(p: Position, dichteHolz: number): number | null {
  if (p.querschnitt === 'EGS') return egsGewicht(p.bezeichnung);
  if (p.querschnitt === 'TITAN') return TITAN_GEWICHTE[p.bezeichnung] ?? null;
  if (p.laenge <= 0) return null;
  const hq = holzQuerschnitt(p.querschnitt);
  if (hq) return (hq[0] / 1000) * (hq[1] / 1000) * (p.laenge / 1000) * dichteHolz;
  const b = /^M(\d+)$/.exec(p.querschnitt.trim());
  if (b) {
    const d = Number(b[1]) / 1000;
    let v = (Math.PI * d * d) / 4 * (p.laenge / 1000);
    const sch = /(\d+) Scheiben ≥ (\d+)×(\d+)×(\d+) mm/.exec(p.bezeichnung);
    if (sch) v += Number(sch[1]) * (Number(sch[2]) / 1000) * (Number(sch[3]) / 1000) * (Number(sch[4]) / 1000);
    return v * STAHL_KG_M3;
  }
  return null;
}

export interface Gewichte {
  /** je Position: Einzel- und Gesamtgewicht */
  positionen: { pos: string; einzel: number | null; gesamt: number | null }[];
  holz: number;
  stahl: number;
  summe: number;
  nichtErfasst: string[];
  dichte: number;
}

export function gewichte(e: Ergebnis, holz: HolzId, nkl: Nkl): Gewichte {
  const dichte = holzDichte(holz, nkl);
  let h = 0;
  let st = 0;
  const nicht: string[] = [];
  const positionen = e.material.map((p) => {
    const ez = einzelgewicht(p, dichte);
    const ges = ez === null || p.anzahl <= 0 ? null : ez * p.anzahl;
    if (ges === null) nicht.push(p.bezeichnung.replace(/\s*\(.*$/, ''));
    else if (holzQuerschnitt(p.querschnitt)) h += ges;
    else st += ges;
    return { pos: p.pos, einzel: ez, gesamt: ges };
  });
  return { positionen, holz: h, stahl: st, summe: h + st, nichtErfasst: [...new Set(nicht)], dichte };
}

export interface Rundschlinge {
  farbe: string;
  tragfaehigkeit: number;
}
/** DIN EN 1492-2: Kennfarbe und Tragfähigkeit bei direktem (geradem) Anschlagen in kg */
export const RUNDSCHLINGEN: Rundschlinge[] = [
  { farbe: 'violett', tragfaehigkeit: 1000 },
  { farbe: 'grün', tragfaehigkeit: 2000 },
  { farbe: 'gelb', tragfaehigkeit: 3000 },
  { farbe: 'grau', tragfaehigkeit: 4000 },
  { farbe: 'rot', tragfaehigkeit: 5000 },
  { farbe: 'braun', tragfaehigkeit: 6000 },
  { farbe: 'blau', tragfaehigkeit: 8000 },
  { farbe: 'orange', tragfaehigkeit: 10000 },
];
/** Lastanschlagfaktoren (DGUV/BG BAU h 905): direkt 1,0 · Schnürgang 0,8 · zwei Stränge 0–45° 1,4 · 45–60° 1,0 */
export const ANSCHLAG = { direkt: 1.0, schnuergang: 0.8, zweistrang45: 1.4, zweistrang60: 1.0 };

export function rundschlinge(kg: number, faktor: number): Rundschlinge | null {
  return RUNDSCHLINGEN.find((r) => r.tragfaehigkeit * faktor >= kg) ?? null;
}

export interface BaugruppeGewicht {
  name: string;
  anzahl: number;
  gewicht: number;
  /** Teile ohne erfasstes Gewicht */
  unvollstaendig: boolean;
  traeger: number;
  schlingeDirekt: Rundschlinge | null;
  schlingeSchnuer: Rundschlinge | null;
}

export function baugruppenGewichte(e: Ergebnis, g: Gewichte, tragelastKg: number): BaugruppeGewicht[] {
  const einzel = new Map(e.material.map((p, i) => [p.pos, g.positionen[i]?.einzel ?? null]));
  return (e.baugruppen ?? []).map((b: Baugruppe) => {
    let kg = 0;
    let unvoll = false;
    for (const t of b.teile) {
      const ez = einzel.get(t.pos);
      if (ez === null || ez === undefined) unvoll = true;
      else kg += ez * t.anzahl;
    }
    return {
      name: b.name,
      anzahl: b.anzahl,
      gewicht: kg,
      unvollstaendig: unvoll,
      traeger: tragelastKg > 0 ? Math.max(1, Math.ceil(kg / tragelastKg)) : 0,
      schlingeDirekt: rundschlinge(kg, ANSCHLAG.direkt),
      schlingeSchnuer: rundschlinge(kg, ANSCHLAG.schnuergang),
    };
  });
}

/** schwerstes Einzelteil */
export function schwerstesTeil(e: Ergebnis, g: Gewichte): { bezeichnung: string; gewicht: number } | null {
  let best: { bezeichnung: string; gewicht: number } | null = null;
  e.material.forEach((p, i) => {
    const ez = g.positionen[i]?.einzel;
    if (ez != null && (!best || ez > best.gewicht)) best = { bezeichnung: `${p.pos} ${p.bezeichnung}`, gewicht: ez };
  });
  return best;
}
