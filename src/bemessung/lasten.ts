// Lastermittlung für Decken- und Wandabstützungen.
import { GAMMA_G, GAMMA_Q, NUTZLASTEN, type NutzlastId } from './material';

export interface Schicht {
  name: string;
  /** Dicke in cm */
  dickeCm: number;
  /** Wichte in kN/m³ */
  wichte: number;
}

export interface DeckenlastEingabe {
  /** Schichten einer Decke (tragende Decke + Fußbodenaufbau) */
  schichten: Schicht[];
  /** Anzahl der von der Abstützung zu tragenden Decken (mit diesem Aufbau) */
  anzahlDecken: number;
  /** Schutt-/Trümmerauflast: Höhe in cm und Wichte in kN/m³ */
  schuttHoeheCm: number;
  schuttWichte: number;
  nutzlast: NutzlastId;
  /** zusätzliche ständige Last in kN/m² (z. B. Ausbau, abgehängte Decke) */
  zusatzG: number;
}

export interface Flaechenlast {
  /** charakteristisch, kN/m² */
  gk: number;
  qk: number;
  /** Gebrauchslast gk + qk */
  ek: number;
  /** Bemessungswert 1,35 gk + 1,5 qk */
  ed: number;
  aufschluesselung: { name: string; wert: number }[];
}

export function deckenlast(e: DeckenlastEingabe): Flaechenlast {
  const auf: { name: string; wert: number }[] = [];
  let decke = 0;
  for (const s of e.schichten) {
    const w = (s.dickeCm / 100) * s.wichte;
    decke += w;
    auf.push({ name: `${s.name} (${s.dickeCm} cm × ${s.wichte} kN/m³)`, wert: w });
  }
  const n = Math.max(1, Math.round(e.anzahlDecken));
  let gk = decke * n;
  if (n > 1) auf.push({ name: `× ${n} abzutragende Decken`, wert: decke * (n - 1) });
  const schutt = (e.schuttHoeheCm / 100) * e.schuttWichte;
  if (schutt > 0) auf.push({ name: `Schutt (${e.schuttHoeheCm} cm × ${e.schuttWichte} kN/m³)`, wert: schutt });
  gk += schutt;
  if (e.zusatzG > 0) {
    auf.push({ name: 'zusätzliche ständige Last', wert: e.zusatzG });
    gk += e.zusatzG;
  }
  const qk = NUTZLASTEN[e.nutzlast].wert;
  if (qk > 0) auf.push({ name: `Nutzlast: ${NUTZLASTEN[e.nutzlast].name}`, wert: qk });
  return { gk, qk, ek: gk + qk, ed: GAMMA_G * gk + GAMMA_Q * qk, aufschluesselung: auf };
}

// ---------------- Wind ----------------
// Vereinfachte Böengeschwindigkeitsdrücke DIN EN 1991-1-4/NA Tab. NA.B.3 (Binnenland), kN/m²
// Zeilen: h ≤ 1000 cm, 1000 < h ≤ 1800 cm, 1800 < h ≤ 2500 cm.
export const QP_BINNENLAND: Record<1 | 2 | 3 | 4, [number, number, number]> = {
  1: [0.5, 0.65, 0.75],
  2: [0.65, 0.8, 0.9],
  3: [0.8, 0.95, 1.1],
  4: [0.95, 1.15, 1.3],
};

export function qp(windzone: 1 | 2 | 3 | 4, gebaeudehoeheM: number): number | null {
  const r = QP_BINNENLAND[windzone];
  if (gebaeudehoeheM <= 10) return r[0];
  if (gebaeudehoeheM <= 18) return r[1];
  if (gebaeudehoeheM <= 25) return r[2];
  return null;
}

/**
 * Netto-Druckbeiwerte für die nach außen wirkende Windlast auf die abzustützende Wand.
 *  - Gebäudewand: |cpe,1| Bereich A = 1,4 (DIN EN 1991-1-4/NA Tab. NA.1) + Innendruck cpi = +0,2
 *    (EN 1991-1-4 7.2.9 (6), ungünstigerer Wert) → 1,6
 *  - freistehende Wand: EN 1991-1-4 Tab. 7.9, Bereich A, l/h ≥ 10 → 3,4 (ungünstigster Tabellenwert)
 */
export const CP_NETTO = {
  gebaeude: { name: 'Außenwand eines Gebäudes (cp,net 1,6)', wert: 1.6 },
  freistehend: { name: 'freistehende Wand / Giebel ohne Gebäude dahinter (cp,net 3,4)', wert: 3.4 },
  keiner: { name: 'kein Wind (Wand allseitig geschützt)', wert: 0 },
} as const;
export type CpId = keyof typeof CP_NETTO;

export interface WandlastEingabe {
  /** Wandhöhe über Fußpunkt der Abstützung in mm */
  hoehe: number;
  /** Wanddicke in mm */
  dicke: number;
  /** Wichte kN/m³ */
  wichte: number;
  /** Auslenkung (Schiefstellung) am Wandkopf in mm */
  auslenkung: number;
  /** Mindesthorizontallast in % der Wandlast (FEMA: 2 %, bei Nachbeben/Erschütterungen 10 %) */
  mindestProzent: number;
  windzone: 1 | 2 | 3 | 4;
  /** Gebäudehöhe für qp in m */
  gebaeudehoeheM: number;
  cp: CpId;
}

export interface Wandlast {
  /** Wandgewicht je m Wandlänge in kN/m */
  gewicht: number;
  /** Kippmoment aus Schiefstellung je m (kNm/m), charakteristisch */
  mSchief: number;
  /** Mindesthorizontallast je m (kN/m) – als Kraft in Wandmitte */
  hMin: number;
  /** Winddruck in kN/m² (qp · cp,net) */
  w: number;
  qp: number | null;
}

/** Charakteristische Wandeinwirkungen je Meter Wandlänge. */
export function wandlast(e: WandlastEingabe): Wandlast {
  const gewicht = (e.hoehe / 1000) * (e.dicke / 1000) * e.wichte; // kN/m
  // Starre Wand, Drehung um den Fußpunkt; Schwerpunkt in halber Höhe ist um δ/2 ausgelenkt.
  // Rückstellender Anteil aus der Wanddicke wird nicht angesetzt (Fuge gerissen) → sichere Seite.
  const mSchief = gewicht * (e.auslenkung / 1000) / 2; // kNm/m
  const hMin = (gewicht * e.mindestProzent) / 100;
  const q = qp(e.windzone, e.gebaeudehoeheM);
  const w = (q ?? 0) * CP_NETTO[e.cp].wert;
  return { gewicht, mSchief, hMin, w, qp: q };
}
