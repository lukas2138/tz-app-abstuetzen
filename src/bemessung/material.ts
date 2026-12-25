// Baustoffkennwerte und Sicherheitsbeiwerte.
// Quellen:
//  - Festigkeits-/Steifigkeitswerte: DIN EN 338:2016-07 (Vollholz), DIN EN 14080 (BSH),
//    zusammengestellt in HSBI Leporello 1 „Bemessung von Bauteilen nach EC5“ (2020).
//  - kmod, γM: DIN EN 1995-1-1 mit NA (Tab. 3.1 / NA.2), ebenda.
//  - Teilsicherheitsbeiwerte Einwirkungen: DIN EN 1990/NA (γG = 1,35, γQ = 1,5).

export type HolzId = 'C24' | 'C30' | 'GL24h' | 'D30';

export interface Holz {
  id: HolzId;
  name: string;
  /** charakteristische Festigkeiten in N/mm² */
  fmk: number;
  fc0k: number;
  fc90k: number;
  fvk: number;
  /** Steifigkeit in N/mm² */
  E0mean: number;
  E005: number;
  /** charakteristische Rohdichte kg/m³ */
  rhok: number;
  /** mittlere Rohdichte kg/m³ (für Gewichte; DIN EN 338:2016 / EN 14080, nach BuBiZa-Formelsammlung EC5 2019) */
  rhoMean: number;
  /** Imperfektionsbeiwert βc nach EC5 Gl. 6.29 */
  betaC: number;
  /** Rissbeiwert kcr für Schub */
  kcr: number;
  laubholz: boolean;
  /** Spalte der Handbuch-Kreuzstapeltabelle (Belastbarkeit je cm² Kreuzungsfläche, kN/cm²) */
  handbuchKreuz: number;
}

export const HOELZER: Record<HolzId, Holz> = {
  C24: {
    id: 'C24', name: 'Nadelholz C24 (S10, entspricht alter Güteklasse II)',
    fmk: 24, fc0k: 21, fc90k: 2.5, fvk: 4.0, E0mean: 11000, E005: 7400, rhok: 350, rhoMean: 420,
    betaC: 0.2, kcr: 2.0 / 4.0, laubholz: false, handbuchKreuz: 0.2,
  },
  C30: {
    id: 'C30', name: 'Nadelholz C30 (S13)',
    fmk: 30, fc0k: 24, fc90k: 2.7, fvk: 4.0, E0mean: 12000, E005: 8000, rhok: 380, rhoMean: 460,
    betaC: 0.2, kcr: 2.0 / 4.0, laubholz: false, handbuchKreuz: 0.2,
  },
  GL24h: {
    id: 'GL24h', name: 'Brettschichtholz GL24h',
    fmk: 24, fc0k: 24, fc90k: 2.5, fvk: 3.5, E0mean: 11500, E005: 9600, rhok: 385, rhoMean: 420,
    betaC: 0.1, kcr: 2.5 / 3.5, laubholz: false, handbuchKreuz: 0.25,
  },
  D30: {
    id: 'D30', name: 'Laubholz D30 (Eiche LS10)',
    fmk: 30, fc0k: 24, fc90k: 5.3, fvk: 3.9, E0mean: 11000, E005: 9200, rhok: 530, rhoMean: 640,
    betaC: 0.2, kcr: 0.67, laubholz: true, handbuchKreuz: 0.4,
  },
};

/** Nutzungsklasse (NKL) nach EC5 2.3.1.3 */
export type Nkl = 1 | 2 | 3;
/** Klasse der Lasteinwirkungsdauer (KLED) nach EC5 Tab. 2.1 */
export type Kled = 'staendig' | 'lang' | 'mittel' | 'kurz';

export const KLED_TEXT: Record<Kled, string> = {
  staendig: 'ständig (> 10 Jahre)',
  lang: 'lang (6 Monate – 10 Jahre)',
  mittel: 'mittel (1 Woche – 6 Monate)',
  kurz: 'kurz (< 1 Woche)',
};

export const NKL_TEXT: Record<Nkl, string> = {
  1: 'NKL 1 – beheizter Innenraum',
  2: 'NKL 2 – überdacht, trocken (Holzfeuchte ≤ 20 %)',
  3: 'NKL 3 – bewittert / nasses oder frisches Holz',
};

const KMOD: Record<Kled, [number, number, number]> = {
  staendig: [0.6, 0.6, 0.5],
  lang: [0.7, 0.7, 0.55],
  mittel: [0.8, 0.8, 0.65],
  kurz: [0.9, 0.9, 0.7],
};

export function kmod(nkl: Nkl, kled: Kled): number {
  return KMOD[kled][nkl - 1]!;
}

export const GAMMA_M_HOLZ = 1.3;
export const GAMMA_M_VERBINDUNG = 1.3;
export const GAMMA_G = 1.35;
export const GAMMA_Q = 1.5;

/**
 * Wichten nach Praxishandbuch (Blockhaus), Kap. „Lastbeispiele“ – jeweils der obere,
 * also ungünstige Wert. Schutt: FEMA US&R Shoring Operations Guide
 * („Concrete Masonry Rubble = 10 psf per inch“ ≙ 18,9 kN/m³).
 */
export const WICHTEN = {
  beton: { name: 'Beton / Stahlbeton (Handbuch: bis 25 kN/m³)', wert: 25 },
  mauerwerk: { name: 'Mauerwerk (Handbuch: bis 25 kN/m³)', wert: 25 },
  holz: { name: 'Holz / Holzwerkstoffe (Handbuch: 4–10 kN/m³)', wert: 10 },
  schutt: { name: 'Mauerwerks-/Betonschutt (FEMA: 10 psf je Zoll ≙ 18,9 kN/m³)', wert: 18.9 },
} as const;
export type WichteId = keyof typeof WICHTEN;

/** Nutzlasten nach DIN EN 1991-1-1/NA Tab. 6.1DE bzw. FEMA SOG („add 10 to 15 psf for rescuers“). */
export const NUTZLASTEN = {
  rettung: { name: 'Nur Rettungskräfte (FEMA: 15 psf ≙ 0,72 kN/m²)', wert: 0.72 },
  a2: { name: 'Wohnraum mit Querverteilung A2 (1,5 kN/m²)', wert: 1.5 },
  a3: { name: 'Wohnraum ohne Querverteilung A3 / Büro B1 (2,0 kN/m²)', wert: 2.0 },
  keine: { name: 'keine Nutzlast (Bereich gesperrt)', wert: 0 },
} as const;
export type NutzlastId = keyof typeof NUTZLASTEN;
