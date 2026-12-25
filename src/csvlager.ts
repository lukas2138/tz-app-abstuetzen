// Holzlager und EGS-Lager als CSV-Datei einlesen und speichern (Issue #19).
// Aufbau: erste Zeile Spaltenköpfe, Trennzeichen Semikolon (Komma oder Tabulator werden erkannt), Dezimalkomma oder -punkt.
// Die Beispieldateien liegen gleichlautend in public/beispiele/ (test/csvlager.test.ts prüft das).
import type { Lagerholz } from './schnitt';
import type { Position } from './bemessung/typen';
import { EGS_GEWICHTE } from './gewicht';

export interface EgsLagerteil {
  id: string;
  teil: string;
  anzahl: number;
  bemerkung: string;
}

export interface CsvErgebnis<T> {
  eintraege: T[];
  /** Meldungen je Zeile (übersprungene oder unklare Zeilen) */
  meldungen: string[];
}

export const BEISPIEL_HOLZLAGER = `Breite_cm;Hoehe_cm;Laenge_cm;Anzahl;Bemerkung
10;10;400;12;Stempel
12;12;500;8;
14;16;450;4;Unterzug
20;24;600;2;Streichbalken
4,5;24;400;10;Bohlen für Verschwertung
`;

export const BEISPIEL_EGSLAGER = `Teil;Anzahl;Bemerkung
Anfangsstück;16;
Gewindefußplatte 40 cm;32;
Gewindefußplatte 60 cm;16;
Vertikalstiel 100;8;
Vertikalstiel 150;4;
Vertikalstiel 200;16;
Vertikalstiel 300;4;
Riegel 100;40;
Riegel 200;20;
Vertikaldiagonale 100 × H;16;
Vertikaldiagonale 200 × H;16;
Fußplattenadapter;4;
Fußplattenkonsole;8;
Gewindefußplatte schwenkbar mit Schäkel;4;Schnellabstützung PKW
EGS-Gewinderohr;4;
Zurrgurt 2000 daN;8;
`;

/** Bekannte Teilebezeichnungen (wie in der Materialliste) – Vorschlagsliste im EGS-Lager */
export const EGS_TEILE: string[] = [...Object.keys(EGS_GEWICHTE).filter((t) => !t.startsWith('Kopfplatte')), 'Schraube mit Mutter (Stielsicherung)'];

/** CSV-Text in Zeilen und Felder zerlegen (Anführungszeichen nach RFC 4180, Trennzeichen erkennen) */
export function csvZeilen(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, '');
  const erste = t.split(/\r?\n/, 1)[0] ?? '';
  const trenn = erste.includes(';') ? ';' : erste.includes('\t') ? '\t' : ',';
  const zeilen: string[][] = [];
  let feld = '';
  let zeile: string[] = [];
  let inQ = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (inQ) {
      if (c === '"' && t[i + 1] === '"') { feld += '"'; i++; }
      else if (c === '"') inQ = false;
      else feld += c;
    } else if (c === '"') inQ = true;
    else if (c === trenn) { zeile.push(feld); feld = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      zeile.push(feld); feld = '';
      zeilen.push(zeile); zeile = [];
    } else feld += c;
  }
  if (feld !== '' || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  return zeilen.map((z) => z.map((f) => f.trim())).filter((z) => z.some((f) => f !== ''));
}

const zahl = (s: string | undefined): number => {
  const t = (s ?? '').replace(/\s/g, '');
  if (!/^-?\d+([.,]\d+)?$/.test(t)) return NaN;
  return Number(t.replace(',', '.'));
};

/** Spaltenkopf vereinfachen: „Höhe [cm]“ → „hohecm“ */
const kopf = (s: string): string => s.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');

function spalten(kopfzeile: string[], namen: Record<string, string[]>): Record<string, number> {
  const k = kopfzeile.map(kopf);
  const r: Record<string, number> = {};
  for (const [schluessel, varianten] of Object.entries(namen)) {
    const i = k.findIndex((x) => varianten.some((v) => x === v || x.startsWith(v)));
    r[schluessel] = i;
  }
  return r;
}

const zahlText = (x: number): string => String(Math.round(x * 10) / 10).replace('.', ',');

let zaehler = 0;
const id = (): string => `csv${Date.now().toString(36)}${(zaehler++).toString(36)}`;

/** Holzlager: Spalten Breite_cm; Hoehe_cm; Laenge_cm; Anzahl; Bemerkung (Bemerkung freiwillig). Alte Dateien mit Laenge_m werden erkannt. */
export function holzlagerAusCsv(text: string): CsvErgebnis<Lagerholz> {
  const z = csvZeilen(text);
  const meldungen: string[] = [];
  if (!z.length) return { eintraege: [], meldungen: ['Die Datei ist leer.'] };
  const sp = spalten(z[0]!, { b: ['breite'], h: ['hohe', 'hoehe', 'dicke'], l: ['lange', 'laenge'], n: ['anzahl', 'stuck', 'stueck'], bem: ['bemerkung'] });
  if (sp.b! < 0 || sp.h! < 0 || sp.l! < 0 || sp.n! < 0) {
    return { eintraege: [], meldungen: ['Erste Zeile muss die Spaltenköpfe Breite_cm; Hoehe_cm; Laenge_cm; Anzahl (und optional Bemerkung) enthalten.'] };
  }
  // Länge in cm (Issue #21); nur ein Spaltenkopf wie „Laenge_m“ oder „Länge [m]“ bedeutet Meter
  const inMeter = /m$/.test(kopf(z[0]![sp.l!]!)) && !/cm$/.test(kopf(z[0]![sp.l!]!));
  const eintraege: Lagerholz[] = [];
  z.slice(1).forEach((r, i) => {
    const b = zahl(r[sp.b!]), h = zahl(r[sp.h!]), n = zahl(r[sp.n!]);
    const l = zahl(r[sp.l!]) / (inMeter ? 1 : 100); // intern in m
    if (!(b > 0 && h > 0 && l > 0 && n >= 0 && Number.isInteger(n))) {
      meldungen.push(`Zeile ${i + 2} übersprungen: Breite, Höhe und Länge müssen Zahlen größer 0 sein, Anzahl eine ganze Zahl.`);
      return;
    }
    if (b > 100 || h > 100) meldungen.push(`Zeile ${i + 2}: Querschnitt ${b}/${h} – Breite und Höhe in cm angeben.`);
    if (!inMeter && l < 0.3) meldungen.push(`Zeile ${i + 2}: Länge ${zahlText(l * 100)} cm – Länge in cm angeben.`);
    if (inMeter && l > 30) meldungen.push(`Zeile ${i + 2}: Länge ${zahlText(l)} m – Spalte Laenge_m enthält Meter.`);
    eintraege.push({ id: id(), b, h, laenge: l, anzahl: n, bemerkung: sp.bem! >= 0 ? (r[sp.bem!] ?? '').slice(0, 60) : '' });
  });
  return { eintraege, meldungen };
}

export function holzlagerZuCsv(h: Lagerholz[]): string {
  const f = (x: number): string => String(x).replace('.', ',');
  return ['Breite_cm;Hoehe_cm;Laenge_cm;Anzahl;Bemerkung', ...h.map((x) => [f(x.b), f(x.h), f(Math.round(x.laenge * 1000) / 10), String(x.anzahl), feldCsv(x.bemerkung)].join(';'))].join('\n') + '\n';
}

/** EGS-Lager: Spalten Teil; Anzahl; Bemerkung (Bemerkung freiwillig). Gleiche Teile werden zusammengezählt. */
export function egsLagerAusCsv(text: string): CsvErgebnis<EgsLagerteil> {
  const z = csvZeilen(text);
  const meldungen: string[] = [];
  if (!z.length) return { eintraege: [], meldungen: ['Die Datei ist leer.'] };
  const sp = spalten(z[0]!, { t: ['teil', 'bezeichnung'], n: ['anzahl', 'stuck', 'stueck', 'bestand'], bem: ['bemerkung'] });
  if (sp.t! < 0 || sp.n! < 0) return { eintraege: [], meldungen: ['Erste Zeile muss die Spaltenköpfe Teil; Anzahl (und optional Bemerkung) enthalten.'] };
  const eintraege: EgsLagerteil[] = [];
  const bekannt = new Set(EGS_TEILE.map(teilSchluessel));
  z.slice(1).forEach((r, i) => {
    const teil = (r[sp.t!] ?? '').trim();
    const n = zahl(r[sp.n!]);
    if (!teil || !(n >= 0 && Number.isInteger(n))) {
      meldungen.push(`Zeile ${i + 2} übersprungen: Teil fehlt oder Anzahl ist keine ganze Zahl.`);
      return;
    }
    if (!bekannt.has(teilSchluessel(teil))) meldungen.push(`Zeile ${i + 2}: „${teil}“ ist keine bekannte Teilebezeichnung – wird nur abgeglichen, wenn es genau so in der Materialliste steht.`);
    const da = eintraege.find((e) => teilSchluessel(e.teil) === teilSchluessel(teil));
    if (da) da.anzahl += n;
    else eintraege.push({ id: id(), teil, anzahl: n, bemerkung: sp.bem! >= 0 ? (r[sp.bem!] ?? '').slice(0, 60) : '' });
  });
  return { eintraege, meldungen };
}

export function egsLagerZuCsv(t: EgsLagerteil[]): string {
  return ['Teil;Anzahl;Bemerkung', ...t.map((x) => [feldCsv(x.teil), String(x.anzahl), feldCsv(x.bemerkung)].join(';'))].join('\n') + '\n';
}

function feldCsv(s: string): string {
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Vergleichsschlüssel einer Teilebezeichnung: ohne Zusatz in Klammern, Groß/klein, Leerzeichen, „x“ statt „×“ */
export function teilSchluessel(s: string): string {
  return s.replace(/\s*\([^)]*\)\s*$/, '').toLowerCase().replace(/×/g, 'x').replace(/\s+/g, ' ').trim();
}

export interface EgsAbgleich {
  zeilen: { pos: string; teil: string; bedarf: number; bestand: number; fehlt: number }[];
  fehltSumme: number;
}

/** Bedarf an EGS-Teilen (Materialliste, Querschnitt „EGS“) gegen den Bestand im EGS-Lager; gleiche Teile zusammengefasst */
export function egsAbgleich(material: Position[], lager: EgsLagerteil[]): EgsAbgleich | null {
  const egs = material.filter((p) => p.querschnitt === 'EGS' && p.anzahl > 0);
  if (!egs.length || !lager.length) return null;
  const bedarf = new Map<string, { pos: string[]; teil: string; n: number }>();
  for (const p of egs) {
    const k = teilSchluessel(p.bezeichnung);
    const b = bedarf.get(k);
    if (b) { b.n += p.anzahl; b.pos.push(p.pos); } else bedarf.set(k, { pos: [p.pos], teil: p.bezeichnung.replace(/\s*\([^)]*\)\s*$/, ''), n: p.anzahl });
  }
  const bestand = new Map<string, number>();
  for (const l of lager) bestand.set(teilSchluessel(l.teil), (bestand.get(teilSchluessel(l.teil)) ?? 0) + l.anzahl);
  const zeilen = [...bedarf.entries()].map(([k, b]) => {
    const da = bestand.get(k) ?? 0;
    return { pos: b.pos.join(', '), teil: b.teil, bedarf: b.n, bestand: da, fehlt: Math.max(0, b.n - da) };
  });
  return { zeilen, fehltSumme: zeilen.reduce((s, z) => s + z.fehlt, 0) };
}
