// Kreuzholzstapel (Cribbing) – Praxishandbuch S. 50–56, 117–119; FEMA US&R SOG.
import { druckQuer } from './ec5';
import { PRODUKT } from './handbuch';
import { GAMMA_G, GAMMA_Q, HOELZER, kmod as kmodF, type HolzId, type Kled, type Nkl } from './material';
import { cm, kN, last, m, zahl, type Ergebnis, type Hinweis, type Nachweis, type Position } from './typen';
import { FARBE, Skizze } from './zeichnung';
import { beschriftung, betonRect, erdreich, holz, keilpaar, lochband } from './details';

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
  /** Stapel aus Kanthölzern oder Europaletten (Issue #18, Handbuch S. 56) */
  art?: 'kantholz' | 'palette';
  /** Sonderform (nicht quadratisch/rechteckig): Höhe ≤ 1 × kürzeste Seite statt 3 × (Handbuch S. 51) */
  sonderform?: boolean;
  /** Kreuzungspunkte überblattet (Handbuch S. 55) */
  ueberblattet?: boolean;
}

/** Europalette 800 × 1200 × 144 mm, 9 Abtragepunkte à 30 kN = 270 kN, nur bei Klötzen aus Massivholz (Praxishandbuch S. 56) */
export const PALETTE = { b: 800, l: 1200, h: 144, punkte: 9, kNJePunkt: 30, klotz: { b: 100, l: 150 } };

export function berechneKreuzstapel(e: KreuzEingabe): Ergebnis {
  if (e.art === 'palette') return berechnePaletten(e);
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
    { titel: `Schlankheit Höhe ≤ ${e.sonderform ? 1 : 3} × kürzeste Seite${e.sonderform ? ' (Sonderform)' : ''}`, ed: e.hoehe, rd: (e.sonderform ? 1 : PRODUKT.schlankheitMax) * S, einheit: 'mm', art: 'Geometrie', quelle: 'Praxishandbuch S. 51, FEMA SOG' },
  ];

  const lagen = Math.max(1, Math.floor((e.hoehe - 20) / e.h));
  const rest = e.hoehe - lagen * e.h;
  if (n > nMaxPlatz) hinweise.push({ stufe: 'fehler', text: `Bei ${m(e.holzLaenge)} Holzlänge passen nur ${nMaxPlatz} Hölzer je Lage – längere Hölzer oder größeren Querschnitt wählen.` });
  const fS = e.sonderform ? 1 : PRODUKT.schlankheitMax;
  if (e.hoehe > fS * S) hinweise.push({ stufe: 'fehler', text: `Stapel zu schlank: für ${m(e.hoehe)} Höhe ist eine Grundseite von mind. ${m(e.hoehe / fS)} nötig (Holzlänge ≥ ${m(e.hoehe / fS + 2 * ue)}).` });
  if (e.sonderform) hinweise.push({ stufe: 'info', text: 'Sonderform (z. B. dreieckig oder schräg gekreuzt): Seiten-Höhen-Verhältnis 1 : 1, gemessen an der kürzesten Seite (Handbuch S. 51). Die Tragfähigkeit ist mit der Zahl der Kreuzungspunkte des Regelstapels gerechnet – bei der Sonderform die tatsächlichen Kreuzungspunkte zählen.' });
  if (e.ueberblattet) hinweise.push({ stufe: 'info', text: 'Kreuzungspunkte überblattet: die Hölzer greifen an jeder Kreuzung ineinander und können nicht verrutschen – sinnvoll bei schräg liegenden Bauteilen und größeren Horizontalkräften (Handbuch S. 55). Die Überblattung verringert die Lagenhöhe; Tiefe gleichmäßig ausführen und die Stapelhöhe danach neu messen.' });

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
    { pos: 'S', bezeichnung: 'Schrauben (Kreuzungen und Eckleisten, statt Nägeln – weniger Erschütterung)', querschnitt: '–', laenge: 0, anzahl: 4 * lagen * 2 },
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
      { titel: 'Seitenansicht', svg: zeichneAnsicht(e, n, lagen, S, ue, c, 0, e.b !== e.h ? Math.max(n, nMaxPlatz) : n) },
      { titel: 'Vorderansicht (um 90° gedreht)', svg: zeichneAnsicht(e, n, lagen, S, ue, c, 1, e.b !== e.h ? Math.max(n, nMaxPlatz) : n) },
      { titel: 'Draufsicht', svg: zeichneDraufsicht(e, n, S, ue, c) },
    ],
  };
}

/** Ansicht des Stapels: Lagen, Hirnholz der Querlagen, Keilpaare oben, Diagonalverband, Eckleisten, ausgefüllte obere Lagen */
function zeichneAnsicht(e: KreuzEingabe, n: number, lagen: number, S: number, ue: number, c: number, versatz: 0 | 1, nVoll: number): string {
  const s = new Skizze();
  if (e.untergrund === 'beton') betonRect(s, -ue - 300, -200, S + 2 * ue + 600, 200);
  else erdreich(s, -ue - 300, S + ue + 300, 0);
  const voll = (l: number): boolean => e.b !== e.h && l >= lagen - 3;
  for (let l = 0; l < lagen; l++) {
    const y = l * e.h;
    if ((l + versatz) % 2 === 0) holz(s, -ue, y, S + 2 * ue, e.h);
    else {
      const k = voll(l) || (l === 0 && e.untergrund === 'boden') ? nVoll : n;
      const cc = k > 1 ? (S - e.b) / (k - 1) : 0;
      for (let i = 0; i < k; i++) {
        holz(s, i * cc, y, e.b, e.h, true);
        s.kreis(i * cc + e.b / 2, y + e.h / 2, Math.min(e.b, e.h) * 0.28, 'none', '#a16b2f'); // Hirnholz
      }
    }
  }
  const yT = lagen * e.h;
  const rest = e.hoehe - yT;
  for (let i = 0; i < n; i++) keilpaar(s, i * c, yT, e.b, Math.max(rest, 20));
  betonRect(s, -ue - 300, e.hoehe, S + 2 * ue + 600, 220);
  s.text(S / 2, e.hoehe + 110, 'abzustützendes Bauteil', { groesse: 0.8 });
  // Diagonalverband (Windrispenband) und Eckleisten
  lochband(s, -ue * 0.4, e.h * 0.5, S + ue * 0.4, yT - e.h * 0.5, 50);
  for (const x of [-35, S + 5]) s.rect(x, 0, 30, yT, '#d9b380', FARBE.holzRand);
  beschriftung(s, S * 0.3, e.h * 0.5 + (yT - e.h) * 0.3, 'Diagonalverband (Windrispenband)', S + ue + 500, yT * 0.6);
  beschriftung(s, S + 20, e.h * 2.5, 'Eckleiste, verschraubt', S + ue + 500, e.h * 1.5);
  beschriftung(s, e.b / 2, yT + Math.max(rest, 20) / 2, 'Keilpaar je Kreuzungspunkt', -ue - 500, e.hoehe - 200);
  if (e.b !== e.h) beschriftung(s, S / 2, yT - e.h * 1.5, 'obere 3 Lagen ausgefüllt', -ue - 500, yT - e.h * 4);
  if (e.ueberblattet) s.text(S / 2, -650, 'Kreuzungspunkte überblattet', { groesse: 0.7 });
  s.mass(S + ue, 0, S + ue, e.hoehe, -300, m(e.hoehe));
  s.mass(0, 0, S, 0, -280, `${m(S)}`);
  s.mass(-ue, 0, 0, 0, -280, cm(ue));
  return s.svg();
}

function zeichneDraufsicht(e: KreuzEingabe, n: number, S: number, ue: number, c: number): string {
  const s = new Skizze();
  for (let i = 0; i < n; i++) holz(s, i * c, -ue, e.b, S + 2 * ue, true);
  for (let i = 0; i < n; i++) s.rect(-ue, i * c, S + 2 * ue, e.b, 'rgba(233,196,143,.85)', FARBE.holzRand);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    s.rect(i * c, j * c, e.b, e.b, 'rgba(208,32,32,.55)', '#7f1d1d'); // Kreuzungspunkt (Lastabtragung)
    if (e.ueberblattet) s.linie(i * c, j * c, i * c + e.b, j * c + e.b, '#7f1d1d', 0.6);
  }
  for (const [x, y] of [[-30, -30], [S, -30], [S, S], [-30, S]] as const) s.rect(x, y, 30, 30, '#d9b380', FARBE.holzRand);
  beschriftung(s, e.b / 2, e.b / 2, `Kreuzungspunkt (${n * n} Stück)`, S + ue + 400, S + ue);
  s.mass(0, -ue, S, -ue, -250, m(S));
  if (n > 1) s.mass(e.b / 2, S + ue, e.b / 2 + c, S + ue, 250, `${m(c, 3)}`);
  return s.svg();
}

/** Stapel aus Europaletten (Praxishandbuch S. 56): 270 kN je Palettenstapel, Klötze aus Massivholz */
function berechnePaletten(e: KreuzEingabe): Ergebnis {
  const holz = HOELZER[e.holz];
  const km = kmodF(e.nkl, e.kled);
  const hinweise: Hinweis[] = [];
  const Ed = (GAMMA_G * e.gk + GAMMA_Q * e.qk) * 1000;
  const Ek = (e.gk + e.qk) * 1000;
  const P = PALETTE;
  // EC5: Klotz 10 × 15 cm (Handbuch S. 56), Faserrichtung der Klötze unbekannt – Druck quer zur Faser angesetzt (ungünstiger)
  const klotz = druckQuer(holz, P.klotz.b, P.klotz.l, 0, 0, km);
  const jeStapelEc5 = P.punkte * klotz.Rd;
  const jeStapelHb = P.punkte * P.kNJePunkt * 1000 * (e.nkl === 3 ? 2 / 3 : 1);
  const nSt = e.nFest >= 1 ? Math.round(e.nFest) : Math.max(1, Math.ceil(Math.max(Ed / jeStapelEc5, Ek / jeStapelHb) - 1e-9));
  const lagen = Math.max(1, Math.floor((e.hoehe - 20) / P.h));
  const rest = e.hoehe - lagen * P.h;
  const nachweise: Nachweis[] = [
    { titel: `${nSt} Palettenstapel – Querdruck an ${9 * nSt} Klötzen 10/15 cm`, ed: Ed, rd: nSt * jeStapelEc5, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5 (Klotz 10 × 15 cm nach Handbuch S. 56, Druck quer zur Faser angesetzt)', detail: `je Klotz R_d = ${kN(klotz.Rd)}` },
    { titel: `${nSt} Palettenstapel – Handbuchwert 30 kN je Abtragepunkt${e.nkl === 3 ? ' ×2/3' : ''}`, ed: Ek, rd: nSt * jeStapelHb, einheit: 'N', art: 'HB', quelle: 'Praxishandbuch S. 56 (Europalette 9 × 30 kN = 270 kN)' },
    { titel: `Schlankheit Höhe ≤ ${e.sonderform ? 1 : 3} × kürzeste Seite (80 cm)`, ed: e.hoehe, rd: (e.sonderform ? 1 : PRODUKT.schlankheitMax) * P.b, einheit: 'mm', art: 'Geometrie', quelle: 'Praxishandbuch S. 51' },
  ];
  if (e.hoehe > (e.sonderform ? 1 : PRODUKT.schlankheitMax) * P.b) hinweise.push({ stufe: 'fehler', text: `Palettenstapel zu schlank: höchstens ${m((e.sonderform ? 1 : 3) * P.b)} Höhe bei 80 cm Breite.` });
  hinweise.push({ stufe: 'warnung', text: 'Nur Paletten mit Klötzen aus Massivholz verwenden – Klötze aus Pressspan o. Ä. sind nicht tragfähig in diesem Sinne (Handbuch S. 56). Beschädigte Paletten aussondern.' });
  hinweise.push({ stufe: 'warnung', text: 'Klötze exakt lotrecht übereinander, Paletten in gleicher Richtung stapeln; Last muss auf den Klötzen aufliegen. Stapel gegen Verschieben sichern (Diagonalverband, Verschraubung der Paletten untereinander).' });
  if (nSt > 1) hinweise.push({ stufe: 'info', text: `Die Last verteilt sich auf ${nSt} Palettenstapel nebeneinander – Last gleichmäßig auf alle Stapel bringen, z. B. über einen durchgehenden Unterzug.` });
  const mat: Position[] = [
    { pos: 'P', bezeichnung: 'Europalette 80 × 120 × 14,4 cm (Klötze aus Massivholz)', querschnitt: '–', laenge: 0, anzahl: lagen * nSt },
    { pos: 'Ke', bezeichnung: 'Keilpaar / Füllholz zum Schließen des Restspalts (über den Klötzen)', querschnitt: `Spalt ${cm(rest)}`, laenge: 0, anzahl: 9 * nSt },
    { pos: 'W', bezeichnung: 'Windrispenband 60 × 2 mm bzw. Bohle (je Seite gekreuzt)', querschnitt: '–', laenge: Math.ceil((Math.hypot(P.l, lagen * P.h) + 200) / 100) * 100, anzahl: 8 * nSt },
    { pos: 'S', bezeichnung: 'Schrauben zur Verbindung der Paletten untereinander', querschnitt: '–', laenge: 0, anzahl: 8 * lagen * nSt },
  ];
  return {
    titel: 'Stapel aus Europaletten',
    kennwerte: [
      { name: 'Last G_k / Q_k', wert: `${last(e.gk, 'kN', 1)} / ${last(e.qk, 'kN', 1)}` },
      { name: 'Bemessungslast / Gebrauchslast', wert: `${kN(Ed)} / ${kN(Ek)}` },
      { name: 'Palettenstapel', wert: `${nSt} × je ${lagen} Paletten (${m(lagen * P.h, 3)})` },
      { name: 'zulässig je Stapel (Handbuch)', wert: kN(jeStapelHb) },
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: [`${lagen} Paletten je Stapel × 14,4 cm = ${m(lagen * P.h, 3)}; Restspalt ${cm(rest)} über jedem Klotz mit Keilpaaren/Füllholz schließen.`],
    bohrungen: [],
    montage: [
      'Untergrund ebnen; bei weichem Boden Lastverteilung aus Bohlen.',
      'Paletten mit Massivholzklötzen auswählen, beschädigte aussondern.',
      'Paletten in gleicher Richtung stapeln, Klötze lotrecht übereinander, untereinander verschrauben.',
      'Restspalt über jedem Klotz mit Keilpaaren schließen.',
      'Diagonalverband auf allen Seiten; regelmäßig nachkeilen.',
    ],
    werte: { stapel: nSt, lagen },
    zeichnungen: [
      { titel: 'Seitenansicht (lange Seite)', svg: zeichnePalette(e, lagen, rest, P.l) },
      { titel: 'Vorderansicht (kurze Seite)', svg: zeichnePalette(e, lagen, rest, P.b) },
      { titel: 'Draufsicht – Palette mit 9 Abtragepunkten', svg: zeichnePaletteOben() },
    ],
  };
}

function zeichnePalette(e: KreuzEingabe, lagen: number, rest: number, L: number): string {
  const s = new Skizze();
  if (e.untergrund === 'beton') betonRect(s, -400, -200, L + 800, 200);
  else erdreich(s, -400, L + 400, 0);
  const kl = L === PALETTE.l ? 145 : 100; // Klotzmaß in der Ansicht (schematisch nach Handbuch 10 × 15 cm)
  const xs = [0, L / 2 - kl / 2, L - kl];
  for (let k = 0; k < lagen; k++) {
    const y = k * PALETTE.h;
    holz(s, 0, y, L, 22, true); // untere Bretter
    for (const x of xs) holz(s, x, y + 22, kl, 78);
    holz(s, 0, y + 100, L, 22, true); // Querbretter
    holz(s, 0, y + 122, L, 22); // Deckbretter
  }
  const yT = lagen * PALETTE.h;
  for (const x of xs) keilpaar(s, x, yT, kl, Math.max(rest, 20));
  betonRect(s, -400, e.hoehe, L + 800, 220);
  beschriftung(s, xs[1]! + kl / 2, PALETTE.h * 0.4, 'Klotz aus Massivholz (Abtragepunkt)', L + 600, PALETTE.h * 2);
  beschriftung(s, xs[2]! + kl / 2, yT + Math.max(rest, 20) / 2, 'Keilpaar über jedem Klotz', L + 600, yT);
  s.mass(L + 300, 0, L + 300, e.hoehe, -250, m(e.hoehe));
  s.mass(0, -250, L, -250, -200, m(L));
  return s.svg();
}

function zeichnePaletteOben(): string {
  const s = new Skizze();
  const { b, l } = PALETTE;
  for (let k = 0; k < 5; k++) holz(s, 0, k * (b - 145) / 4, l, 145, true);
  for (const x of [0, l / 2 - 72, l - 145]) for (const y of [0, b / 2 - 50, b - 100]) s.rect(x, y, 145, 100, 'rgba(208,32,32,.55)', '#7f1d1d');
  beschriftung(s, 72, 50, '9 Abtragepunkte à 30 kN', l + 300, b);
  s.mass(0, -150, l, -150, -200, '1,20 m');
  s.mass(l + 150, 0, l + 150, b, -200, '0,80 m');
  return s.svg();
}
