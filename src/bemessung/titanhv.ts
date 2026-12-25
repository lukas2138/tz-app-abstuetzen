// Spindelstütze ISCHEBECK TITAN HV (Issue #15).
// Quelle: Friedr. Ischebeck GmbH, Broschüre „Einzelstützen TITAN“ W 50.1/07.13 (2013), S. 10–13 und 18–19;
// allgemeine bauaufsichtliche Zulassung Z-8.312-938. Alle Lasten sind zulässige Lasten (Gebrauchslast) in kN.
// Zwischen zwei Tabellenzeilen gilt die nächsthöhere Auszugshöhe (kleinerer Wert, sichere Seite).

export type TitanAusfuehrung = 'auto' | 'einzel' | 'zusammen' | 'turm';
export type TitanSpindel = 'unbekannt' | 'unten' | 'oben';
export type TitanScheibe = 'stahl' | 'iflon';

export const TITAN_QUELLE = 'Ischebeck, Broschüre Einzelstützen TITAN 07/2013 (Z-8.312-938)';
/** Beim Einsatz mit Iflonscheibe höchstens 40 kN (S. 12) */
export const TITAN_IFLON_KN = 40;
/** Rahmenhöhe der Alu-Aussteifungsrahmen (S. 19) */
export const TITAN_RAHMEN_HOEHE = 840;
/** Achsmaße und Gewichte der Alu-Aussteifungsrahmen (S. 19) */
export const TITAN_RAHMEN: Record<number, number> = { 600: 5.6, 900: 7.5, 1250: 7.8, 1600: 8.8, 1800: 9.7, 2400: 13.5, 3000: 15.4 };

/** TITAN HV Einzelstütze 1,75–3,05 m: Auszugshöhe [m], Spindel unten, Spindel oben [kN] (S. 12) */
const HV: [number, number, number][] = [
  [1.75, 96.1, 63.9], [1.85, 96.1, 63.9], [1.95, 89.4, 59.1], [2.05, 82.6, 54.3], [2.15, 76.4, 50.1], [2.25, 70.1, 45.9], [2.35, 64.4, 42.3],
  [2.45, 58.6, 38.6], [2.55, 53.3, 35.6], [2.65, 48.0, 32.5], [2.75, 43.2, 30.1], [2.85, 38.3, 27.6], [2.95, 34.0, 25.8], [3.05, 29.6, 23.9],
];
/** TITAN HV Maxi Einzelstütze 2,95–4,25 m (S. 12) */
const MAXI: [number, number, number][] = [
  [2.95, 53.6, 58.0], [3.05, 53.6, 58.0], [3.15, 50.8, 52.0], [3.25, 47.9, 46.0], [3.35, 45.1, 41.0], [3.45, 42.2, 36.0], [3.55, 39.4, 32.2],
  [3.65, 36.6, 28.3], [3.75, 33.9, 25.2], [3.85, 31.1, 22.0], [3.95, 28.4, 20.0], [4.05, 25.7, 17.9], [4.15, 23.0, 16.9], [4.25, 20.3, 15.9],
];
/** zusammengesetzte Stützen (Aufstockung, Zusatzspindel, zwei Stützen; max. 1 Stoß) 3,50–6,10 m (S. 13) */
const ZUS: [number, number][] = [
  [3.5, 32.0], [3.7, 30.0], [3.9, 28.0], [4.1, 26.0], [4.3, 24.0], [4.4, 23.0], [4.5, 22.1], [4.7, 20.4], [4.9, 18.7], [5.1, 16.9], [5.3, 15.2],
  [5.5, 13.4], [5.7, 11.7], [5.9, 9.0], [6.1, 7.0],
];
/** 4-stieliger Turm mit mindestens einem Rahmen in der Höhe, Last je Stiel 3,50–6,10 m (S. 13) */
const TURM: [number, number][] = [
  [3.5, 40.0], [3.6, 39.8], [3.7, 39.6], [3.8, 39.4], [3.9, 39.2], [4.0, 39.0], [4.05, 38.9], [4.1, 38.8], [4.2, 38.7], [4.3, 38.5], [4.35, 38.4],
  [4.4, 38.3], [4.5, 38.1], [4.6, 37.9], [4.7, 37.7], [4.8, 37.5], [4.9, 37.3], [5.0, 37.1], [5.1, 36.9], [5.2, 36.7], [5.3, 36.5], [5.35, 36.4],
  [5.4, 36.3], [5.5, 36.2], [5.6, 36.0], [5.7, 35.8], [5.8, 35.6], [5.9, 35.4], [6.0, 35.2], [6.1, 35.0],
];

/** Zeile mit der nächsthöheren Auszugshöhe; null außerhalb der Tabelle */
function zeile<T extends number[]>(tab: T[], hM: number): T | null {
  if (hM < tab[0]![0]! - 1e-6) return null;
  return tab.find((z) => z[0]! >= hM - 1e-6) ?? null;
}

export interface TitanTeil {
  name: string;
  anzahl: number;
}

export interface TitanWahl {
  /** Bezeichnung der Ausführung */
  name: string;
  /** zulässige Last je Stütze bzw. Stiel in kN (Gebrauchslast, ggf. auf 40 kN begrenzt) */
  zul: number;
  /** maßgebende Tabellenzeile (Auszugshöhe in m) */
  tabH: number;
  teile: TitanTeil[];
  detail: string;
}

const HV_NAME = 'Spindelstütze TITAN HV 1,75–3,05 m';
const MAXI_NAME = 'Spindelstütze TITAN HV Maxi 2,95–4,25 m';
const AUF = 'Aufstockung TITAN HV 1000 mm';
const KL = 'Aufstock-Klammer HV';
const ZSP = 'Spindel HV 1729 mm (lose Zusatzspindel, Verstellbereich 1300 mm)';
const SH = 'Spindelhalterung';

function deckel(zul: number, scheibe: TitanScheibe): number {
  return scheibe === 'iflon' ? Math.min(zul, TITAN_IFLON_KN) : zul;
}

/** Einzelstütze: HV oder HV Maxi, je nach Höhe die günstigere; Spindel unbekannt = kleinerer Tabellenwert */
export function titanEinzel(hMm: number, spindel: TitanSpindel, scheibe: TitanScheibe): TitanWahl | null {
  const hM = hMm / 1000;
  const wert = (z: [number, number, number]): number => (spindel === 'unten' ? z[1] : spindel === 'oben' ? z[2] : Math.min(z[1], z[2]));
  const kand: TitanWahl[] = [];
  const lage = spindel === 'unbekannt' ? 'Spindellage unbekannt – kleinerer Wert' : `Spindel ${spindel}`;
  for (const [tab, name, max] of [[HV, HV_NAME, 3.05], [MAXI, MAXI_NAME, 4.25]] as const) {
    if (hM > max + 1e-6) continue;
    const z = zeile(tab as unknown as [number, number, number][], hM);
    if (!z) continue;
    kand.push({ name, zul: deckel(wert(z), scheibe), tabH: z[0], teile: [{ name, anzahl: 1 }], detail: `${lage}, Tabellenzeile ${z[0].toFixed(2).replace('.', ',')} m` });
  }
  return kand.sort((a, b) => b.zul - a.zul)[0] ?? null;
}

/** Zusammensetzungen nach S. 10 (Größtmaße) – die leichteste passende wird gewählt */
const KOMBI: { max: number; name: string; teile: TitanTeil[] }[] = [
  { max: 4.05, name: 'TITAN HV mit 1 m Aufstockung', teile: [{ name: HV_NAME, anzahl: 1 }, { name: AUF, anzahl: 1 }, { name: KL, anzahl: 2 }] },
  { max: 4.4, name: 'TITAN HV mit Zusatzspindel', teile: [{ name: HV_NAME, anzahl: 1 }, { name: ZSP, anzahl: 1 }, { name: SH, anzahl: 2 }] },
  { max: 5.25, name: 'TITAN HV Maxi mit 1 m Aufstockung', teile: [{ name: MAXI_NAME, anzahl: 1 }, { name: AUF, anzahl: 1 }, { name: KL, anzahl: 2 }] },
  { max: 5.6, name: 'TITAN HV Maxi mit Zusatzspindel', teile: [{ name: MAXI_NAME, anzahl: 1 }, { name: ZSP, anzahl: 1 }, { name: SH, anzahl: 2 }] },
  { max: 6.1, name: '2 × TITAN HV zusammengesetzt', teile: [{ name: HV_NAME, anzahl: 2 }, { name: KL, anzahl: 2 }] },
];

/** zusammengesetzte Stütze 3,50–6,10 m (max. ein Stoß in der Höhe) */
export function titanZusammen(hMm: number, scheibe: TitanScheibe): TitanWahl | null {
  const hM = hMm / 1000;
  const z = zeile(ZUS, hM);
  const k = KOMBI.find((x) => hM <= x.max + 1e-6);
  if (!z || !k) return null;
  return { name: `${k.name} (zusammengesetzte Stütze)`, zul: deckel(z[1], scheibe), tabH: z[0], teile: k.teile, detail: `Tabellenzeile ${z[0].toFixed(2).replace('.', ',')} m, max. ein Stoß in der Höhe` };
}

/** Stütze nach gewählter Ausführung; „auto“: Einzelstütze, sonst zusammengesetzt */
export function titanStuetze(hMm: number, ausf: TitanAusfuehrung, spindel: TitanSpindel, scheibe: TitanScheibe): TitanWahl | null {
  if (ausf === 'einzel') return titanEinzel(hMm, spindel, scheibe);
  if (ausf === 'zusammen') return titanZusammen(hMm, scheibe);
  return titanEinzel(hMm, spindel, scheibe) ?? titanZusammen(hMm, scheibe);
}

/** 4-stieliger Turm: Last je Stiel; Stiele wie zusammengesetzte Stützen, Aussteifungsrahmen mit Achsmaß a */
export function titanTurm(hMm: number, scheibe: TitanScheibe, achsmass: number): TitanWahl | null {
  const hM = hMm / 1000;
  const z = zeile(TURM, hM);
  const k = KOMBI.find((x) => hM <= x.max + 1e-6);
  if (!z || !k) return null;
  return {
    name: `4-stieliger Turm TITAN HV, Achsmaß ${(achsmass / 1000).toFixed(2).replace('.', ',')} m`,
    zul: deckel(z[1], scheibe),
    tabH: z[0],
    teile: [...k.teile.map((t) => ({ name: t.name, anzahl: 4 * t.anzahl })), { name: `Alu-Aussteifungsrahmen Achsmaß ${achsmass} mm`, anzahl: 4 }],
    detail: `je Stiel ${k.name}, Tabellenzeile ${z[0].toFixed(2).replace('.', ',')} m, ein Rahmen je Turmseite`,
  };
}

/** Gewichte der Teile in kg (S. 10, 18, 19); nicht angegeben: Aufstockung → undefined */
export const TITAN_GEWICHTE: Record<string, number> = {
  [HV_NAME]: 16.4,
  [MAXI_NAME]: 21,
  [KL]: 1.22,
  [ZSP]: 9.1,
  [SH]: 0.26,
  ...Object.fromEntries(Object.entries(TITAN_RAHMEN).map(([a, g]) => [`Alu-Aussteifungsrahmen Achsmaß ${a} mm`, g])),
};
