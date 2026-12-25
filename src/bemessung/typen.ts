// Gemeinsame Ergebnisstrukturen aller Abstützarten.

export interface Nachweis {
  titel: string;
  /** Einwirkung (Bemessungswert bzw. Gebrauchslast, siehe `art`) */
  ed: number;
  /** Widerstand */
  rd: number;
  einheit: string;
  /** EC5 = Bemessungsniveau (γ-fach), HB = Handbuch-/Herstellerwert gegen Gebrauchslast */
  art: 'EC5' | 'HB' | 'Geometrie' | 'Boden';
  quelle: string;
  detail?: string;
}

export const ausnutzung = (n: Nachweis): number => (n.rd > 0 ? n.ed / n.rd : Infinity);

export interface Hinweis {
  stufe: 'info' | 'warnung' | 'fehler';
  text: string;
}

export interface Position {
  pos: string;
  bezeichnung: string;
  /** z. B. „14/14 cm“ */
  querschnitt: string;
  /** Länge in mm (Zuschnitt), 0 = Stückgut */
  laenge: number;
  anzahl: number;
  bemerkung?: string;
}

export interface Bohrung {
  bauteil: string;
  lage: string;
  durchmesser: number;
  tiefe: string;
  anzahl: number;
  verbindungsmittel: string;
}

export interface Baugruppe {
  name: string;
  /** wie oft die Baugruppe gebaut wird */
  anzahl: number;
  teile: { pos: string; anzahl: number }[];
}

/** Bohrung in einem Bauteil (Zuschnittkarte, Issue #9); x in mm vom linken Ende der Ansicht, in der Achse */
export interface TeilBohrung {
  x: number;
  /** Bohrdurchmesser in mm */
  d: number;
}

/**
 * Zuschnittkarte eines Bauteils (Issue #9) – dieselben Werte wie Zuschnitt und Bohrungen, als Zahlen.
 * Ansicht: Bauteil waagerecht, x längs (mm, 0 = linkes Ende), y quer (mm, 0 = Mittellinie, oben positiv).
 */
export interface Teilkarte {
  /** Position der Materialliste */
  pos: string;
  /** Länge für die Bemaßung (mm), z. B. auf der Mittellinie */
  laenge: number;
  /** Beschriftung der Längenbemaßung (Standard „Länge …“) */
  laengeText?: string;
  /** Maß quer zur Achse in der Ansicht (mm) */
  hoehe: number;
  /** eigene Kontur (Klaue, Gehrung); sonst Rechteck laenge × hoehe */
  umriss?: [number, number][];
  /** Bezeichnung der Enden in der Ansicht */
  links?: string;
  rechts?: string;
  /** Maße, Winkel und Sägeeinstellung */
  angaben: Kennwert[];
  /** zusätzliche Bemaßung der Kanten (y-Lage, x von, x bis, Text) */
  kanten?: { y: number; x1: number; x2: number; text: string }[];
  /** Winkelangaben an Punkten der Kontur */
  winkel?: { x: number; y: number; text: string; anker?: 'start' | 'end' }[];
  bohrungen?: TeilBohrung[];
  /** Anrisse quer zur Achse (z. B. Stützenachsen), x in mm vom linken Ende */
  anrisse?: number[];
  /** Tiefe und Verbindungsmittel der Bohrungen */
  bohrTiefe?: string;
  bohrMittel?: string;
  /** Bohrungen ohne feste Lage (nur Text) */
  bohrText?: string;
  hinweis?: string;
}

export interface Kennwert {
  name: string;
  wert: string;
}

export interface Ergebnis {
  titel: string;
  kennwerte: Kennwert[];
  nachweise: Nachweis[];
  hinweise: Hinweis[];
  material: Position[];
  zuschnitt: string[];
  bohrungen: Bohrung[];
  montage: string[];
  /** maschinenlesbare Eckwerte (Anzahlen, Kräfte in N) für Vergleich und Tragfähigkeit */
  werte?: Record<string, number>;
  /** Vormontage-Baugruppen (Issue #5): Teile mit Positionsnummer der Materialliste und Anzahl je Baugruppe */
  baugruppen?: Baugruppe[];
  /** Zuschnittkarten je Bauteil (Issue #9); Holzpositionen ohne Eintrag erhalten eine einfache Karte */
  teile?: Teilkarte[];
  /** SVG-Quelltext der Montageskizze(n) */
  zeichnungen: { titel: string; svg: string }[];
}

export function gesamtOk(e: Ergebnis): boolean {
  return e.nachweise.every((n) => ausnutzung(n) <= 1.0 + 1e-9) && !e.hinweise.some((h) => h.stufe === 'fehler');
}

// ---------- Formatierung ----------
/** Normfallbeschleunigung g_n = 9,80665 m/s² (DIN 1305, 3. CGPM 1901): 1 t Masse ≙ 9,80665 kN Gewichtskraft. */
export const G_N = 9.80665;
export type LastEinheit = 'kN' | 'kN/m' | 'kN/m²' | 'kNm' | 'kNm/m';
const T_EINHEIT: Record<LastEinheit, string> = { kN: 't', 'kN/m': 't/m', 'kN/m²': 't/m²', kNm: 't·m', 'kNm/m': 't·m/m' };
/**
 * Lastwert in kN-Einheiten als t-Angabe in Klammern, z. B. „(1,22 t)“. Stellen: ab 100 t eine, ab 1 t zwei, darunter drei.
 * `ab = true` rundet ab (für aufnehmbare Lasten, damit die t-Angabe nie über dem nachgewiesenen Wert liegt).
 */
export function inT(wertKN: number, einheit: LastEinheit, ab = false): string {
  const t = wertKN / G_N;
  const st = Math.abs(t) >= 100 ? 1 : Math.abs(t) >= 1 ? 2 : 3;
  const f = 10 ** st;
  const v = ab ? Math.floor(t * f + 1e-9) / f : t;
  return ` (${v.toLocaleString('de-DE', { minimumFractionDigits: st, maximumFractionDigits: st })} ${T_EINHEIT[einheit]})`;
}
/** Lastwert mit Einheit und t-Angabe, z. B. „12,00 kN/m² (1,224 t/m²)“ */
export const last = (wertKN: number, einheit: LastEinheit, st = 2, ab = false): string =>
  `${wertKN.toLocaleString('de-DE', { minimumFractionDigits: st, maximumFractionDigits: st })} ${einheit}${inT(wertKN, einheit, ab)}`;
/** Kraft in N als „x kN (y t)“ */
export const kN = (n: number, st = 1, ab = false): string => last(n / 1000, 'kN', st, ab);
/**
 * Länge für die Ausgabe – alle Maße in cm (Issue #21). `st` sind die früheren Nachkommastellen in m:
 * 2 → ganze cm, 3 → cm mit einer Nachkommastelle (mm-genau).
 */
export const m = (mm: number, st = 2): string => {
  const n = Math.max(0, st - 2);
  return `${(mm / 10).toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n })} cm`;
};
export const cm = (mm: number, st = 1): string => `${(mm / 10).toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: st })} cm`;
export const zahl = (x: number, st = 2): string => x.toLocaleString('de-DE', { minimumFractionDigits: st, maximumFractionDigits: st });
export const grad = (x: number, st = 1): string => `${x.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: st })}°`;

export const RAD = Math.PI / 180;
