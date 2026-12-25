// Tragfähigkeit bei unbekannter Last (Issue #4).
// Bei fester Aufteilung wird die Last so lange gesteigert, bis der erste Nachweis (EC5, Handbuch, Boden) oder
// eine lastabhängige Fehlermeldung greift. Alle Nachweise wachsen mit der Last monoton; daher genügt eine Intervallsuche.
// Unbekannte Zusammensetzung der Last: vollständig als veränderliche Last angesetzt (γ_Q = 1,5 > γ_G = 1,35) –
// so liegt jede tatsächliche Mischung aus ständiger und veränderlicher Last auf der sicheren Seite.
import { gesamtOk, type Ergebnis } from './typen';

export interface Grenzlast {
  /** größte Last, bei der alle Nachweise erfüllt sind (auf 3 gültige Stellen abgerundet) */
  wert: number;
  ergebnis: Ergebnis;
}

const abrunden = (x: number): number => {
  if (!(x > 0)) return 0;
  const s = Math.pow(10, Math.floor(Math.log10(x)) - 2);
  return Math.floor(x / s) * s;
};

/**
 * Sucht die größte Last x, für die `rechne(x)` alle Nachweise erfüllt.
 * Gibt null zurück, wenn die Abstützung schon ohne nennenswerte Last nicht nachweisbar ist.
 */
export function groessteLast(rechne: (x: number) => Ergebnis, start = 1): Grenzlast | null {
  const ok = (x: number): boolean => gesamtOk(rechne(x));
  const klein = start * 1e-6;
  if (!ok(klein)) return null;
  let unten = klein;
  let oben = start;
  let schritte = 0;
  while (ok(oben)) {
    unten = oben;
    oben *= 2;
    if (++schritte > 60) break; // praktisch unbegrenzt tragfähig – Abbruch
  }
  for (let i = 0; i < 60 && (oben - unten) / oben > 1e-5; i++) {
    const mitte = (unten + oben) / 2;
    if (ok(mitte)) unten = mitte;
    else oben = mitte;
  }
  let wert = abrunden(unten);
  if (!ok(wert)) wert = unten; // Rundung darf nie über die Grenze führen
  return { wert, ergebnis: rechne(wert) };
}
