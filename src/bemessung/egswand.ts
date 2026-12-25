// EGS-Wandabstützung 4 × 2 m und 2 × 1 m (Issue #12) nach dem Ausbildungshandbuch EGS der THW-Leitung (09/2019).
// Nur Zahlenwerte mit Quelle, Texte in eigenen Worten. Alle EGS-Grenzwerte sind Gebrauchslasten.
//
// Lastansatz wie bei der Strebstütze: Wand als starrer Körper, Drehung um den Fußpunkt; das charakteristische Kippmoment je m Wand
// wird proportional zur Anschlusshöhe auf die Lasteinleitungsebenen verteilt (H_i = M · h_i / Σ h_j²).
// Einzugsbreite je Gerüstscheibe 1,0 m (Feldbreite) – auch für die Randscheiben (sichere Seite).

import { CP_NETTO, wandlast, type WandlastEingabe } from './lasten';
import { kN, last, m, zahl, type Ergebnis, type Hinweis, type Nachweis, type Position } from './typen';
import { FARBE, Skizze } from './zeichnung';

export type EgsWandVariante = 'egs42' | 'egs21';

export interface EgsWandEingabe {
  wand: WandlastEingabe;
  /** abzustützende Wandbreite in mm */
  breite: number;
  variante: EgsWandVariante;
  /** Abstand Außenkante Gerüstrohr – Vorderkante Streichbalken in mm */
  abstand: number;
  aufgleiten: 'ballast' | 'verbindung';
  /** charakteristisches Kippmoment je m Wand in kNm/m statt aus der Wandlast (Last unbekannt) */
  momentK?: number;
}

/** Werte je Variante – Ausbildungshandbuch EGS 2019, Wandabstützung (Statikskizzen und Materiallisten) */
export const EGS_WAND = {
  egs42: {
    name: 'EGS-Wandabstützung 4 × 2 m',
    /** Lasteinleitungsebenen (Wandanschluss mit Fußplattenkonsole) in mm über Fußpunkt */
    ebenen: [2000, 4000],
    /** Bauhöhe */
    hoehe: 4200,
    /** Tiefe der Konstruktion (Abstand der Stielreihen 2 × 2 m) */
    tiefe: 4000,
    scheibenBasis: 3,
    pFussplatte: 10, // kN je Gewindefußplatte
    pScheibe: 20, // kN je Gerüstscheibe
    bStiel: 30, // kN je wandseitigem Stiel (bei 20 kN Lasteinleitung)
    streichbalken: 5000,
  },
  egs21: {
    name: 'EGS-Wandabstützung 2 × 1 m',
    ebenen: [2000],
    hoehe: 2200,
    tiefe: 2000,
    scheibenBasis: 2,
    pFussplatte: 10,
    pScheibe: 10,
    bStiel: 16,
    streichbalken: 3000,
  },
} as const;

/** Mindestabstand Außenkante Rohr – Vorderkante Streichbalken (EGS 2019) */
export const EGS_WAND_ABSTAND_MIN = 550;
/** Erforderliche Sicherheit der Verschiebesicherung (EGS 2019: 1,5-fache Werte) */
export const EGS_VERSCHUB_FAKTOR = 1.5;
/** Ballast gegen Aufgleiten je wandseitigem Stiel (EGS 2019, Tabelle): Horizontalkraft P in kN → Masse in t mit/ohne Sicherheit */
export const EGS_BALLAST: { p: number; mit: number; ohne: number }[] = [
  { p: 2.5, mit: 0.8, ohne: 0.5 },
  { p: 5, mit: 1.5, ohne: 1 },
  { p: 7.5, mit: 2.3, ohne: 1.5 },
  { p: 10, mit: 3, ohne: 2 },
];

/** charakteristisches Kippmoment je m Wand (kNm/m): Schiefstellung, Mindesthorizontallast in halber Höhe, Wind */
export function kippmomentK(wand: WandlastEingabe): number {
  const wl = wandlast(wand);
  const H = wand.hoehe / 1000;
  return wl.mSchief + wl.hMin * (H / 2) + (wl.w * H * H) / 2;
}

/** Teile für n Gerüstscheiben (eigene Zusammenstellung; für die Grundvariante gleich der Materialliste EGS 2019) */
export function egsWandTeile(v: EgsWandVariante, n: number): [string, number, string?][] {
  const f = n - 1; // Felder à 1 m
  const d = Math.ceil(f / 3); // Felder mit wandparallelen Diagonalen (mind. jedes 3. Feld)
  if (v === 'egs42') {
    return [
      ['Anfangsstück', 3 * n],
      ['Gewindefußplatte 60 cm', 2 * n],
      ['Gewindefußplatte 40 cm', 4 * n, `davon ${n} zusätzlich zum Bausatz`],
      ['Fußplattenadapter', n],
      ['Fußplattenkonsole', 2 * n],
      ['Riegel 100', 6 * f],
      ['Riegel 200', 3 * n],
      ['Vertikaldiagonale 100 × H', 3 * d],
      ['Vertikaldiagonale 200 × H', 6 * n],
      ['Vertikalstiel 100', n],
      ['Vertikalstiel 200', 3 * n - d],
      ['Vertikalstiel 300', d],
      ['Stahlboden 100 × 32 cm', 2],
      ['Stahlboden 100 × 24 cm', 1],
      ['Normalkupplung', 1],
      ['Schraube mit Mutter (Stielsicherung)', n],
    ];
  }
  return [
    ['Anfangsstück', 2 * n],
    ['Gewindefußplatte 40 cm', 2 * n],
    ['Gewindefußplatte 60 cm', 2 * n],
    ['Fußplattenadapter', n],
    ['Fußplattenkonsole', n],
    ['Riegel 100', 3 * f],
    ['Riegel 200', n],
    ['Vertikaldiagonale 100 × H', d],
    ['Vertikaldiagonale 200 × H', 2 * n],
    ['Vertikalstiel 200', n],
  ];
}

export function berechneEgsWand(e: EgsWandEingabe): Ergebnis {
  const v = EGS_WAND[e.variante];
  const hinweise: Hinweis[] = [];
  const wl = wandlast(e.wand);
  const M = e.momentK ?? kippmomentK(e.wand); // kNm/m, charakteristisch
  const hs = v.ebenen.map((h) => h / 1000);
  const sumH2 = hs.reduce((s, h) => s + h * h, 0);
  const Hm = hs.map((h) => (M * h) / sumH2); // kN je m Wand und Ebene
  const einzug = 1.0; // m je Gerüstscheibe
  const Hs = Hm.map((x) => x * einzug); // kN je Scheibe und Ebene
  const sumS = Hs.reduce((s, x) => s + x, 0);
  const n = Math.max(v.scheibenBasis, Math.ceil(e.breite / 1000 - 1e-9) + 1);
  const pMax = Math.max(...Hs);

  const nachweise: Nachweis[] = [
    { titel: 'Horizontalkraft je Gewindefußplatte (Wandanschluss)', ed: pMax * 1000, rd: v.pFussplatte * 1000, einheit: 'N', art: 'HB', quelle: 'Ausbildungshandbuch EGS 2019, Wandabstützung (P = 10 kN je Gewindefußplatte)', detail: `maßgebend Ebene ${m(v.ebenen[Hs.indexOf(pMax)]!)}` },
    { titel: 'Horizontalkraft je Gerüstscheibe (Summe der Ebenen)', ed: sumS * 1000, rd: v.pScheibe * 1000, einheit: 'N', art: 'HB', quelle: `Ausbildungshandbuch EGS 2019, ${v.name} (insgesamt ${v.pScheibe} kN je Gerüstscheibe)`, detail: `Einzugsbreite ${zahl(einzug, 1)} m je Scheibe` },
    { titel: 'Wand reicht bis zur obersten Anschlussebene', ed: v.ebenen[v.ebenen.length - 1]!, rd: e.wand.hoehe, einheit: 'mm', art: 'Geometrie', quelle: `${v.name}: Wandanschluss auf ${v.ebenen.map((h) => m(h)).join(' und ')}` },
    { titel: 'Abstand Gerüst – Vorderkante Streichbalken (Mindestwert)', ed: EGS_WAND_ABSTAND_MIN, rd: e.abstand, einheit: 'mm', art: 'Geometrie', quelle: 'Ausbildungshandbuch EGS 2019, Wandabstützung (mind. 55 cm)' },
  ];
  if (e.wand.hoehe < v.ebenen[v.ebenen.length - 1]!) hinweise.push({ stufe: 'fehler', text: `Die Wand ist niedriger als die oberste Anschlussebene (${m(v.ebenen[v.ebenen.length - 1]!)}) – kleinere Variante oder Holz-Strebstützbock wählen.` });
  if (sumS > v.pScheibe + 1e-9 || pMax > v.pFussplatte + 1e-9) hinweise.push({ stufe: 'fehler', text: `Die Horizontalkraft je Gerüstscheibe übersteigt die Grenzwerte der ${v.name}. Weitere Scheiben helfen nicht, weil der Scheibenabstand mit 1 m festliegt – ${e.variante === 'egs21' ? 'Variante 4 × 2 m oder ' : ''}Holz-Strebstützbock wählen bzw. Baufachberater hinzuziehen.` });
  if (e.wand.hoehe > v.hoehe + 2000) hinweise.push({ stufe: 'warnung', text: `Die Wand ist deutlich höher als die Abstützung (${m(v.hoehe)}). Der Lastansatz setzt eine starre Wand voraus – Bauwerkszustand und Anschlusshöhen mit dem Baufachberater abstimmen.` });

  // Verschiebe- und Aufgleitsicherung
  const verschub = EGS_VERSCHUB_FAKTOR * sumS * n;
  const zeile = EGS_BALLAST.find((z) => pMax <= z.p + 1e-9) ?? null;
  hinweise.push({ stufe: 'warnung', text: `Gegen Verschieben sichern: Die Sicherung (Widerlager, Erdnägel mit Anschlag, Ballast oder Verankerung zur Wand) muss insgesamt ${kN(verschub * 1000)} aufnehmen – das ${zahl(EGS_VERSCHUB_FAKTOR, 1)}-Fache der eingeleiteten Horizontalkräfte (EGS 2019). Anzahl und Ausführung mit dem Baufachberater festlegen.` });
  if (e.aufgleiten === 'ballast') {
    if (zeile) hinweise.push({ stufe: 'warnung', text: `Gegen Aufgleiten an jedem der ${n} wandseitigen Stiele mindestens ${zahl(zeile.mit, 1)} t Ballast anschlagen (Tabelle EGS 2019 für P ≤ ${zahl(zeile.p, 1)} kN, mit Sicherheit), zusammen ${zahl(zeile.mit * n, 1)} t. Ballast aus Wasser oder Sand bis zur Übergabe auf Dichtheit überwachen.` });
    else hinweise.push({ stufe: 'fehler', text: 'Für diese Horizontalkraft enthält die Ballasttabelle keinen Wert – schubfeste Verbindung mit der Wand oder Verankerung nach unten vorsehen.' });
  } else {
    hinweise.push({ stufe: 'warnung', text: 'Gegen Aufgleiten wandnah schubfest mit der Wand verbinden (z. B. systemfreies Gerüstrohr in Kernbohrung 50 mm, mit Kupplungen angeschlossen) oder nach unten verankern; Ausführung mit dem Baufachberater festlegen.' });
  }
  hinweise.push({ stufe: 'warnung', text: 'Nur mit Material von Plettac bauen (Vorgabe EGS 2019 für die Wandabstützung).' });
  hinweise.push({ stufe: 'info', text: `Lastansatz je m Wand (charakteristisch): Kippmoment ${last(M, 'kNm/m')} aus Schiefstellung ${last(wl.mSchief, 'kNm/m')}, Mindesthorizontallast ${e.wand.mindestProzent} % (FEMA) = ${last(wl.hMin, 'kN/m')} in halber Höhe und Wind ${last(wl.w, 'kN/m²')} (c_p,net ${zahl(CP_NETTO[e.wand.cp].wert, 1)}). Verteilung auf die Ebenen ${v.ebenen.map((h) => m(h)).join(' / ')} proportional zur Höhe, Einzugsbreite 1 m je Gerüstscheibe.` });
  hinweise.push({ stufe: 'info', text: `Grenzwert je wandseitigem Stiel ${zahl(v.bStiel, 0)} kN (EGS 2019) – gilt bei eingehaltenen Grenzwerten der Lasteinleitung.` });
  hinweise.push({ stufe: 'info', text: 'Streichbalken senkrecht in Flucht der Stiele an die Wand stellen, Querschnitt vom Baufachberater vorgeben lassen; Hohlstellen mit Holz und Keilen kraftschlüssig unterfüttern. Fußplatten nur handfest anspindeln und nicht weit ausspindeln – lieber mit Holz auffüttern.' });
  if (n > v.scheibenBasis) hinweise.push({ stufe: 'info', text: `Seitlich auf ${n} Gerüstscheiben (${n - 1} Felder à 1 m) erweitert; wandparallele Diagonalen mindestens in jedem dritten Feld. Stückzahlen der Erweiterung sind aus der Grundvariante abgeleitet (Richtwerte).` });

  const mat: Position[] = [
    { pos: 'W', bezeichnung: `${v.name} – ${n} Gerüstscheiben`, querschnitt: 'Regelausführung', laenge: v.hoehe, anzahl: 1, bemerkung: `Breite ${m((n - 1) * 1000, 0)}, Tiefe ${m(v.tiefe, 0)}; nur Plettac` },
    ...egsWandTeile(e.variante, n).map(([b, a, bem], i): Position => ({ pos: `E${i + 1}`, bezeichnung: b, querschnitt: 'EGS', laenge: 0, anzahl: a, ...(bem ? { bemerkung: bem } : {}) })),
    { pos: 'SB', bezeichnung: 'Streichbalken (je Gerüstscheibe)', querschnitt: '–', laenge: v.streichbalken, anzahl: n, bemerkung: 'Querschnitt nach Vorgabe Baufachberater' },
    { pos: 'UB', bezeichnung: 'Unterbauholz 25 × 50 cm unter den Fußplatten', querschnitt: '–', laenge: 0, anzahl: (e.variante === 'egs42' ? 3 : 2) * n },
    { pos: 'VS', bezeichnung: 'Sicherung gegen Verschieben (Widerlager, Erdnägel, Ballast oder Verankerung)', querschnitt: '–', laenge: 0, anzahl: 0, bemerkung: `für ${kN(verschub * 1000)}` },
    ...(e.aufgleiten === 'ballast' && zeile ? [{ pos: 'BA', bezeichnung: `Ballast je wandseitigem Stiel ≥ ${zahl(zeile.mit, 1)} t (z. B. IBC, Steinpalette) mit Spanngurt`, querschnitt: '–', laenge: 0, anzahl: n }] : []),
  ];

  const montage = [
    'Wandabstand festlegen: Lage der Streichbalken bestimmen, Abstand Gerüstrohr – Vorderkante Streichbalken mindestens 55 cm.',
    'Grundrahmen der Gerüstscheiben ohne Kontakt zur Wand in Endlage aufbauen, auf Unterbauholz stellen und ausrichten; bei Bedarf Lage sichern.',
    `Vertikalstiele aufstecken, Riegel auf ${m(2000)} einbauen und die Diagonalen zur Wand hin aufsteigend paarweise einbauen; wandparallele Diagonalen mindestens in jedem dritten Feld.`,
    ...(e.variante === 'egs42' ? ['Wandseitige Stiele auf 4 m verlängern (nur mit Absturzsicherung, Stiele gegen Ausziehen verschrauben), oben mit Riegeln verbinden und die obere Ebene aussteifen.'] : []),
    'Wandanschluss: unten Gewindefußplatte im Fußplattenadapter, in den oberen Ebenen in Fußplattenkonsolen am wandseitigen Knoten montieren; Holz unter den Fußplatten befestigen.',
    'Streichbalken an die Wand stellen und die Fußplatten handfest anspindeln – die Konstruktion nicht von der Wand wegdrücken.',
    'Sicherung gegen Verschieben und gegen Aufgleiten herstellen (siehe Hinweise).',
    'Kraftschluss an Wandanschlüssen und Streichbalken prüfen, ggf. nachspindeln und Keile nachschlagen; Konstruktion regelmäßig kontrollieren.',
  ];

  return {
    titel: `${v.name} (${n} Gerüstscheiben)`,
    kennwerte: [
      { name: 'Gerüstscheiben', wert: `${n} im Abstand 1,00 m (Breite ${m((n - 1) * 1000, 0)})` },
      { name: 'Kippmoment je m Wand (Gebrauchslast)', wert: last(M, 'kNm/m') },
      ...v.ebenen.map((h, i) => ({ name: `Horizontalkraft je Scheibe auf ${m(h)}`, wert: kN(Hs[i]! * 1000) })),
      { name: 'Summe je Gerüstscheibe', wert: `${kN(sumS * 1000)} (zulässig ${zahl(v.pScheibe, 0)} kN)` },
      { name: 'Verschiebesicherung erforderlich (1,5-fach)', wert: kN(verschub * 1000) },
      ...(e.aufgleiten === 'ballast' && zeile ? [{ name: 'Ballast je wandseitigem Stiel', wert: `${zahl(zeile.mit, 1)} t (gesamt ${zahl(zeile.mit * n, 1)} t)` }] : []),
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: ['Systemteile, kein Zuschnitt. Streichbalken nach Vorgabe des Baufachberaters.'],
    bohrungen: [],
    montage,
    werte: { scheiben: n, sumH: sumS * 1000, M },
    zeichnungen: [{ titel: `Seitenansicht Gerüstscheibe – ${v.name}`, svg: zeichneScheibe(e) }],
  };
}

function zeichneScheibe(e: EgsWandEingabe): string {
  const v = EGS_WAND[e.variante];
  const s = new Skizze(1.0);
  const tw = Math.max(e.wand.dicke, 250);
  const sb = 160; // Streichbalken in der Skizze (schematisch)
  const x0 = sb + e.abstand; // wandseitige Stielreihe
  const reihen = e.variante === 'egs42' ? [x0, x0 + 2000, x0 + 4000] : [x0, x0 + 2000];
  const hW = Math.max(e.wand.hoehe, v.hoehe + 300);
  const z0 = 300; // Grundrahmen (schematisch)
  const stahl = FARBE.stahl;
  s.boden(-tw - 300, reihen[reihen.length - 1]! + 600, 0);
  s.rect(-tw, 0, tw, hW, FARBE.wand, FARBE.wandRand);
  s.rect(0, 0, sb, v.ebenen[v.ebenen.length - 1]! + 600, FARBE.holz2);
  // Stiele
  const stielTop = e.variante === 'egs42' ? [v.ebenen[1]!, v.ebenen[0]!, z0] : [v.ebenen[0]!, z0];
  reihen.forEach((x, i) => {
    s.linie(x, 0, x, stielTop[i]!, stahl, 2.4);
    s.rect(x - 250, -50, 500, 50, FARBE.holz);
  });
  // Riegel 200 (Grundrahmen und Ebene 2 m)
  s.linie(reihen[0]!, z0, reihen[reihen.length - 1]!, z0, stahl, 2);
  s.linie(reihen[0]!, v.ebenen[0]!, reihen[1]!, v.ebenen[0]!, stahl, 2);
  // Diagonalen zur Wand hin aufsteigend
  for (let i = 1; i < reihen.length; i++) s.linie(reihen[i]!, z0, reihen[i - 1]!, i === 1 ? v.ebenen[0]! : v.ebenen[0]!, stahl, 1.4);
  if (e.variante === 'egs42') s.linie(reihen[1]!, v.ebenen[0]!, reihen[0]!, v.ebenen[1]!, stahl, 1.4);
  // Wandanschlüsse mit Fußplatten gegen den Streichbalken
  for (const h of [z0, ...v.ebenen]) {
    s.linie(sb, h, reihen[0]!, h, FARBE.warn, 2.2);
    s.rect(sb, h - 90, 25, 180, FARBE.stahl, FARBE.stahl);
  }
  s.mass(reihen[0]!, 0, reihen[reihen.length - 1]!, 0, -420, `Tiefe ${m(v.tiefe, 0)}`);
  s.mass(sb, v.ebenen[v.ebenen.length - 1]! + 250, reihen[0]!, v.ebenen[v.ebenen.length - 1]! + 250, 250, `≥ ${m(EGS_WAND_ABSTAND_MIN)} (gewählt ${m(e.abstand)})`);
  v.ebenen.forEach((h, i) => s.mass(reihen[reihen.length - 1]!, 0, reihen[reihen.length - 1]!, h, -400 - i * 350, `Anschluss ${m(h)}`));
  s.text(-tw / 2, hW + 150, 'Wand', { groesse: 0.9 });
  s.text(reihen[reihen.length - 1]!, -700, 'schematisch – Aufbau nach EGS-Handbuch', { anker: 'end', groesse: 0.75 });
  return s.svg(0.06);
}
