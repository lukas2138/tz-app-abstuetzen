// Kreuzholzstapel (Cribbing) – Praxishandbuch S. 50–56, 117–119; FEMA US&R SOG.
import { druckQuer } from './ec5';
import { PRODUKT } from './handbuch';
import { GAMMA_G, GAMMA_Q, HOELZER, kmod as kmodF, type HolzId, type Kled, type Nkl } from './material';
import { cm, kN, last, m, zahl, type Ergebnis, type Hinweis, type Nachweis, type Position } from './typen';
import { FARBE, Skizze } from './zeichnung';

export interface KreuzEingabe {
  /** charakteristische Lasten auf den Stapel in kN */
  gk: number;
  qk: number;
  holz: HolzId;
  nkl: Nkl;
  kled: Kled;
  /** Kantholz: b = Breite der Auflagefläche (liegend), h = Lagenhöhe, in mm */
  b: number;
  h: number;
  /** verfügbare Kantholzlänge in mm */
  holzLaenge: number;
  /** Höhe vom Untergrund bis Unterkante Bauteil in mm */
  hoehe: number;
  untergrund: 'beton' | 'boden';
  bodenSigmaRd: number;
  /** feste Stapelgröße n × n (0 = automatisch) */
  nFest: number;
}

export function berechneKreuzstapel(e: KreuzEingabe): Ergebnis {
  const holz = HOELZER[e.holz];
  const km = kmodF(e.nkl, e.kled);
  const nass = e.nkl === 3;
  const hinweise: Hinweis[] = [];
  const Ed = (GAMMA_G * e.gk + GAMMA_Q * e.qk) * 1000; // N
  const Ek = (e.gk + e.qk) * 1000;

  // Überstand je Ende: mind. eine Holzbreite (Handbuch S. 51) und mind. 10 cm (FEMA: overlap ≥ 4 in)
  const ue = Math.max(e.b, 100);
  const S = e.holzLaenge - 2 * ue; // Außenmaß der Stapelgrundfläche
  const nMaxPlatz = Math.floor(S / e.b);

  const proPunktEc5 = druckQuer(holz, e.b, e.b, ue, ue, km);
  const proPunktHb = (e.b / 10) * (e.b / 10) * holz.handbuchKreuz * 1000 * (nass ? 2 / 3 : 1); // N

  let n = e.nFest >= 2 ? e.nFest : 2;
  if (e.nFest < 2) {
    while (n < 10 && (n * n * proPunktEc5.Rd < Ed || n * n * proPunktHb < Ek)) n++;
  }
  const kreuz = n * n;

  const nachweise: Nachweis[] = [
    { titel: `${n}×${n}-Stapel – Querdruck an ${kreuz} Kreuzungspunkten`, ed: Ed, rd: kreuz * proPunktEc5.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5 (kc,90 = 1,0; l_ef = b + 2·30 mm)', detail: `je Punkt R_d = ${kN(proPunktEc5.Rd)}, A_ef = ${zahl(proPunktEc5.Aef / 100, 0)} cm²` },
    { titel: `${n}×${n}-Stapel – Handbuchwert ${zahl(holz.handbuchKreuz, 2)} kN/cm²${nass ? ' ×2/3' : ''}`, ed: Ek, rd: kreuz * proPunktHb, einheit: 'N', art: 'HB', quelle: 'Praxishandbuch S. 53 und Tabelle S. 117–119', detail: `je Punkt zul ${kN(proPunktHb)}` },
    { titel: 'Platz für die Hölzer je Lage', ed: n * e.b, rd: S, einheit: 'mm', art: 'Geometrie', quelle: 'Kantholzlänge − 2 × Überstand' },
    { titel: 'Schlankheit Höhe ≤ 3 × kürzeste Seite', ed: e.hoehe, rd: PRODUKT.schlankheitMax * S, einheit: 'mm', art: 'Geometrie', quelle: 'Praxishandbuch S. 51, FEMA SOG' },
  ];

  const lagen = Math.max(1, Math.floor((e.hoehe - 20) / e.h));
  const rest = e.hoehe - lagen * e.h;
  if (n > nMaxPlatz) hinweise.push({ stufe: 'fehler', text: `Bei ${m(e.holzLaenge)} Holzlänge passen nur ${nMaxPlatz} Hölzer je Lage – längere Hölzer oder größeren Querschnitt wählen.` });
  if (e.hoehe > PRODUKT.schlankheitMax * S) hinweise.push({ stufe: 'fehler', text: `Stapel zu schlank: für ${m(e.hoehe)} Höhe ist eine Grundseite von mind. ${m(e.hoehe / 3)} nötig (Holzlänge ≥ ${m(e.hoehe / 3 + 2 * ue)}).` });

  const loesungVoll = Math.max(n, nMaxPlatz);
  let extraOben = 0;
  if (e.b !== e.h) {
    extraOben = 3 * Math.max(0, loesungVoll - n);
    hinweise.push({ stufe: 'info', text: 'Rechteckhölzer liegend stapeln; die obersten 3 Lagen unter der Last zusätzlich mittig ausfüllen (Handbuch S. 53).' });
  }
  let extraUnten = 0;
  if (e.untergrund === 'boden') {
    extraUnten = Math.max(0, loesungVoll - n);
    const sig = Ed / (S * S); // N/mm²
    nachweise.push({ titel: 'Bodenpressung unter vollflächiger unterster Lage', ed: sig * 1000, rd: e.bodenSigmaRd, einheit: 'kN/m²', art: 'Boden', quelle: 'Handbuch S. 52 (solid plate)', detail: `Fläche ${m(S)} × ${m(S)}` });
    hinweise.push({ stufe: 'info', text: 'Weicher Untergrund: unterste Lage vollflächig auslegen (solid plate).' });
  }
  hinweise.push({ stufe: 'warnung', text: 'Last muss auf den Kreuzungspunkten aufliegen und gleichmäßig verteilt sein; Kreuzungspunkte exakt lotrecht übereinander (schon 10 mm Versatz mindern die Tragkraft deutlich, Handbuch S. 54).' });
  hinweise.push({ stufe: 'warnung', text: 'Holz schwindet quer zur Faser um bis zu 10 % – Keile/Füllung regelmäßig kontrollieren und nachtreiben. Bei Belastung nahe der Grenzlast kann der Stapel 10–20 % stauchen (FEMA, Handbuch S. 53).' });
  hinweise.push({ stufe: 'info', text: 'Kreuzstapel nehmen nur geringe Horizontalkräfte auf: auf jeder Seite Diagonalverband (Windrispenband 50–60 × 2 mm mit Kammnägeln oder 20–30 mm wasserfeste Platten, keine Span-/MDF-Platten) und Eckleisten an den Kreuzungen (Handbuch S. 54).' });

  const qs = `${zahl(e.b / 10, 0)}/${zahl(e.h / 10, 0)} cm`;
  const mat: Position[] = [
    { pos: 'K', bezeichnung: `Kantholz liegend (${lagen} Lagen à ${n})`, querschnitt: qs, laenge: Math.round(e.holzLaenge), anzahl: lagen * n + extraOben + extraUnten, bemerkung: extraOben + extraUnten > 0 ? `davon ${extraOben + extraUnten} zum Ausfüllen` : undefined },
    { pos: 'Ke', bezeichnung: 'Keilpaar / Füllholz zum Schließen des Restspalts', querschnitt: `Spalt ${cm(rest)}`, laenge: 0, anzahl: kreuz },
    { pos: 'W', bezeichnung: 'Windrispenband 60 × 2 mm (je Seite gekreuzt)', querschnitt: '–', laenge: Math.ceil((Math.hypot(S, lagen * e.h) + 200) / 100) * 100, anzahl: 8 },
    { pos: 'Ln', bezeichnung: 'Kammnägel für Windrispenband (jedes Kantholz anschließen)', querschnitt: '–', laenge: 0, anzahl: 8 * lagen },
    { pos: 'E', bezeichnung: 'Eckleiste in den äußeren Innenecken, verschraubt', querschnitt: '–', laenge: Math.round(lagen * e.h), anzahl: 4 },
  ];
  const c = n > 1 ? (S - e.b) / (n - 1) : 0;
  const zus = [
    `Alle Kanthölzer auf ${m(e.holzLaenge)} ablängen (rechtwinklig).`,
    `Je Lage ${n} Hölzer parallel, Achsabstand ${m(c, 3)}, Außenmaß ${m(S)}; Überstand an jedem Ende ${cm(ue)}.`,
    `${lagen} Lagen × ${cm(e.h)} = ${m(lagen * e.h, 3)}; Restspalt ${cm(rest)} mit Keilpaaren/Füllholz an jedem Kreuzungspunkt schließen.`,
  ];
  const montage = [
    'Untergrund ebnen; bei weichem Boden unterste Lage vollflächig.',
    `Erste Lage: ${n} Hölzer parallel ausrichten (Achsabstand ${m(c, 3)}), nächste Lage um 90° gedreht auflegen.`,
    'Kreuzungspunkte lotrecht übereinander, Überstände gleich lang halten.',
    'Bis unter das Bauteil stapeln, Restspalt an jedem Kreuzungspunkt mit Keilpaaren schließen.',
    'Diagonalverbände auf allen vier Seiten anbringen, jedes Kantholz anschließen; Eckleisten verschrauben.',
    'Regelmäßig nachkeilen.',
  ];
  return {
    titel: 'Kreuzholzstapel (Cribbing)',
    kennwerte: [
      { name: 'Last G_k / Q_k', wert: `${last(e.gk, 'kN', 1)} / ${last(e.qk, 'kN', 1)}` },
      { name: 'Bemessungslast / Gebrauchslast', wert: `${kN(Ed)} / ${kN(Ek)}` },
      { name: 'Stapel', wert: `${n} × ${n} (${kreuz} Kreuzungspunkte)` },
      { name: 'Grundfläche', wert: `${m(S)} × ${m(S)}` },
      { name: 'Lagen', wert: `${lagen} à ${cm(e.h)}` },
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: zus,
    bohrungen: [],
    montage,
    werte: { stapel: n, lagen },
    zeichnungen: [
      { titel: 'Seitenansicht', svg: zeichneAnsicht(e, n, lagen, S, ue, c, 0) },
      { titel: 'Vorderansicht (um 90° gedreht)', svg: zeichneAnsicht(e, n, lagen, S, ue, c, 1) },
      { titel: 'Draufsicht', svg: zeichneDraufsicht(e, n, S, ue, c) },
    ],
  };
}

function zeichneAnsicht(e: KreuzEingabe, n: number, lagen: number, S: number, ue: number, c: number, versatz: 0 | 1): string {
  const s = new Skizze();
  s.boden(-ue - 200, S + ue + 200, 0);
  for (let l = 0; l < lagen; l++) {
    const y = l * e.h;
    if ((l + versatz) % 2 === 0) s.rect(-ue, y, S + 2 * ue, e.h, FARBE.holz);
    else for (let i = 0; i < n; i++) s.rect(i * c, y, e.b, e.h, FARBE.holz2);
  }
  s.rect(-ue - 200, e.hoehe, S + 2 * ue + 400, 200, FARBE.wand, FARBE.wandRand);
  s.mass(S + ue, 0, S + ue, e.hoehe, 300, m(e.hoehe));
  s.mass(0, 0, S, 0, -250, `${m(S)}`);
  s.mass(-ue, 0, 0, 0, -250, cm(ue));
  return s.svg();
}

function zeichneDraufsicht(e: KreuzEingabe, n: number, S: number, ue: number, c: number): string {
  const s = new Skizze();
  for (let i = 0; i < n; i++) s.rect(i * c, -ue, e.b, S + 2 * ue, FARBE.holz2);
  for (let i = 0; i < n; i++) s.rect(-ue, i * c, S + 2 * ue, e.b, 'rgba(233,196,143,.85)');
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s.kreis(i * c + e.b / 2, j * c + e.b / 2, e.b * 0.12, FARBE.warn);
  s.mass(0, -ue, S, -ue, -250, m(S));
  if (n > 1) s.mass(e.b / 2, S + ue, e.b / 2 + c, S + ue, 250, `${m(c, 3)}`);
  return s.svg();
}
