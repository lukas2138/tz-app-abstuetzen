// Aufbereitung der Ergebnisse für Bildschirm und PDF – beide zeigen dieselben Werte.
import { last, zahl, type Nachweis, type Position } from './bemessung/typen';
import type { Flaechenlast } from './bemessung/lasten';

export function fmtWert(n: Nachweis, x: number): string {
  if (n.einheit === 'N') return last(x / 1000, 'kN', 1);
  if (n.einheit === 'kN/m²') return last(x, 'kN/m²');
  if (n.einheit === 'mm') return `${zahl(x / 1000, 2)} m`;
  if (n.einheit === '–') return zahl(x, 2);
  return `${zahl(x, 2)} ${n.einheit}`;
}

export interface Holzbedarf {
  querschnitt: string;
  lfm: number;
  vol: number;
}

/** laufende Meter und Volumen je Holzquerschnitt, ohne Verschnitt */
export function holzbedarf(mat: Position[]): Holzbedarf[] {
  const holz = new Map<string, Holzbedarf>();
  for (const p of mat) {
    const m = /^(\d+(?:,\d+)?)\/(\d+(?:,\d+)?) cm$/.exec(p.querschnitt);
    if (!m || p.laenge <= 0 || p.anzahl <= 0) continue;
    const b = Number(m[1]!.replace(',', '.')) / 100;
    const h = Number(m[2]!.replace(',', '.')) / 100;
    const lfm = (p.laenge / 1000) * p.anzahl;
    const e = holz.get(p.querschnitt) ?? { querschnitt: p.querschnitt, lfm: 0, vol: 0 };
    e.lfm += lfm;
    e.vol += lfm * b * h;
    holz.set(p.querschnitt, e);
  }
  return [...holz.values()];
}
export const VERSCHNITT = 'Bestellmenge: Verschnitt (ca. 10–15 %) und Reserve zuschlagen; Längen auf Handelslängen aufrunden.';
export const NACHWEIS_ERKLAERUNG =
  'EC5 = Bemessungswerte (1,35 g + 1,5 q gegen k_mod·f_k/γ_M). HB = Gebrauchslast (g + q) gegen zulässige Werte aus dem Praxishandbuch bzw. Herstellerangaben. Maßgebend ist jeweils der ungünstigere Nachweis.';
export const HAFTUNG =
  'Die Berechnung ersetzt nicht die Beurteilung vor Ort durch Baufachberater bzw. Statiker. Eingaben (Lasten, Schäden, Untergrund, Holzqualität) bestimmen das Ergebnis – sie sind vor Ort zu prüfen. Abstützungen regelmäßig kontrollieren und nachkeilen.';

/** Zeilen der Lastermittlung (Bezeichnung, Wert mit Einheit und t-Angabe) */
export function lastZeilen(l: Flaechenlast): [string, string][] {
  return [
    ...l.aufschluesselung.map((a): [string, string] => [a.name, last(a.wert, 'kN/m²')]),
    ['g_k (ständig) / q_k (veränderlich)', `${last(l.gk, 'kN/m²')} / ${last(l.qk, 'kN/m²')}`],
    ['Gebrauchslast g_k + q_k', last(l.ek, 'kN/m²')],
    ['Bemessungslast 1,35 g_k + 1,5 q_k', last(l.ed, 'kN/m²')],
  ];
}
