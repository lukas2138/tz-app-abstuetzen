// Zeichnung der Spindelstütze ISCHEBECK TITAN HV (Issue #16). Eigene Zeichnung nach der Bauteilbeschreibung der Herstellerbroschüre
// (Einzelstützen TITAN 07/2013, S. 10–11 und 18): Platte der Spindel mit Lochraster, Spindel HV aus Stahl Ø 59 mm mit Schnellgewinde,
// Wirbelmutter, Iflon- oder Stahlscheibe, Ausfallsicherung, Alu-Außenrohr mit Stützennut, Aufstockung mit Aufstock-Klammern HV,
// lose Zusatzspindel mit Spindelhalterungen. Belegt ist nur der Spindeldurchmesser 59 mm; Außenrohr, Platten, Mutter und Klammern sind schematisch.

import { Skizze } from './zeichnung';

export const TITAN_VERMERK = 'TITAN HV schematisch – belegt nur Spindel Ø 59 mm (Ischebeck 07/2013)';

const T = { alu: '#e3e7ec', aluRand: '#6b7280', nut: '#9aa3ae', stahl: '#9ca3af', dunkel: '#374151', platte: '#7d8792' };
const SP = 59; // Spindel Ø (belegt)
const ROHR = 90; // Außenrohr (schematisch)
const PL = 150; // Platte (schematisch)

export type TitanForm = 'einzel' | 'aufstockung' | 'zusatzspindel' | 'zwei';

/** Platte mit Lochraster (Ansicht); oben = Platte liegt über (y) bzw. unter dem Anschluss */
function platte(s: Skizze, x: number, y: number, nachOben: boolean): void {
  const d = 10;
  s.rect(x - PL / 2, nachOben ? y : y - d, PL, d, T.platte, T.dunkel);
}

/** Spindel mit Gewinde zwischen y1 und y2 */
function spindel(s: Skizze, x: number, y1: number, y2: number): void {
  const [a, b] = y1 < y2 ? [y1, y2] : [y2, y1];
  s.rect(x - SP / 2, a, SP, b - a, T.stahl, T.dunkel);
  for (let y = a + 20; y < b - 10; y += 32) s.linie(x - SP / 2, y, x + SP / 2, y + 14, T.dunkel, 0.5);
}

/** Wirbelmutter mit Flügeln und Scheibe darunter bzw. darüber (zum Rohr hin) */
function wirbelmutter(s: Skizze, x: number, y: number, rohrUnten: boolean): void {
  const h = 45;
  const y0 = rohrUnten ? y : y - h;
  s.rect(x - 60, y0, 120, h, T.dunkel, T.dunkel);
  s.rect(x - 120, y0 + h * 0.3, 60, h * 0.4, T.dunkel, T.dunkel);
  s.rect(x + 60, y0 + h * 0.3, 60, h * 0.4, T.dunkel, T.dunkel);
  s.rect(x - 55, rohrUnten ? y - 6 : y, 110, 6, '#f3f4f6', T.dunkel); // Iflon- oder Stahlscheibe
}

/** Alu-Außenrohr mit Stützennut und Ausfallsicherung am Spindelende */
function rohr(s: Skizze, x: number, y1: number, y2: number): void {
  const [a, b] = y1 < y2 ? [y1, y2] : [y2, y1];
  s.rect(x - ROHR / 2, a, ROHR, b - a, T.alu, T.aluRand);
  s.linie(x + ROHR * 0.2, a + 20, x + ROHR * 0.2, b - 20, T.nut, 1.2);
  s.linie(x - ROHR * 0.2, a + 20, x - ROHR * 0.2, b - 20, T.nut, 1.2);
}

/**
 * TITAN HV von yFuss (OK Unterlage) bis yKopf (UK Auflager), lotrecht bei x.
 * Spindel oben (Standard) oder unten; bei zusammengesetzten Stützen mit Stoß (Aufstock-Klammern) bzw. Zusatzspindel.
 */
export function titanStuetze(s: Skizze, x: number, yFuss: number, yKopf: number, form: TitanForm = 'einzel', spindelOben = true): void {
  const H = yKopf - yFuss;
  const spLaenge = Math.min(Math.max(H * 0.18, 250), 900); // sichtbare Spindel (schematisch)
  // Fuß: Platte des Rohres bzw. Zusatzspindel
  let yRohrA = yFuss + 10;
  if (form === 'zusatzspindel' || !spindelOben) {
    platte(s, x, yFuss, true);
    const ys = yFuss + 10 + spLaenge;
    spindel(s, x, yFuss + 10, ys + 40);
    wirbelmutter(s, x, ys, false);
    yRohrA = ys + 6;
    if (form === 'zusatzspindel') {
      s.rect(x - ROHR / 2 - 18, yRohrA + 20, 18, 60, T.dunkel, T.dunkel); // Spindelhalterungen
      s.rect(x + ROHR / 2, yRohrA + 20, 18, 60, T.dunkel, T.dunkel);
    }
  } else platte(s, x, yFuss, true);
  // Kopf
  let yRohrE = yKopf - 10;
  if (spindelOben || form === 'zusatzspindel') {
    platte(s, x, yKopf, false);
    const ys = yKopf - 10 - spLaenge;
    spindel(s, x, ys - 40, yKopf - 10);
    wirbelmutter(s, x, ys, true);
    yRohrE = ys - 6;
  } else platte(s, x, yKopf, false);
  if (form === 'aufstockung' || form === 'zwei') {
    const yStoss = yRohrA + (yRohrE - yRohrA) * (form === 'zwei' ? 0.5 : 0.35);
    rohr(s, x, yRohrA, yStoss - 10);
    rohr(s, x, yStoss + 10, yRohrE);
    s.rect(x - PL / 2, yStoss - 10, PL, 20, T.platte, T.dunkel); // Kopfplatten am Stoß
    for (const r of [-1, 1]) s.rect(x + r * (PL / 2) - (r > 0 ? 0 : 30), yStoss - 45, 30, 90, T.dunkel, T.dunkel); // Aufstock-Klammern HV
  } else rohr(s, x, yRohrA, yRohrE);
  // Ausfallsicherung (Bügel am Rohrende zur Spindel)
  const ya = spindelOben || form === 'zusatzspindel' ? yRohrE : yRohrA;
  s.rect(x + ROHR / 2 - 4, ya - (spindelOben ? 50 : -10), 14, 40, T.dunkel, T.dunkel);
}

/** TITAN HV von oben: Platte mit Lochraster und Rohr */
export function titanOben(s: Skizze, x: number, y: number): void {
  s.rect(x - PL / 2, y - PL / 2, PL, PL, T.platte, T.dunkel);
  for (const dx of [-45, 45]) for (const dy of [-45, 45]) s.kreis(x + dx, y + dy, 7, '#f3f4f6');
  s.kreis(x, y, ROHR / 2, T.alu, T.aluRand);
  s.kreis(x, y, SP / 2, T.stahl, T.dunkel);
}

/** Form der zusammengesetzten Stütze aus dem Namen der Ausführung (titanhv.ts) */
export function titanForm(name: string): TitanForm {
  if (name.includes('Aufstockung')) return 'aufstockung';
  if (name.includes('Zusatzspindel')) return 'zusatzspindel';
  if (name.startsWith('2 ×')) return 'zwei';
  return 'einzel';
}
