// Schnellabstützung PKW mit EGS-Teilen (Issue #12) nach dem Ausbildungshandbuch EGS der THW-Leitung (09/2019).
// Nur Zahlenwerte mit Quelle, Texte in eigenen Worten.

import { kN, m, zahl, type Ergebnis, type Hinweis, type Nachweis, type Position } from './typen';
import { FARBE, Skizze } from './zeichnung';
import { EGS_MASS, EGS_VERMERK, EgsZeichner } from './egsteile';

/**
 * Belastbarkeit je Schnellabstützung (Gebrauchslast). EGS 2019, Schnellabstützung PKW: Statikskizze „P = 10“ – dort mit der Einheit kN/m²,
 * die für eine Einzelstütze nicht passt; EGS-Handbuch 2005 (S. IV/16): „bis maximal 10 kN“. Angesetzt: 10 kN je Abstützung.
 */
export const PKW_KN = 10;
/** größte Stiellänge (EGS 2019: max. 200 cm) */
export const PKW_STIEL_MAX = 2000;

export interface PkwEingabe {
  /** abzustützende Last in kN (Gebrauchslast, geschätzt) */
  last: number;
  /** Vertikalstiel 1500 oder 2000 mm */
  stiel: number;
  /** Zurrgurte je Abstützung (1 oder 2) */
  gurte: number;
  /** feste Anzahl (Last unbekannt) */
  fest?: number;
}

export function berechnePkw(e: PkwEingabe): Ergebnis {
  const hinweise: Hinweis[] = [];
  const n = e.fest ?? Math.max(1, Math.ceil(e.last / PKW_KN - 1e-9));
  const je = e.last / n;
  const nachweise: Nachweis[] = [
    { titel: 'Last je Schnellabstützung', ed: je * 1000, rd: PKW_KN * 1000, einheit: 'N', art: 'HB', quelle: 'Ausbildungshandbuch EGS 2019, Schnellabstützung PKW (P = 10; Einheit dort kN/m²) und EGS-Handbuch 2005 S. IV/16 (max. 10 kN)' },
    { titel: 'Länge des Vertikalstiels', ed: e.stiel, rd: PKW_STIEL_MAX, einheit: 'mm', art: 'Geometrie', quelle: 'Ausbildungshandbuch EGS 2019 (max. 200 cm)' },
  ];
  hinweise.push({ stufe: 'warnung', text: 'Die Belastbarkeit hängt vom Festpunkt am Fahrzeug ab: Gewinderohr nur an tragende Teile setzen (z. B. Rahmen, Säule, Querlenker). Verkleidungen und nichttragende Teile können durchstoßen werden.' });
  hinweise.push({ stufe: 'warnung', text: 'Fahrzeug vor dem Ansetzen bis zur Spielfreiheit unterfüttern; die Gegenseite gegen Umkippen sichern (z. B. Keile), ohne die Rettung zu behindern.' });
  hinweise.push({ stufe: 'warnung', text: `Zurrgurt zum Fahrzeug nur leicht spannen – zu starkes Spannen kann das Fahrzeug umziehen. ${e.gurte >= 2 ? 'Zwei Gurte verhindern das seitliche Verrutschen der Fußplatte.' : 'Mit nur einem Gurt die Fußplatte zusätzlich sichern (z. B. Erdnagel) – zwei Gurte sind besser.'}` });
  hinweise.push({ stufe: 'info', text: 'Die obere Mutter des Gewinderohrs drucklos bis an das Fahrzeug heranschrauben, damit der Dorn nicht durchstößt. Während der Arbeiten die Abstützung ständig beobachten und bei Bedarf nachstellen.' });
  hinweise.push({ stufe: 'info', text: 'Die Last ist vor Ort abzuschätzen (Anteil des Fahrzeuggewichts, der über die Abstützungen gehalten wird). Bei Bedarf weitere Schnellabstützungen ansetzen. Ausbildungsunterlagen „Retten aus Fahrzeugen“ beachten.' });

  const mat: Position[] = [
    { pos: 'P1', bezeichnung: 'Gewindefußplatte schwenkbar mit Schäkel', querschnitt: 'EGS', laenge: 0, anzahl: n },
    { pos: 'P2', bezeichnung: `Vertikalstiel ${e.stiel / 10}`, querschnitt: 'EGS', laenge: 0, anzahl: n, bemerkung: 'Rohrverbinder entfernen' },
    { pos: 'P3', bezeichnung: 'EGS-Gewinderohr', querschnitt: 'EGS', laenge: 0, anzahl: n },
    { pos: 'P4', bezeichnung: 'Zurrgurt 2000 daN', querschnitt: 'EGS', laenge: 0, anzahl: n * e.gurte },
    { pos: 'P5', bezeichnung: 'Unterlegholz, Kantholz, Keile, ggf. Erdnägel', querschnitt: '–', laenge: 0, anzahl: 0 },
  ];
  return {
    titel: `Schnellabstützung PKW (EGS) – ${n} Abstützung${n > 1 ? 'en' : ''}`,
    kennwerte: [
      { name: 'Schnellabstützungen', wert: String(n) },
      { name: 'Last je Abstützung (Gebrauchslast)', wert: `${kN(je * 1000)} (zulässig ${zahl(PKW_KN, 0)} kN)` },
      { name: 'Vertikalstiel / Zurrgurte', wert: `${e.stiel / 10} cm / ${e.gurte} je Abstützung` },
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: ['Systemteile, kein Zuschnitt.'],
    bohrungen: [],
    montage: [
      'Reststandsicherheit des Fahrzeugs bewerten, bei Bedarf durch Einsatzkräfte stabilisieren; Last bis zur Spielfreiheit unterfüttern.',
      'Rohrverbinder aus dem Vertikalstiel entfernen; Spindeln des Gewinderohrs ins obere Drittel drehen.',
      'Gewinderohr mit der langen Seite in den Stiel stecken, unten die schwenkbare Gewindefußplatte mit Schäkel anordnen.',
      'Festpunkt am Fahrzeug wählen und die Abstützung dort ansetzen; obere Mutter drucklos heranschrauben.',
      'Untergrund unter der Fußplatte prüfen, ggf. unterbauen; Fußplatte mit Zurrgurt(en) zum Fahrzeug abspannen und nur leicht spannen.',
      'Gegenseite gegen Umkippen sichern; Abstützung während der Arbeiten ständig beobachten.',
      'Abbau in umgekehrter Reihenfolge; Gurte nach Kontakt mit Betriebsstoffen prüfen und ggf. aussondern.',
    ],
    werte: { anzahl: n },
    zeichnungen: [
      { titel: 'Seitenansicht Schnellabstützung PKW', svg: zeichne(e) },
      { titel: 'Vorderansicht Schnellabstützung PKW', svg: zeichneVorne(e, n) },
      { titel: 'Draufsicht Schnellabstützung PKW', svg: zeichneOben(e, n) },
    ],
  };
}

// Schematische Geometrie: Fahrzeug auf der Seite liegend, Abstützung unter 55° (nicht vorgegeben), Fahrzeuglänge 450 cm
const PKW_LAENGE = 4500;
const PKW_FUSS = 1400; // Abstand Fußplatte von der Bezugslinie
const PKW_WINKEL = (55 * Math.PI) / 180;

function kopfpunkt(e: PkwEingabe): [number, number] {
  const L = e.stiel + EGS_MASS.gewinderohr + 300;
  return [PKW_FUSS - L * Math.cos(PKW_WINKEL), 60 + L * Math.sin(PKW_WINKEL)];
}

/** eine Schnellabstützung von Fuß (fx, fy) zum Festpunkt (kx, ky): Gewindefußplatte schwenkbar mit Schäkel, Stiel, Gewinderohr */
function abstuetzung(z: EgsZeichner, e: PkwEingabe, fx: number, fy: number, kx: number, ky: number): void {
  const l = Math.hypot(kx - fx, ky - fy) || 1;
  const ux = (kx - fx) / l;
  const uy = (ky - fy) / l;
  const p = (d: number): [number, number] => [fx + ux * d, fy + uy * d];
  z.s.rect(fx - EGS_MASS.platte / 2, fy, EGS_MASS.platte, 10, '#7d8792', '#4b5563');
  z.s.kreis(fx, fy + 40, 32, '#7d8792', '#4b5563'); // Gelenk (schematisch)
  z.s.kreis(fx + 130, fy + 45, 26, 'none', '#39424d'); // Schäkel
  const [s1x, s1y] = p(300);
  z.rohr(fx, fy + 40, s1x, s1y, EGS_MASS.spindel, '#aab2bb');
  const [s2x, s2y] = p(300 + e.stiel);
  z.rohr(s1x, s1y, s2x, s2y);
  for (let d = 300 + 250; d < 300 + e.stiel - 50; d += EGS_MASS.raster) {
    const [cx, cy] = p(d);
    z.rohr(cx - ux * 9, cy - uy * 9, cx + ux * 9, cy + uy * 9, EGS_MASS.scheibe, '#9aa3ad');
  }
  const [s3x, s3y] = p(l - 60);
  z.rohr(s2x, s2y, s3x, s3y, EGS_MASS.spindel, '#aab2bb');
  const [mx, my] = p(l - 160);
  z.rohr(mx - ux * 15, my - uy * 15, mx + ux * 15, my + uy * 15, 90, '#39424d');
  z.s.poly([[s3x - uy * 20, s3y + ux * 20], [kx, ky], [s3x + uy * 20, s3y - ux * 20]], '#39424d', '#39424d', 0.5); // Dorn
}

/** Umriss des liegenden Fahrzeugs in der Seitenansicht so, dass der Festpunkt auf seiner Kante liegt (schematisch) */
function fahrzeug(e: PkwEingabe): { x0: number; xu: number; xo: number; h: number } {
  const [kx, ky] = kopfpunkt(e);
  const h = ky + 250;
  const xu = kx - 400;
  return { x0: kx - 1800, xu, xo: xu + (400 * h) / ky, h };
}

function fahrzeugSeite(s: Skizze, e: PkwEingabe): void {
  const f = fahrzeug(e);
  s.poly([[f.x0, 0], [f.xu, 0], [f.xo, f.h], [f.x0 + 300, f.h]], '#c7cbd3', FARBE.wandRand);
}

/** Seitenansicht (quer zur Fahrzeuglängsachse) */
function zeichne(e: PkwEingabe): string {
  const s = new Skizze(1.0);
  const z = new EgsZeichner(s);
  const [kx, ky] = kopfpunkt(e);
  const fz = fahrzeug(e);
  s.boden(fz.x0 - 200, 2600, 0);
  fahrzeugSeite(s, e);
  z.holz(PKW_FUSS - 200, 0, 400, 50);
  s.linie(PKW_FUSS + 130, 95, fz.xu + 60, 300, '#c46a00', 2);
  abstuetzung(z, e, PKW_FUSS, 50, kx, ky);
  s.kreis(kx, ky, 40, FARBE.warn);
  s.text(kx - 80, ky + 120, 'Festpunkt (tragendes Teil)', { anker: 'end', groesse: 0.8 });
  z.marke(PKW_FUSS - 40, 60, 'P1', PKW_FUSS + 400, -250);
  const m2 = (d: number): [number, number] => [PKW_FUSS + (kx - PKW_FUSS) * d, 50 + (ky - 50) * d];
  const [ax, ay] = m2(0.45);
  z.marke(ax, ay, 'P2', ax + 500, ay + 100);
  const [bx, by] = m2(0.88);
  z.marke(bx, by, 'P3', bx + 450, by + 150);
  z.marke((fz.xu + PKW_FUSS) / 2, 200, 'P4', (fz.xu + PKW_FUSS) / 2, -250);
  s.text(2500, -500, EGS_VERMERK, { anker: 'end', groesse: 0.7 });
  return s.svg(0.06);
}

/** Vorderansicht (in Richtung der Abstützungen auf das Fahrzeug gesehen) */
function zeichneVorne(e: PkwEingabe, n: number): string {
  const s = new Skizze(1.0);
  const z = new EgsZeichner(s);
  const [, ky] = kopfpunkt(e);
  const L = PKW_LAENGE;
  s.boden(-500, L + 500, 0);
  s.rect(0, 0, L, fahrzeug(e).h, '#c7cbd3', FARBE.wandRand);
  s.text(L / 2, fahrzeug(e).h + 150, 'Fahrzeug (liegend), schematisch', { groesse: 0.8 });
  for (let i = 0; i < n; i++) {
    const x = ((i + 1) * L) / (n + 1);
    z.holz(x - 200, 0, 400, 50);
    for (const r of e.gurte >= 2 ? [-1, 1] : [1]) s.linie(x + r * 60, 90, x + r * 600, 350, '#c46a00', 2);
    abstuetzung(z, e, x, 50, x, ky);
    s.kreis(x, ky, 40, FARBE.warn);
  }
  const x1 = L / (n + 1);
  z.marke(x1 + 400, 300, 'P4', x1 + 750, -250);
  s.text(L + 500, -500, EGS_VERMERK, { anker: 'end', groesse: 0.7 });
  return s.svg(0.06);
}

/** Draufsicht: Lage der Abstützungen und Gurte am Fahrzeug */
function zeichneOben(e: PkwEingabe, n: number): string {
  const s = new Skizze(1.0);
  const z = new EgsZeichner(s);
  const [kx] = kopfpunkt(e);
  const L = PKW_LAENGE;
  const fz = fahrzeug(e);
  const yHinten = fz.x0;
  const yVorn = Math.max(fz.xo, fz.xu);
  s.rect(0, yHinten, L, yVorn - yHinten, '#c7cbd3', FARBE.wandRand);
  s.text(L / 2, (yHinten + fz.xu) / 2, 'Fahrzeug (liegend)', { groesse: 0.8 });
  for (let i = 0; i < n; i++) {
    const x = ((i + 1) * L) / (n + 1);
    z.holz(x - 200, PKW_FUSS - 200, 400, 400);
    for (const r of e.gurte >= 2 ? [-1, 1] : [1]) s.linie(x + r * 40, PKW_FUSS - 60, x + r * 600, fz.xu, '#c46a00', 2);
    z.rohr(x, PKW_FUSS, x, kx);
    s.rect(x - EGS_MASS.platte / 2, PKW_FUSS - EGS_MASS.platte / 2, EGS_MASS.platte, EGS_MASS.platte, '#7d8792', '#4b5563');
    s.kreis(x, kx, 40, FARBE.warn);
  }
  if (n > 1) s.mass(L / (n + 1), PKW_FUSS + 300, (2 * L) / (n + 1), PKW_FUSS + 300, 250, `≈ ${m(L / (n + 1), 1)}`);
  s.text(L, yHinten - 300, `${EGS_VERMERK}; Abstände schematisch`, { anker: 'end', groesse: 0.7 });
  return s.svg(0.06);
}
