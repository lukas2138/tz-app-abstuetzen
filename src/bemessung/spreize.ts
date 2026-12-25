// Spreize / Sprengwerk zwischen zwei Wänden – Praxishandbuch S. 44–45, 103, 122.
import { biegungSchub, bolzenAbstaende, bolzenHolzHolz, druckQuer, druckstab, fcAlphaD, nef, rechteck } from './ec5';
import { SPRENGWERK } from './handbuch';
import { wandlast, type WandlastEingabe } from './lasten';
import { GAMMA_G, GAMMA_Q, HOELZER, kmod as kmodF, WICHTEN, type HolzId, type Kled, type Nkl } from './material';
import { cm, grad, kN, last, m, RAD, zahl, type Bohrung, type Ergebnis, type Hinweis, type Nachweis, type Position, type Teilkarte } from './typen';
import { FARBE, Skizze } from './zeichnung';
import { beschriftung, bolzen, bolzenKopf, erdreich, holz, keilpaar, mauerwerk } from './details';

export interface SpreizeEingabe {
  wand: WandlastEingabe;
  /** lichter Abstand der Wände in mm */
  abstand: number;
  /** abzustützende Wandbreite in mm */
  breite: number;
  /** Höhe der Spreizbalkenachse über Gelände in mm */
  hoehe: number;
  /** Spreize (nur Spreizbalken), verstärkte Spreize (einseitige Strebe mit Zange, Handbuch S. 44) oder Sprengwerk (S. 45) */
  bauform: 'spreize' | 'verstaerkt' | 'sprengwerk';
  /** Sprengwerk klassisch: Spreizbalken mittig gestoßen, beidseitig gelascht, senkrechte Verschwertung (Handbuch S. 45) */
  gestossen?: boolean;
  /** lotrechter Abstand der Strebenanschlüsse am Streichbalken von der Spreizbalkenachse (Sprengwerk), mm */
  versatz: number;
  /** Strebenneigung zur Waagerechten (Sprengwerk), Grad */
  winkel: number;
  /** Abstand der Spreizen/Sprengwerke entlang der Wand in mm */
  achsabstand: number;
  holz: HolzId;
  nkl: Nkl;
  kled: Kled;
  spreiz: { b: number; h: number };
  strebe: { b: number; h: number };
  streich: { b: number; t: number };
  bolzenD: number;
  /** zwei benachbarte Spreizen waagerecht verschwertet → seitliche Knicklänge = Abstand der Verschwertungspunkte */
  verschwertet: boolean;
  /** feste Anzahl Spreizen (Last unbekannt) */
  anzahlFest?: number;
  /** Bemessungs-Kippmoment je m Wand in kNm/m statt aus der Wandlast (Last unbekannt) */
  momentD?: number;
}

/** Erhöht die Anzahl der Spreizen (kleinerer Achsabstand), bis alle EC5-Nachweise erfüllt sind. */
export function berechneSpreize(e: SpreizeEingabe): Ergebnis {
  if (e.anzahlFest && e.anzahlFest >= 1) return berechneSpreizeIntern({ ...e, achsabstand: e.breite / Math.round(e.anzahlFest) });
  const start = Math.max(1, Math.ceil(e.breite / e.achsabstand));
  let r = berechneSpreizeIntern(e);
  for (let anz = start + 1; anz <= start + 40 && e.breite / anz >= 400; anz++) {
    if (r.nachweise.filter((n) => n.art === 'EC5').every((n) => n.ed <= n.rd)) break;
    r = berechneSpreizeIntern({ ...e, achsabstand: e.breite / anz });
  }
  return r;
}

function berechneSpreizeIntern(e: SpreizeEingabe): Ergebnis {
  const holz = HOELZER[e.holz];
  const km = kmodF(e.nkl, e.kled);
  const hinweise: Hinweis[] = [];
  const ein = e.bauform === 'verstaerkt'; // einseitige Strebe (oben, an der abzustützenden Wand)
  const spr = e.bauform === 'sprengwerk' || ein; // mit Streben
  const voll = e.bauform === 'sprengwerk';
  const gest = voll && !!e.gestossen;
  const b = e.winkel * RAD;
  const tanB = Math.tan(b);
  const ts = e.streich.t;
  const L = e.abstand;
  // Klauenecke am Spreizbalken auf dessen Oberfläche (Issue #10): lotrechter Abstand Strebenanschluss – Balkenoberfläche
  const dv = spr ? Math.max(e.versatz - e.spreiz.h / 2, 50) : 0;
  const xk = spr ? dv / tanB : 0; // horizontaler Abstand Klauenecke von der Streichbalkenfläche
  if (spr && (ein ? ts + xk : 2 * (ts + xk)) >= L - 300) hinweise.push({ stufe: 'fehler', text: 'Streben reichen bis zur Mitte – Versatz verkleinern oder Winkel vergrößern.' });

  const wl = wandlast(e.wand);
  const Hw = e.wand.hoehe / 1000;
  const mD = e.momentD ?? GAMMA_G * (wl.mSchief + wl.hMin * (Hw / 2)) + GAMMA_Q * (wl.w * Hw * Hw) / 2; // kNm/m
  const hs = voll ? [e.hoehe - e.versatz, e.hoehe, e.hoehe + e.versatz] : ein ? [e.hoehe, e.hoehe + e.versatz] : [e.hoehe];
  const sumH2 = hs.reduce((s, h) => s + (h / 1000) ** 2, 0);
  const anz = Math.max(1, Math.ceil(e.breite / e.achsabstand - 1e-9));
  const abst = e.breite / anz;
  const H = hs.map((h) => (mD * (abst / 1000) * (h / 1000) / sumH2) * 1000); // N je Anschluss
  const Hges = H.reduce((s, x) => s + x, 0);

  const nachweise: Nachweis[] = [];
  const qsSp = rechteck(e.spreiz.b, e.spreiz.h);
  // Eigengewicht Spreizbalken (Handbuch: Holz bis 10 kN/m³)
  const gSp = (e.spreiz.b / 1000) * (e.spreiz.h / 1000) * WICHTEN.holz.wert; // kN/m = N/mm
  // Mittelteil
  const Ls = L - 2 * ts; // Spannweite Spreizbalken
  const lMitte = voll ? Ls - 2 * xk : Ls;
  const NdMitte = Hges;
  const vKnoten = voll ? Math.max(0, (H[2]! - H[0]!) * tanB) : ein ? H[1]! * tanB : 0; // N, nach unten
  // Sprengwerk: Knotenlasten symmetrisch (≈ V·xk); verstärkte Spreize: Einzellast V im Abstand xk vom Auflager
  const MdMitte = GAMMA_G * gSp * Ls ** 2 / 8 + (voll ? vKnoten * xk : ein ? (vKnoten * xk * (Ls - xk)) / Ls : 0);
  const lefSeite = e.verschwertet ? (voll ? Math.max(lMitte, xk) : Ls / 2) : Ls;
  const st = druckstab(holz, qsSp, voll ? Math.max(lMitte, xk) : Ls, lefSeite, km);
  const sigC = NdMitte / st.A;
  const bs = biegungSchub(holz, qsSp, MdMitte, GAMMA_G * gSp * (L - 2 * ts) / 2 + vKnoten, km);
  const eta1 = sigC / (st.knickY.kc * st.fc0d) + bs.sigmaM / bs.fmd;
  const eta2 = sigC / (st.knickZ.kc * st.fc0d) + 0.7 * bs.sigmaM / bs.fmd;
  nachweise.push({ titel: `Spreizbalken ${zahl(e.spreiz.b / 10, 0)}/${zahl(e.spreiz.h / 10, 0)} cm – Druck + Biegung (Knicken in der Ebene)`, ed: eta1, rd: 1, einheit: '–', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 6.23', detail: `N_d = ${kN(NdMitte)}, M_d = ${zahl(MdMitte / 1e6, 2)} kNm, Knicklänge ${m(st.knickY.lef)}, kc = ${zahl(st.knickY.kc, 3)}` });
  nachweise.push({ titel: 'Spreizbalken – Druck + Biegung (seitliches Knicken)', ed: eta2, rd: 1, einheit: '–', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 6.24 (km = 0,7)', detail: `Knicklänge ${m(st.knickZ.lef)}, kc = ${zahl(st.knickZ.kc, 3)}` });
  nachweise.push({ titel: 'Spreizbalken – Schub', ed: bs.tau, rd: bs.fvd, einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.7' });
  const qdSB = druckQuer(holz, Math.min(e.spreiz.b, e.streich.b), e.spreiz.h, 1000, 1000, km);
  nachweise.push({ titel: 'Streichbalken – Querdruck am Spreizbalken', ed: H[spr ? 1 : 0]!, rd: qdSB.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5' });

  const d = e.bolzenD;
  const ab = bolzenAbstaende(d);
  const rdB = bolzenHolzHolz(holz, Math.min(e.strebe.h, 8 * d), 0, Math.min(e.streich.t, e.spreiz.b), 0, d, km).Rd;
  let nKn = 3;
  let NdStrebe = 0;
  let lStrebe = 0;
  if (spr) {
    const Hmax = ein ? H[1]! : Math.max(H[0]!, H[2]!);
    NdStrebe = Hmax / Math.cos(b);
    lStrebe = Math.hypot(xk, dv);
    const qsSt = rechteck(e.strebe.b, e.strebe.h);
    const s2 = druckstab(holz, qsSt, lStrebe, lStrebe, km);
    nachweise.push({ titel: `Strebe ${zahl(e.strebe.b / 10, 0)}/${zahl(e.strebe.h / 10, 0)} cm – Knicken`, ed: NdStrebe, rd: s2.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.3.2', detail: `Länge ${m(lStrebe)}, kc = ${zahl(s2.kc, 3)}` });
    const hh = e.strebe.h / 2;
    nachweise.push({ titel: 'Strebenklaue – lotrechte Fläche', ed: Hmax / (e.strebe.b * hh / Math.cos(b)), rd: fcAlphaD(holz, e.winkel, km), einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 6.16' });
    nachweise.push({ titel: 'Strebenklaue – waagerechte Fläche', ed: (Hmax * tanB) / (e.strebe.b * hh / Math.sin(b)), rd: fcAlphaD(holz, 90 - e.winkel, km), einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 6.16' });
    while (nKn < 12 && nef(nKn, ab.a1, d) * rdB < Hmax * tanB) nKn++;
    nachweise.push({ titel: `Knaggen – ${nKn} Bolzen M${d}`, ed: Hmax * Math.max(1, tanB), rd: nef(nKn, ab.a1, d) * rdB, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 8.6/8.34' });
  }

  // Sprengwerk klassisch: Stoß in Spreizbalkenmitte mit zwei seitlichen Laschen (Querschnitt wie Strebe) – Laschen übernehmen das Biegemoment,
  // der Druck geht über Kontakt im Stoß. Bolzengruppe je Seite, Hebelarm = Abstand der Gruppenschwerpunkte (Annahme, EC5 8.5)
  let nLa = 0;
  let laL = 0;
  if (gest) {
    const qsLa = rechteck(e.strebe.b, e.strebe.h);
    const W = (qsLa.b * qsLa.h ** 2) / 6;
    const bsLa = biegungSchub(holz, qsLa, MdMitte / 2, 0, km);
    nachweise.push({ titel: `Laschen 2 × ${zahl(e.strebe.b / 10, 0)}/${zahl(e.strebe.h / 10, 0)} cm am Stoß – Biegung`, ed: MdMitte / 2 / W, rd: bsLa.fmd, einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.6 (je Lasche halbes Moment)', detail: `M_d am Stoß ${zahl(MdMitte / 1e6, 2)} kNm` });
    const rd2 = bolzenHolzHolz(holz, e.strebe.b, 0, e.spreiz.b, 0, d, km).Rd * 2; // zweischnittig
    nLa = 2;
    const hebel = (n: number): number => 2 * (ab.a3t + ((n - 1) * ab.a1) / 2);
    while (nLa < 10 && nef(nLa, ab.a1, d) * rd2 < MdMitte / hebel(nLa)) nLa++;
    laL = 2 * (ab.a3t + (nLa - 1) * ab.a1 + ab.a4);
    nachweise.push({ titel: `Laschenstoß – ${nLa} Bolzen M${d} je Seite (zweischnittig)`, ed: MdMitte / hebel(nLa), rd: nef(nLa, ab.a1, d) * rd2, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 8.6/8.34 (Kräftepaar aus M_d über den Abstand der Bolzengruppen)', detail: `Hebelarm ${m(hebel(nLa))}, Laschenlänge ${m(laL)}` });
    hinweise.push({ stufe: 'info', text: `Sprengwerk klassisch (Handbuch S. 45): Spreizbalken mittig gestoßen, Stoßflächen rechtwinklig und satt (Druck über Kontakt); beidseitig Laschen ${zahl(e.strebe.b / 10, 0)}/${zahl(e.strebe.h / 10, 0)} cm, je ${m(laL)} lang, mit ${nLa} Bolzen je Seite des Stoßes. Senkrechte Verschwertung von oberer zu unterer Strebe über den Spreizbalken. Der Knicknachweis setzt einen biegesteifen Stoß voraus.` });
  }
  if (ein) hinweise.push({ stufe: 'info', text: 'Verstärkte Spreize (Handbuch S. 44): eine Strebe vom Streichbalken der abzustützenden Wand schräg nach unten auf den Spreizbalken, mit Zange zum Streichbalken. Die Spreize nimmt nur Horizontalkräfte auf; die Strebe steht auf der Seite der abzustützenden Wand.' });

  // Handbuchtabelle
  const zeile = SPRENGWERK.find((z) => L / 1000 <= z.abstandM + 1e-9);
  if (!zeile) {
    hinweise.push({ stufe: 'warnung', text: 'Wandabstand > 800 cm: außerhalb der Handbuchtabelle (Holzsprengwerke bis ca. 1500 cm möglich, dann Fachplanung).' });
  } else {
    const ok = (ist: { b: number; h: number }, soll: readonly number[]): boolean => Math.min(ist.b, ist.h) / 10 >= Math.min(soll[0]!, soll[1]!) && Math.max(ist.b, ist.h) / 10 >= Math.max(soll[0]!, soll[1]!);
    if (!ok(e.spreiz, zeile.spreiz)) hinweise.push({ stufe: 'fehler', text: `Handbuchtabelle (Abstand ≤ ${Math.round(zeile.abstandM * 100)} cm): Spreizbalken mind. ${zeile.spreiz.join('/')} cm.` });
    if (spr && !ok(e.strebe, zeile.strebe)) hinweise.push({ stufe: 'fehler', text: `Handbuchtabelle: Streben/Spannhölzer mind. ${zeile.strebe.join('/')} cm.` });
    if (!ok({ b: e.streich.b, h: e.streich.t }, zeile.streich)) hinweise.push({ stufe: 'fehler', text: `Handbuchtabelle: Streichbalken mind. ${zeile.streich.join('/')} cm.` });
  }
  hinweise.push({ stufe: 'warnung', text: 'Das Gegenlager (Nachbarwand) muss die Kräfte aufnehmen können – ggf. im Nachbargebäude innen abstützen (Strebstützen/Schalungsstützen über die Geschosse bis ins Fundament, Handbuch S. 25–27).' });
  hinweise.push({ stufe: 'warnung', text: 'Keile lockern sich durch Witterung: Streichbalken mit Schrauben/Bolzen an der Wand fixieren und Keile regelmäßig prüfen (Handbuch S. 44). Montagezeit 2–3 h – Arbeitsbereich darunter räumen.' });
  hinweise.push({ stufe: 'info', text: `Lastansatz wie Strebstütze (starre Wand um den Fußpunkt). Horizontalkraft je Spreize (Bemessungswert) ${kN(Hges)}; Achsabstand ${m(abst)}.` });

  const lSpreiz = L - 2 * ts - 30; // 15 mm Keilspiel je Seite
  const streichL = voll ? 2 * e.versatz + e.spreiz.h + 2 * 600 : ein ? e.versatz + e.spreiz.h + 2 * 600 : e.spreiz.h + 2 * 600;
  const qs = (x: { b: number; h: number }): string => `${zahl(x.b / 10, 0)}/${zahl(x.h / 10, 0)} cm`;
  const knL = Math.max(500, ab.a3t + (nKn - 1) * ab.a1 + ab.a4 + 20);
  const mat: Position[] = [
    { pos: 'SP', bezeichnung: 'Spreizbalken (ab ca. 600 cm zweiteilig, mittig gestoßen und beidseitig gelascht)', querschnitt: qs(e.spreiz), laenge: Math.round(lSpreiz), anzahl: anz },
    { pos: 'SB', bezeichnung: 'Streichbalken (je Wand)', querschnitt: `${zahl(e.streich.b / 10, 0)}/${zahl(e.streich.t / 10, 0)} cm`, laenge: Math.round(streichL), anzahl: 2 * anz },
    { pos: 'MK', bezeichnung: 'Mittelknagge unter dem Spreizbalken (je Wand)', querschnitt: qs(e.spreiz), laenge: knL, anzahl: 2 * anz },
    { pos: 'Ke', bezeichnung: 'Keilpaare (Spreizbalken und Streben)', querschnitt: '–', laenge: 0, anzahl: (voll ? 6 : ein ? 3 : 2) * anz },
  ];
  if (spr) {
    const nSt = voll ? 4 : 1;
    mat.push({ pos: 'ST', bezeichnung: voll ? 'Strebe (oben/unten, je Seite)' : 'Strebe (einseitig, oben)', querschnitt: qs(e.strebe), laenge: Math.ceil(lStrebe + 100), anzahl: nSt * anz, bemerkung: `Klauen wie Strebstütze, Winkel ${grad(e.winkel)}` });
    mat.push({ pos: 'KN', bezeichnung: 'Knagge für Strebe (Streichbalken und Spreizbalken)', querschnitt: qs(e.strebe), laenge: knL, anzahl: 2 * nSt * anz });
    mat.push({ pos: 'B', bezeichnung: `Bolzen M${d} mit 2 Scheiben ≥ ${3 * d}×${3 * d}×${Math.ceil(0.3 * d)} mm`, querschnitt: `M${d}`, laenge: Math.ceil((e.strebe.h + e.spreiz.b + 40 + 2 * 0.8 * d) / 10) * 10, anzahl: (2 * nSt + 2) * nKn * anz });
    if (ein) mat.push({ pos: 'Z', bezeichnung: 'Zange (beidseitig) Streichbalken – Strebe, verbolzt', querschnitt: '4,5/24 cm', laenge: Math.ceil((Math.hypot(xk * 0.6, dv * 0.6) + 400) / 100) * 100, anzahl: 2 * anz });
    else mat.push({ pos: 'Z', bezeichnung: gest ? 'senkrechte Verschwertung obere – untere Strebe (beidseitig)' : 'Zange/Verschwertung Bohle', querschnitt: gest ? '4,5/24 cm' : '4/30 cm', laenge: gest ? Math.ceil((2 * e.versatz + 300) / 100) * 100 : 3000, anzahl: 4 * anz });
  }
  if (gest) {
    mat.push({ pos: 'LA', bezeichnung: 'Lasche am Stoß des Spreizbalkens (beidseitig)', querschnitt: qs(e.strebe), laenge: Math.ceil(laL / 10) * 10, anzahl: 2 * anz });
    mat.push({ pos: 'BL', bezeichnung: `Bolzen M${d} für Laschen mit 2 Scheiben und Mutter`, querschnitt: `M${d}`, laenge: Math.ceil((2 * e.strebe.b + e.spreiz.b + 2 * 0.3 * d + 2 * 0.8 * d + 20) / 10) * 10, anzahl: 2 * nLa * anz });
  }
  if (e.verschwertet && anz >= 2) mat.push({ pos: 'V', bezeichnung: 'waagerechte Kreuzverschwertung benachbarter Spreizen', querschnitt: '4,5/24 cm', laenge: Math.ceil((Math.hypot(abst, L / 3) + 300) / 100) * 100, anzahl: 2 * (anz - 1) * 3 });

  const bohr: Bohrung[] = [
    { bauteil: 'Streichbalken / Mauerwerk', lage: 'oberhalb und unterhalb des Spreizbalkens, mind. 2 je Streichbalken', durchmesser: d + 1, tiefe: `Holz durchgehend, Mauerwerk mit Kernbohrung`, anzahl: 4 * anz, verbindungsmittel: `Gewindestange M${d}, innen Lastverteilholz` },
  ];
  if (spr) bohr.push({ bauteil: 'Knaggen', lage: `je Knagge ${nKn} Bolzen in Achse, erster ${cm(ab.a3t)} vom belasteten Ende, Abstand ${cm(ab.a1)}`, durchmesser: d + 1, tiefe: 'durchgehend', anzahl: (voll ? 8 : 2) * nKn * anz, verbindungsmittel: `Bolzen M${d}, Muttern wandseitig eingelassen` });

  const zus = [
    `Spreizbalken ${m(lSpreiz, 3)} (lichter Wandabstand ${m(L)} − 2 × Streichbalken ${cm(ts)} − 2 × 15 mm Keilspiel); Enden rechtwinklig.`,
    ...(spr ? [`${ein ? 'Strebe (einseitig)' : 'Streben'}: Länge auf der Mittellinie ${m(lStrebe, 3)}, Neigung ${grad(e.winkel)}; Klauenecke am Spreizbalken auf der Balkenoberfläche, ${m(xk + ts, 3)} von der Wandfläche; Knagge am Streichbalken ${m(e.versatz)} ${ein ? 'über' : 'über/unter'} der Spreizbalkenachse.`] : []),
    ...(gest ? [`Spreizbalken zweiteilig je ${m(lSpreiz / 2 - 2, 3)}, Stoß in der Mitte rechtwinklig; Laschen ${m(laL)} lang, ${nLa} Bolzen je Seite des Stoßes.`] : []),
  ];

  // ---------- Zuschnittkarten (Issue #9) ----------
  const knX = Array.from({ length: nKn }, (_, k) => ab.a3t + k * ab.a1);
  const teile: Teilkarte[] = [
    {
      pos: 'SP', laenge: lSpreiz, hoehe: e.spreiz.h, links: 'Ende', rechts: 'Ende',
      angaben: [
        { name: 'Länge', wert: `${m(lSpreiz, 3)} (lichter Wandabstand ${m(L)} − 2 × Streichbalken ${cm(ts)} − 2 × 15 mm Keilspiel)` },
        { name: 'Enden', wert: 'rechtwinklig' },
        ...(spr ? [{ name: 'Knaggen für die Streben (oben und unten)', wert: `${m(xk + ts, 3)} von der Wandfläche ≙ ${m(xk - 15, 3)} ab Balkenende, beidseitig` }] : []),
      ],
      hinweis: 'Ab ca. 600 cm zweiteilig, mittig gestoßen und beidseitig gelascht.',
    },
    {
      pos: 'SB', laenge: streichL, hoehe: e.streich.b, links: 'unten', rechts: 'oben',
      angaben: [
        { name: 'Länge', wert: m(streichL) },
        { name: 'Spreizbalkenachse', wert: `${m(streichL / 2)} ab Unterkante (mittig)` },
        { name: 'Mittelknagge', wert: `unter dem Spreizbalken, Oberkante ${m(streichL / 2 - e.spreiz.h / 2)} ab Unterkante` },
        ...(spr ? [{ name: 'Knaggen für die Streben', wert: `${m(e.versatz)} über und unter der Spreizbalkenachse (${m(streichL / 2 - e.versatz)} / ${m(streichL / 2 + e.versatz)} ab Unterkante)` }] : []),
      ],
      bohrText: `Gewindestangen M${d} zur Wand (Ø ${d + 1} mm, Holz durchgehend, Mauerwerk mit Kernbohrung): oberhalb und unterhalb des Spreizbalkens, mind. 2 je Streichbalken.`,
    },
  ];
  if (spr) {
    const hh = e.strebe.h / 2;
    const tB = tanB;
    const kante = lStrebe - hh * (tB + 1 / tB);
    teile.push({
      pos: 'ST', laenge: lStrebe, laengeText: `Länge auf der Mittellinie ${m(lStrebe, 3)}`, hoehe: e.strebe.h, links: 'Streichbalken', rechts: 'Spreizbalken',
      umriss: [[0, 0], [hh / tB, hh], [lStrebe - hh * tB, hh], [lStrebe, 0], [lStrebe - hh / tB, -hh], [hh * tB, -hh]],
      kanten: [{ y: hh, x1: hh / tB, x2: lStrebe - hh * tB, text: `Kante ${m(kante, 3)}` }],
      winkel: [{ x: hh / tB, y: hh, text: grad(e.winkel), anker: 'start' }, { x: hh * tB, y: -hh, text: grad(90 - e.winkel), anker: 'start' }],
      angaben: [
        { name: 'Länge auf der Mittellinie', wert: m(lStrebe, 3) },
        { name: 'Kanten zwischen den Klauen', wert: m(kante, 3) },
        { name: 'Klaue an beiden Enden (wie Strebstütze)', wert: `lotrechte Fläche ${cm(hh / Math.cos(b))}, waagerechte Fläche ${cm(hh / Math.sin(b))}` },
        { name: 'Sägeeinstellung (Gehrung)', wert: `lotrechte Fläche ${grad(e.winkel)}, waagerechte Fläche ${grad(90 - e.winkel)}` },
      ],
      hinweis: `Neigung ${grad(e.winkel)}. Von der Mittellinie aus anreißen (Handbuch S. 102).${e.winkel > 45 ? ' Gehrungen über 45°: Zimmereisäge oder Schablone.' : ''}`,
    });
    teile.push({
      pos: 'KN', laenge: knL, hoehe: e.strebe.b, links: 'belastetes Ende', rechts: 'Ende',
      bohrungen: knX.map((x) => ({ x, d: d + 1 })),
      angaben: [
        { name: 'Länge', wert: m(knL) },
        { name: `Bohrungen (${nKn} × Ø ${d + 1} mm, durchgehend mit dem Grundholz)`, wert: `${knX.map((x) => m(x)).join(' / ')} ab belastetem Ende, in der Achse` },
      ],
      hinweis: 'Muttern wandseitig eingelassen.',
    });
  }

  return {
    teile,
    titel: gest ? 'Sprengwerk klassisch (Spreizbalken gestoßen) zwischen zwei Wänden' : voll ? 'Sprengwerk zwischen zwei Wänden' : ein ? 'Verstärkte Spreize zwischen zwei Wänden' : 'Spreize zwischen zwei Wänden',
    kennwerte: [
      { name: 'Anzahl', wert: `${anz} im Achsabstand ${m(abst)}` },
      { name: 'Spreizbalken N_d / M_d', wert: `${kN(NdMitte)} / ${last(MdMitte / 1e6, 'kNm')}` },
      ...(spr ? [{ name: 'Strebe N_d / Länge', wert: `${kN(NdStrebe)} / ${m(lStrebe)}` }] : []),
      { name: 'Höhe Spreizbalkenachse', wert: m(e.hoehe) },
      { name: 'kmod / Holz', wert: `${zahl(km)} / ${holz.id}` },
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: zus,
    bohrungen: bohr,
    montage: [
      'Streichbalken an beiden Wänden aufstellen, unterfüttern bzw. abstützen und ggf. andübeln/verbolzen.',
      'Mittelknaggen unter dem Spreizbalken an die Streichbalken bolzen.',
      'Spreizbalken auf die Mittelknaggen legen und beidseitig mit Keilpaaren verkeilen.',
      ...(spr ? ['Streben einsetzen und verkeilen; alle Keile gleichmäßig antreiben und danach den Sitz der Strebenkeile erneut prüfen.', 'Zangen/Verschwertungen anbringen.'] : []),
      'Streichbalken mit Schrauben/Bolzen an der Wand fixieren.',
      'Keile regelmäßig kontrollieren.',
    ],
    zeichnungen: [
      { titel: 'Seitenansicht', svg: zeichne(e, { xk, dv, lStrebe, knL, nKn, laL, nLa, streichL }) },
      { titel: 'Vorderansicht – auf die Wand gesehen', svg: zeichneVorne(e, anz, abst) },
      { titel: 'Draufsicht', svg: zeichneOben(e, anz, abst, laL) },
    ],
    werte: { anzahl: anz, Hges },
    baugruppen: [
      { name: 'Spreizbalken', anzahl: anz, teile: [{ pos: 'SP', anzahl: 1 }] },
      { name: 'Streichbalken mit Mittelknagge', anzahl: 2 * anz, teile: [{ pos: 'SB', anzahl: 1 }, { pos: 'MK', anzahl: 1 }] },
    ],
  };
}

interface SprGeo { xk: number; dv: number; lStrebe: number; knL: number; nKn: number; laL: number; nLa: number; streichL: number }

/** Seitenansicht zwischen den Wänden mit Streichbalken, Mittelknaggen, Keilpaaren, Streben mit Knaggen und Bolzen, Laschen bzw. Zange */
function zeichne(e: SpreizeEingabe, g: SprGeo): string {
  const s = new Skizze(1.1);
  const L = e.abstand;
  const ts = e.streich.t;
  const tw = Math.max(e.wand.dicke, 250);
  const d = e.bolzenD;
  const voll = e.bauform === 'sprengwerk';
  const ein = e.bauform === 'verstaerkt';
  const spr = voll || ein;
  const gest = voll && !!e.gestossen;
  const hS = e.spreiz.h;
  const yo = e.hoehe + hS / 2, yu = e.hoehe - hS / 2; // Ober-/Unterkante Spreizbalken
  const top = Math.max(e.hoehe + e.versatz + 1200, e.hoehe + 1500);
  // Ausschnitt um den Spreizbalken (Wände oben und unten abgebrochen), damit die Details lesbar bleiben
  const yMin = Math.max(0, e.hoehe - Math.max(g.streichL / 2, e.versatz) - 700);
  mauerwerk(s, -tw, yMin, tw, top - yMin);
  mauerwerk(s, L, yMin, tw, top - yMin);
  for (const x0 of [-tw, L]) for (const yy of [yMin, top]) s.linie(x0 - 80, yy - 40, x0 + tw + 80, yy + 40, FARBE.mass, 1, '20 10');
  if (yMin <= 0) erdreich(s, -tw - 400, L + tw + 400, 0);
  const tk = e.strebe.h;
  // Streichbalken (links ggf. länger, rechts bei der verstärkten Spreize kurz)
  const slL = g.streichL;
  const slR = ein ? hS + 1200 : g.streichL;
  const yL0 = voll ? e.hoehe - slL / 2 : ein ? yu - 600 : e.hoehe - slL / 2;
  holz(s, 0, yL0, ts, slL, true);
  holz(s, L - ts, e.hoehe - slR / 2, ts, slR, true);
  for (const [x0, y0, sl] of [[0, yL0, slL], [L - ts, e.hoehe - slR / 2, slR]] as const) {
    for (const y of [y0 + 200, y0 + sl - 200]) bolzen(s, x0 === 0 ? -tw : L - ts, y, x0 === 0 ? ts : L + tw, y, d);
  }
  // Mittelknaggen unter dem Spreizbalken
  for (const [x, r] of [[ts, 1], [L - ts, -1]] as const) {
    const xk0 = r > 0 ? x : x - tk;
    holz(s, xk0, yu - g.knL, tk, g.knL);
    for (let k = 0; k < g.nKn; k++) bolzenKopf(s, xk0 + tk / 2, yu - g.knL + (g.knL * (k + 0.5)) / g.nKn, d * 0.8);
  }
  // Spreizbalken mit Keilpaaren an beiden Enden
  keilpaar(s, ts, yu, 15, hS);
  keilpaar(s, L - ts - 15, yu, 15, hS);
  if (gest) {
    holz(s, ts + 15, yu, L / 2 - ts - 17, hS);
    holz(s, L / 2 + 2, yu, L / 2 - ts - 17, hS);
    s.rect(L / 2 - g.laL / 2, yu + hS * 0.1, g.laL, hS * 0.8, 'rgba(217,168,102,.85)', FARBE.holzRand);
    for (const sgn of [-1, 1]) for (let k = 0; k < g.nLa; k++) bolzenKopf(s, L / 2 + sgn * (g.laL / 2 - 80 - k * ((g.laL / 2 - 160) / Math.max(g.nLa - 1, 1))), e.hoehe, d * 0.8);
  } else holz(s, ts + 15, yu, L - 2 * ts - 30, hS);
  if (spr) {
    const seiten = ein ? [0] : [0, 1];
    const lagen = ein ? [1] : [1, -1];
    for (const seite of seiten) {
      const sx = seite === 0 ? 1 : -1;
      const xw = seite === 0 ? ts : L - ts;
      const xs = xw + sx * g.xk;
      for (const lage of lagen) {
        const yw = e.hoehe + lage * e.versatz;
        const ys = lage > 0 ? yo : yu;
        s.poly(klaueStrebe(xw, yw, xs, ys, e.strebe.h / 2, e.winkel * RAD), FARBE.holz);
        // Knagge am Streichbalken (über bzw. unter der Klaue) und am Spreizbalken (hinter der Klaue)
        const kx = sx > 0 ? xw : xw - tk;
        const ky = lage > 0 ? yw : yw - g.knL;
        holz(s, kx, ky, tk, g.knL, true);
        for (let k = 0; k < g.nKn; k++) bolzenKopf(s, kx + tk / 2, ky + (g.knL * (k + 0.5)) / g.nKn, d * 0.8);
        const sxk = sx > 0 ? xs : xs - g.knL;
        const syk = lage > 0 ? yo : yu - tk;
        holz(s, sxk, syk, g.knL, tk, true);
        for (let k = 0; k < g.nKn; k++) bolzenKopf(s, sxk + (g.knL * (k + 0.5)) / g.nKn, syk + tk / 2, d * 0.8);
      }
      if (gest) {
        const xv = xw + sx * g.xk * 0.45;
        s.rect(xv - 120, e.hoehe - e.versatz * 0.75, 240, 1.5 * e.versatz, 'rgba(201,150,90,.6)', FARBE.holzRand);
        for (const yy of [e.hoehe - e.versatz * 0.55, e.hoehe, e.hoehe + e.versatz * 0.55]) bolzenKopf(s, xv, yy, d * 0.8);
      }
    }
    if (ein) {
      const mx = ts + g.xk * 0.55, my = yo + (g.dv * 0.45);
      s.balken(ts, yo + 150, mx, my, 240, 'rgba(201,150,90,.6)');
      bolzenKopf(s, ts / 2 + 20, yo + 150, d * 0.8);
      bolzenKopf(s, mx, my, d * 0.8);
      beschriftung(s, (ts + mx) / 2, (yo + 150 + my) / 2, 'Zange (beidseitig, verbolzt)', L * 0.45, yo + e.versatz + 500);
    }
    if (voll) s.winkel(ts, e.hoehe - e.versatz, 500, 0, e.winkel, grad(e.winkel));
    else s.winkel(ts + g.xk, yo, 450, 180 - e.winkel, 180, grad(e.winkel));
    s.mass(ein ? ts : L - ts, e.hoehe, ein ? ts : L - ts, e.hoehe + e.versatz, ein ? 300 : 400, m(e.versatz));
    s.text(ts + g.xk / 2 + 250, yo + g.dv / 2 + 250, `Strebe ${m(g.lStrebe)}`, { farbe: FARBE.mass, fett: true, groesse: 0.8, anker: 'start' });
    s.mass(ts, yu, ts + g.xk, yu, -(voll ? e.versatz : 0) - 400, m(g.xk));
    beschriftung(s, ts + g.xk * 0.3, e.hoehe + e.versatz - g.dv * 0.3, 'Strebe', -tw - 600, e.hoehe + e.versatz + 300);
    beschriftung(s, ts + tk / 2, e.hoehe + e.versatz + g.knL * 0.6, 'Knagge mit Bolzen', -tw - 600, e.hoehe + e.versatz + 800);
    if (gest) beschriftung(s, L / 2, yo - hS * 0.2, 'Stoß mit Laschen beidseitig', L / 2 + 300, yo + e.versatz + 600);
    if (gest) beschriftung(s, ts + g.xk * 0.45, e.hoehe - e.versatz * 0.6, 'senkrechte Verschwertung', -tw - 600, e.hoehe - e.versatz - 300);
  }
  beschriftung(s, L * 0.65, e.hoehe, 'Spreizbalken', L + tw + 500, e.hoehe + 450);
  beschriftung(s, L - ts - 7, yu + 30, 'Keilpaar', L + tw + 500, e.hoehe - 150);
  beschriftung(s, L - ts - tk / 2, yu - g.knL / 2, 'Mittelknagge', L + tw + 500, yu - g.knL - 250);
  beschriftung(s, L - ts / 2, e.hoehe + slR / 2 - 100, 'Streichbalken, mit der Wand verbolzt', L + tw + 500, e.hoehe + slR / 2 + 600);
  s.mass(0, top, L, top, 300, `lichter Abstand ${m(L)}`);
  s.text(L / 2, yMin - 400, `Spreizbalkenachse ${m(e.hoehe)} über Gelände`, { groesse: 0.8, farbe: FARBE.mass });
  return s.svg(0.05);
}

/** Länge der Streichbalken (wie in der Seitenansicht) */
function streichLaenge(e: SpreizeEingabe): number {
  return e.bauform === 'sprengwerk' ? 2 * e.versatz + e.spreiz.h + 1200 : e.spreiz.h + 1200;
}

/** Vorderansicht: auf eine Wand gesehen – Streichbalken, Spreizbalken im Querschnitt, Streben (Sprengwerk) */
function zeichneVorne(e: SpreizeEingabe, anz: number, abst: number): string {
  const s = new Skizze(1.1);
  const B = e.breite;
  const sl = streichLaenge(e);
  const top = Math.max(e.hoehe + e.versatz + 1200, e.hoehe + 1500);
  s.boden(-400, B + 400, 0);
  mauerwerk(s, -300, 0, B + 600, top, true);
  const xs = Array.from({ length: anz }, (_, i) => abst / 2 + i * abst);
  for (const x of xs) {
    s.rect(x - e.streich.b / 2, e.hoehe - sl / 2, e.streich.b, sl, FARBE.holz2);
    if (e.bauform === 'sprengwerk') s.rect(x - e.strebe.b / 2, e.hoehe - e.versatz, e.strebe.b, 2 * e.versatz, 'rgba(233,196,143,.9)');
    if (e.bauform === 'verstaerkt') s.rect(x - e.strebe.b / 2, e.hoehe, e.strebe.b, e.versatz, 'rgba(233,196,143,.9)');
    s.rect(x - e.spreiz.b / 2, e.hoehe - e.spreiz.h / 2, e.spreiz.b, e.spreiz.h, FARBE.holz);
  }
  if (anz >= 2) s.mass(xs[0]!, e.hoehe - sl / 2, xs[1]!, e.hoehe - sl / 2, -500, `Achsabstand ${m(abst)}`);
  s.mass(0, -150, B, -150, -300, `Wandbreite ${m(B)}`);
  s.mass(B + 300, 0, B + 300, e.hoehe, -300, m(e.hoehe));
  return s.svg(0.05);
}

/** Draufsicht: beide Wände, Spreizbalken, Streichbalken, waagerechte Verschwertung */
function zeichneOben(e: SpreizeEingabe, anz: number, abst: number, laL = 0): string {
  const s = new Skizze(1.1);
  const B = e.breite;
  const L = e.abstand;
  const ts = e.streich.t;
  const tw = Math.max(e.wand.dicke, 250);
  mauerwerk(s, -300, -tw, B + 600, tw);
  mauerwerk(s, -300, L, B + 600, tw);
  const xs = Array.from({ length: anz }, (_, i) => abst / 2 + i * abst);
  if (e.verschwertet)
    for (let i = 0; i + 1 < anz; i++) {
      s.balken(xs[i]!, ts + 300, xs[i + 1]!, L - ts - 300, 45, 'rgba(160,120,60,.45)');
      s.balken(xs[i]!, L - ts - 300, xs[i + 1]!, ts + 300, 45, 'rgba(160,120,60,.45)');
    }
  for (const x of xs) {
    s.rect(x - e.streich.b / 2, 0, e.streich.b, ts, FARBE.holz2);
    s.rect(x - e.streich.b / 2, L - ts, e.streich.b, ts, FARBE.holz2);
    s.rect(x - e.spreiz.b / 2, ts + 15, e.spreiz.b, L - 2 * ts - 30, FARBE.holz);
    if (laL > 0) for (const sg of [-1, 1]) s.rect(x + sg * (e.spreiz.b / 2) + (sg > 0 ? 0 : -e.strebe.b), L / 2 - laL / 2, e.strebe.b, laL, FARBE.holz2);
  }
  if (anz >= 2) s.mass(xs[0]!, L + tw, xs[1]!, L + tw, 250, `Achsabstand ${m(abst)}`);
  s.mass(B + 300, 0, B + 300, L, -300, `lichter Abstand ${m(L)}`);
  if (e.verschwertet) s.text(B / 2, -tw - 300, 'benachbarte Spreizen waagerecht verschwertet', { groesse: 0.8 });
  return s.svg(0.05);
}

/**
 * Umriss einer Strebe mit Klauen an beiden Enden (Seitenansicht, mm): Klauenecke (xw, yw) am Streichbalken, (xs, ys) am Spreizbalken.
 * Wie zeichneBock der Strebstütze, gespiegelt je nach Lage (rechts/links, oben/unten).
 */
export function klaueStrebe(xw: number, yw: number, xs: number, ys: number, hh: number, b: number): [number, number][] {
  const sx = Math.sign(xs - xw) || 1;
  const sy = Math.sign(yw - ys) || 1;
  const w = hh / Math.sin(b); // waagerechte Fläche
  const l = hh / Math.cos(b); // lotrechte Fläche
  return [[xw, yw], [xw + sx * w, yw], [xs, ys + sy * l], [xs, ys], [xs - sx * w, ys], [xw, yw - sy * l]];
}
