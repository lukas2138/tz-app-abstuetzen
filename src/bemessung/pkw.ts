// Schnellabstützung PKW mit EGS-Teilen (Issue #12) nach dem Ausbildungshandbuch EGS der THW-Leitung (09/2019).
// Nur Zahlenwerte mit Quelle, Texte in eigenen Worten.

import { kN, zahl, type Ergebnis, type Hinweis, type Nachweis, type Position } from './typen';
import { FARBE, Skizze } from './zeichnung';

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
    zeichnungen: [{ titel: 'Schnellabstützung PKW – Prinzip', svg: zeichne(e) }],
  };
}

function zeichne(e: PkwEingabe): string {
  const s = new Skizze(1.0);
  // Fahrzeug auf der Seite liegend, schematisch
  s.boden(-1800, 2600, 0);
  s.poly([[-1600, 0], [-200, 0], [100, 1500], [-1300, 1500]], '#c7cbd3', FARBE.wandRand);
  const fuss: [number, number] = [1400, 60];
  const a = (55 * Math.PI) / 180; // Neigung schematisch
  const L = e.stiel + 500;
  const kopf: [number, number] = [fuss[0] - L * Math.cos(a), fuss[1] + L * Math.sin(a)];
  s.balken(fuss[0], fuss[1], kopf[0], kopf[1], 60, FARBE.stahl);
  s.rect(fuss[0] - 150, 0, 300, 60, FARBE.holz);
  s.kreis(kopf[0], kopf[1], 45, FARBE.warn);
  s.linie(fuss[0], 40, -350, 300, '#c46a00', 2);
  s.text(kopf[0] - 80, kopf[1] + 120, 'Festpunkt', { anker: 'end', groesse: 0.8 });
  s.text((fuss[0] + kopf[0]) / 2 + 220, (fuss[1] + kopf[1]) / 2, `Stiel ${e.stiel / 10} + Gewinderohr`, { anker: 'start', groesse: 0.8 });
  s.text(500, 380, 'Zurrgurt (leicht gespannt)', { groesse: 0.8, farbe: '#c46a00' });
  s.text(2500, -300, 'schematisch', { anker: 'end', groesse: 0.75 });
  return s.svg(0.06);
}
