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
  /** SVG-Quelltext der Montageskizze(n) */
  zeichnungen: { titel: string; svg: string }[];
}

export function gesamtOk(e: Ergebnis): boolean {
  return e.nachweise.every((n) => ausnutzung(n) <= 1.0 + 1e-9) && !e.hinweise.some((h) => h.stufe === 'fehler');
}

// ---------- Formatierung ----------
export const kN = (n: number, st = 1): string => `${(n / 1000).toLocaleString('de-DE', { minimumFractionDigits: st, maximumFractionDigits: st })} kN`;
export const m = (mm: number, st = 2): string => `${(mm / 1000).toLocaleString('de-DE', { minimumFractionDigits: st, maximumFractionDigits: st })} m`;
export const cm = (mm: number, st = 1): string => `${(mm / 10).toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: st })} cm`;
export const zahl = (x: number, st = 2): string => x.toLocaleString('de-DE', { minimumFractionDigits: st, maximumFractionDigits: st });
export const grad = (x: number, st = 1): string => `${x.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: st })}°`;

export const RAD = Math.PI / 180;
