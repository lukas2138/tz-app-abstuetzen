// Tabellen aus F. Blockhaus, „Praxishandbuch Abstütztechnik“ (2006), Kapitel
// „Belastungstabellen / Bemessungen“, S. 114–123. Werte = zulässige Lasten (Gebrauchslast)
// für gesundes, trockenes Nadelholz GK II; frisches/feuchtes Holz: um 1/3 reduzieren (S. 114).
// Die App vergleicht diese Werte mit der UNGEFAKTORISIERTEN Last (G + Q).

export const HOEHEN_M = [2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0];

/** Tragkraft quadratischer Holzstützen in kN, Nadelholz GK II (S. 120). null = nicht angegeben */
export const QUADRAT: Record<number, (number | null)[]> = {
  10: [46.0, 35.7, 25.9, 18.3, 13.5, null, null, null, null, null, null],
  12: [75.0, 63.5, 51.4, 39.8, 29.0, 22.2, 17.3, null, null, null, null],
  14: [111.0, 97.9, 84.2, 69.6, 56.5, 43.5, 33.8, 27.3, 22.0, null, null],
  16: [155.0, 139.0, 123.0, 107.0, 91.4, 75.6, 60.9, 48.8, 39.6, 32.9, 27.5],
  18: [206.0, 187.0, 169.0, 152.0, 134.0, 116.0, 99.0, 80.3, 66.5, 55.0, 45.9],
  20: [262.0, 243.0, 222.0, 201.0, 184.0, 163.0, 143.0, 122.0, 103.0, 85.5, 73.3],
  22: [324.0, 304.0, 282.0, 260.0, 238.0, 216.0, 195.0, 173.0, 150.0, 131.0, 108.0],
  24: [394.0, 371.0, 350.0, 326.0, 300.0, 278.0, 255.0, 232.0, 206.0, 182.0, 159.0],
  26: [471.0, 450.0, 423.0, 394.0, 372.0, 344.0, 318.0, 295.0, 269.0, 242.0, 219.0],
  28: [555.0, 528.0, 501.0, 475.0, 447.0, 416.0, 392.0, 364.0, 338.0, 312.0, 280.0],
  30: [648.0, 617.0, 582.0, 562.0, 524.0, 500.0, 470.0, 440.0, 413.0, 382.0, 352.0],
};

/** Tragkraft von Rundholzstützen in kN, Nadelholz GK II (S. 120), Schlüssel = Ø in cm */
export const RUND: Record<number, (number | null)[]> = {
  10: [31.2, 22.2, 14.6, 10.2, null, null, null, null, null, null, null],
  12: [53.2, 43.0, 32.1, 22.8, 16.7, 12.6, null, null, null, null, null],
  14: [81.2, 68.7, 55.8, 43.5, 32.2, 24.3, 19.1, null, null, null, null],
  16: [114.0, 100.0, 85.5, 71.7, 57.0, 44.0, 34.2, 27.6, 22.3, null, null],
  18: [152.0, 137.0, 119.0, 103.0, 87.8, 72.0, 56.5, 46.6, 37.4, 31.0, null],
  20: [196.0, 178.0, 160.0, 143.0, 125.0, 107.0, 89.1, 71.6, 58.7, 48.7, 41.0],
  22: [244.0, 226.0, 207.0, 186.0, 166.0, 146.0, 127.0, 108.0, 88.3, 73.5, 62.2],
  24: [300.0, 276.0, 256.0, 236.0, 212.0, 192.0, 171.0, 149.0, 128.0, 107.0, 89.0],
  26: [358.0, 338.0, 314.0, 290.0, 268.0, 244.0, 220.0, 196.0, 175.0, 151.0, 126.0],
  28: [423.0, 397.0, 374.0, 349.0, 326.0, 301.0, 276.0, 248.0, 224.0, 199.0, 175.0],
  30: [492.0, 469.0, 442.0, 412.0, 387.0, 360.0, 332.0, 308.0, 281.0, 256.0, 228.0],
};

export const HOEHEN_RECHTECK_M = [2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0];
/** Tragkraft rechteckiger Holzstützen in kN (S. 121), Schlüssel „b/h“ in cm */
export const RECHTECK: Record<string, (number | null)[]> = {
  '10/12': [44, 32, 22, 16, null, null, null, null],
  '10/14': [51, 37, 26, 19, null, null, null, null],
  '12/14': [74, 60, 47, 35, 26, 21, null, null],
  '12/16': [85, 69, 53, 40, 29, 23, null, null],
  '14/16': [112, 96, 81, 65, 50, 39, 31, 25],
  '14/18': [126, 108, 92, 73, 56, 44, 35, 29],
  '16/18': [157, 139, 120, 103, 85, 67, 55, 45],
  '16/20': [174, 154, 134, 114, 95, 74, 61, 50],
  '18/20': [208, 187, 168, 149, 128, 110, 89, 73],
  '18/22': [229, 206, 183, 164, 141, 121, 98, 80],
  '20/22': [263, 244, 221, 200, 180, 157, 137, 114],
  '20/24': [287, 267, 241, 218, 196, 171, 149, 124],
  '22/24': [330, 307, 284, 260, 236, 212, 188, 164],
  '22/26': [358, 331, 307, 282, 256, 230, 204, 178],
};

/**
 * Zulässige Stützenlast nach Handbuch in kN. Es wird NICHT interpoliert, sondern die
 * nächstgrößere Tabellenhöhe verwendet (auf der sicheren Seite).
 * Gibt null zurück, wenn der Querschnitt/die Höhe nicht tabelliert ist.
 */
export function zulStuetze(art: 'rechteck' | 'rund', bCm: number, hCm: number, hoeheM: number): number | null {
  if (art === 'rund') return nachHoehe(RUND[bCm], HOEHEN_M, hoeheM);
  if (bCm === hCm) return nachHoehe(QUADRAT[bCm], HOEHEN_M, hoeheM);
  const [k1, k2] = [Math.min(bCm, hCm), Math.max(bCm, hCm)];
  const reihe = RECHTECK[`${k1}/${k2}`];
  if (!reihe) return null;
  // Rechteck-Tabelle beginnt bei 250 cm; kleinere Höhen auf 250 cm runden (sichere Seite).
  return nachHoehe(reihe, HOEHEN_RECHTECK_M, Math.max(hoeheM, HOEHEN_RECHTECK_M[0]!));
}

function nachHoehe(reihe: (number | null)[] | undefined, hoehen: number[], h: number): number | null {
  if (!reihe) return null;
  const i = hoehen.findIndex((x) => x >= h - 1e-9);
  if (i < 0) return null;
  return reihe[i] ?? null;
}

/** Bemessung Doppelschwelljoch (S. 122): Streifenlast je lfm (Gebrauchslast) → Mindestquerschnitte */
export const DOPPELSCHWELLJOCH = [
  { lastKnM: 10, holm: [10, 14], stempel: 10, rund: 11 },
  { lastKnM: 15, holm: [12, 14], stempel: 10, rund: 12 },
  { lastKnM: 20, holm: [14, 16], stempel: 12, rund: 12 },
  { lastKnM: 30, holm: [16, 18], stempel: 12, rund: 13 },
] as const;

/** Sprengwerk / verstärkte Spreize (S. 122): Abstand der Wände → Mindestquerschnitte in cm */
export const SPRENGWERK = [
  { abstandM: 3.0, spreiz: [12, 16], streich: [18, 6], strebe: [12, 12] },
  { abstandM: 4.5, spreiz: [16, 16], streich: [18, 6], strebe: [12, 12] },
  { abstandM: 6.0, spreiz: [16, 16], streich: [24, 8], strebe: [12, 12] },
  { abstandM: 8.0, spreiz: [20, 20], streich: [20, 20], strebe: [20, 24] },
] as const;

/** Strebstützbock (S. 123): maximaler Bockabstand a und freie Knicklänge s in m */
export const STREBBOCK = {
  36.5: { 1: { a: 1.0, s: 2.0 }, 2: { a: 2.0, s: 2.0 }, 3: { a: 2.5, s: 2.0 } },
  49.0: { 1: { a: 1.0, s: 1.5 }, 2: { a: 1.5, s: 2.0 }, 3: { a: 2.5, s: 2.0 } },
} as const;

/** Produktwerte aus dem Handbuch (Gebrauchslasten) */
export const PRODUKT = {
  /** Schalungsstützen nach EN 1065 – „unabhängig von der Auszughöhe 20 kN je Stütze“ (S. 83) */
  schalungsstuetzeKn: 20,
  /** EGS – „ca. 25,0 kN je Vertikalstiel“ (S. 62), Standard-Stützhöhe bis 900 cm */
  egsStielKn: 25,
  egsMaxHoeheM: 9,
  /** Kreuzholzstapel / EGS-Türme: Höhe ≤ 3 × kürzeste Grundseite (S. 51) */
  schlankheitMax: 3,
  /** Zangenabstand Strebstützen höchstens 200 cm (S. 77, 81) */
  zangenAbstandMaxM: 2.0,
  /** Keilmaß lotrechte Stütze: 15–20 mm (S. 40) */
  keilmassMm: 20,
} as const;
