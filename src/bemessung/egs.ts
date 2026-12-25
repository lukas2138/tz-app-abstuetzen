// Einsatzgerüstsystem (EGS) – Werte der Regelausführungen nach dem Ausbildungshandbuch EGS der THW-Leitung (Stand 09/2019).
// Nur Zahlenwerte mit Quelle, keine Texte im Wortlaut (Issue #11). Systemhöhen ohne Unterleghölzer und Unterzüge.

/** zulässige Last je Vertikalstiel 200 (Gebrauchslast) – EGS 2019, Deckenabstützung 200 cm sowie 300 cm / 400 cm: „V = 20 kN“ */
export const EGS_STIEL_KN = 20;
/** größte Systemhöhe der Regelausführungen Deckenabstützung (EGS 2019, Deckenabstützung 300 cm / 400 cm) */
export const EGS_REGEL_MAX_MM = 4920;
/** kleinste Systemhöhe (EGS 2019, Deckenabstützung 200 cm) */
export const EGS_REGEL_MIN_MM = 2080;
/** Mindestdicke der Holzbohle unter den Fußplatten (EGS 2019, Abschnitt Auflagerung und Untergrund) */
export const EGS_BOHLE_MIN_MM = 50;

export type Spindeln = '40/40' | '40/60' | '60/60';

export interface EgsRegel {
  /** Bezeichnung der Regelausführung */
  name: string;
  /** Stiellänge je Strang in mm */
  stiel: number;
  /** Gewindefußplatten unten/oben in cm */
  spindeln: Spindeln;
  min: number;
  max: number;
  /** mit Auslegern am Grundrahmen (Deckenabstützung 300 cm / 400 cm) */
  ausleger: boolean;
  /** benötigter Bausatz laut Materialliste */
  bausatz: number;
  /** Teile: Bezeichnung → Anzahl (eigene Zusammenstellung nach den Materiallisten) */
  teile: [string, number][];
}

/** Höhenbereiche in mm je Stiellänge und Spindelkombination (Tabellen „Minimale und maximale Höhen“, EGS 2019) */
const HOEHEN: { stiel: number; bereiche: Record<Spindeln, [number, number]> }[] = [
  // Deckenabstützung 200 cm: Vertikalstiel 200
  { stiel: 2000, bereiche: { '40/40': [2080, 2520], '40/60': [2080, 2720], '60/60': [2080, 2920] } },
  // Deckenabstützung 300 cm / 400 cm: Stiellängen 250 … 400 (für 350 mit 60/60 ist 422 cm angegeben – so übernommen)
  { stiel: 2500, bereiche: { '40/40': [2580, 3020], '40/60': [2580, 3220], '60/60': [2580, 3420] } },
  { stiel: 3000, bereiche: { '40/40': [3080, 3520], '40/60': [3080, 3720], '60/60': [3080, 3920] } },
  { stiel: 3500, bereiche: { '40/40': [3580, 4020], '40/60': [3580, 4220], '60/60': [3580, 4220] } },
  { stiel: 4000, bereiche: { '40/40': [4080, 4520], '40/60': [4080, 4720], '60/60': [4080, 4920] } },
];

/** Vertikalstiele je Variante der Deckenabstützung 300 cm / 400 cm (Stückzahlen 100/150/200/300) und benötigter Bausatz */
const STIELE_4M: Record<number, { teile: [string, number][]; bausatz: number }> = {
  2500: { teile: [['Vertikalstiel 100', 4], ['Vertikalstiel 150', 4]], bausatz: 5 },
  3000: { teile: [['Vertikalstiel 300', 4]], bausatz: 5 },
  3500: { teile: [['Vertikalstiel 150', 4], ['Vertikalstiel 200', 4]], bausatz: 5 },
  4000: { teile: [['Vertikalstiel 100', 2], ['Vertikalstiel 200', 4], ['Vertikalstiel 300', 2]], bausatz: 3 },
};

/** Fußplatten: unten 4, oben 4; bei Auslegern zusätzlich 4 kurze (40 cm) unter den Auslegern */
function fussplatten(sp: Spindeln, ausleger: boolean): [string, number][] {
  const [u, o] = sp.split('/') as ['40' | '60', '40' | '60'];
  const n: Record<string, number> = { '40': ausleger ? 4 : 0, '60': 0 };
  n[u] = (n[u] ?? 0) + 4;
  n[o] = (n[o] ?? 0) + 4;
  return (['40', '60'] as const).filter((k) => (n[k] ?? 0) > 0).map((k) => [`Gewindefußplatte ${k} cm`, n[k]!]);
}

/** Regelausführung für eine Systemhöhe (mm) – möglichst kurze Stiele und wenig Ausspindeln; null = keine Regelausführung */
export function egsRegel(h: number): EgsRegel | null {
  for (const v of HOEHEN) {
    for (const sp of ['40/40', '40/60', '60/60'] as Spindeln[]) {
      const [min, max] = v.bereiche[sp];
      if (h < min - 1e-6 || h > max + 1e-6) continue;
      if (v.stiel === 2000) {
        return {
          name: 'Deckenabstützung 200 cm', stiel: 2000, spindeln: sp, min, max, ausleger: false, bausatz: 2,
          teile: [['Anfangsstück', 4], ...fussplatten(sp, false), ['Vertikalstiel 200', 4], ['Riegel 100', 8], ['Vertikaldiagonale 100 × H', 4]],
        };
      }
      const s = STIELE_4M[v.stiel]!;
      return {
        name: `Deckenabstützung ${v.stiel >= 3500 ? '400 cm' : '300 cm'} (Stiellänge ${v.stiel / 10} cm)`,
        stiel: v.stiel, spindeln: sp, min, max, ausleger: true, bausatz: s.bausatz,
        teile: [
          ['Anfangsstück', 8], ...fussplatten(sp, true), ...s.teile,
          ['Riegel 100', v.stiel === 4000 ? 12 : 16], ['Riegel 200 (Ausleger)', 4],
          ['Vertikaldiagonale 100 × H', 8], ['Vertikaldiagonale 200 × H (Ausleger)', 4],
          ['Stahlboden 100 × 32 cm', 2], ['Stahlboden 100 × 24 cm', 1],
        ],
      };
    }
  }
  return null;
}
