// Spreize / Sprengwerk zwischen zwei Wänden – Praxishandbuch S. 44–45, 103, 122.
import { biegungSchub, bolzenAbstaende, bolzenHolzHolz, druckQuer, druckstab, fcAlphaD, nef, rechteck } from './ec5';
import { SPRENGWERK } from './handbuch';
import { wandlast, type WandlastEingabe } from './lasten';
import { GAMMA_G, GAMMA_Q, HOELZER, kmod as kmodF, WICHTEN, type HolzId, type Kled, type Nkl } from './material';
import { cm, grad, kN, last, m, RAD, zahl, type Bohrung, type Ergebnis, type Hinweis, type Nachweis, type Position, type Teilkarte } from './typen';
import { FARBE, Skizze } from './zeichnung';

export interface SpreizeEingabe {
  wand: WandlastEingabe;
  /** lichter Abstand der Wände in mm */
  abstand: number;
  /** abzustützende Wandbreite in mm */
  breite: number;
  /** Höhe der Spreizbalkenachse über Gelände in mm */
  hoehe: number;
  bauform: 'spreize' | 'sprengwerk';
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
  const spr = e.bauform === 'sprengwerk';
  const b = e.winkel * RAD;
  const tanB = Math.tan(b);
  const ts = e.streich.t;
  const L = e.abstand;
  const xk = spr ? e.versatz / tanB : 0; // horizontaler Abstand Knagge von der Streichbalkenfläche
  if (spr && 2 * (ts + xk) >= L - 300) hinweise.push({ stufe: 'fehler', text: 'Streben reichen bis zur Mitte – Versatz verkleinern oder Winkel vergrößern.' });

  const wl = wandlast(e.wand);
  const Hw = e.wand.hoehe / 1000;
  const mD = e.momentD ?? GAMMA_G * (wl.mSchief + wl.hMin * (Hw / 2)) + GAMMA_Q * (wl.w * Hw * Hw) / 2; // kNm/m
  const hs = spr ? [e.hoehe - e.versatz, e.hoehe, e.hoehe + e.versatz] : [e.hoehe];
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
  const lMitte = L - 2 * ts - 2 * xk;
  const NdMitte = Hges;
  const vKnoten = spr ? Math.max(0, (H[2]! - H[0]!) * tanB) : 0; // N, nach unten
  const MdMitte = GAMMA_G * gSp * (L - 2 * ts) ** 2 / 8 + (spr ? vKnoten * xk : 0);
  const lefSeite = e.verschwertet ? (spr ? Math.max(lMitte, xk) : (L - 2 * ts) / 2) : L - 2 * ts;
  const st = druckstab(holz, qsSp, spr ? Math.max(lMitte, xk) : L - 2 * ts, lefSeite, km);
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
    const Hmax = Math.max(H[0]!, H[2]!);
    NdStrebe = Hmax / Math.cos(b);
    lStrebe = Math.hypot(xk, e.versatz);
    const qsSt = rechteck(e.strebe.b, e.strebe.h);
    const s2 = druckstab(holz, qsSt, lStrebe, lStrebe, km);
    nachweise.push({ titel: `Strebe ${zahl(e.strebe.b / 10, 0)}/${zahl(e.strebe.h / 10, 0)} cm – Knicken`, ed: NdStrebe, rd: s2.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.3.2', detail: `Länge ${m(lStrebe)}, kc = ${zahl(s2.kc, 3)}` });
    const hh = e.strebe.h / 2;
    nachweise.push({ titel: 'Strebenklaue – lotrechte Fläche', ed: Hmax / (e.strebe.b * hh / Math.cos(b)), rd: fcAlphaD(holz, e.winkel, km), einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 6.16' });
    nachweise.push({ titel: 'Strebenklaue – waagerechte Fläche', ed: (Hmax * tanB) / (e.strebe.b * hh / Math.sin(b)), rd: fcAlphaD(holz, 90 - e.winkel, km), einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 6.16' });
    while (nKn < 12 && nef(nKn, ab.a1, d) * rdB < Hmax * tanB) nKn++;
    nachweise.push({ titel: `Knaggen – ${nKn} Bolzen M${d}`, ed: Hmax * Math.max(1, tanB), rd: nef(nKn, ab.a1, d) * rdB, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 8.6/8.34' });
  }

  // Handbuchtabelle
  const zeile = SPRENGWERK.find((z) => L / 1000 <= z.abstandM + 1e-9);
  if (!zeile) {
    hinweise.push({ stufe: 'warnung', text: 'Wandabstand > 8 m: außerhalb der Handbuchtabelle (Holzsprengwerke bis ca. 15 m möglich, dann Fachplanung).' });
  } else {
    const ok = (ist: { b: number; h: number }, soll: readonly number[]): boolean => Math.min(ist.b, ist.h) / 10 >= Math.min(soll[0]!, soll[1]!) && Math.max(ist.b, ist.h) / 10 >= Math.max(soll[0]!, soll[1]!);
    if (!ok(e.spreiz, zeile.spreiz)) hinweise.push({ stufe: 'fehler', text: `Handbuchtabelle (Abstand ≤ ${zahl(zeile.abstandM, 1)} m): Spreizbalken mind. ${zeile.spreiz.join('/')} cm.` });
    if (spr && !ok(e.strebe, zeile.strebe)) hinweise.push({ stufe: 'fehler', text: `Handbuchtabelle: Streben/Spannhölzer mind. ${zeile.strebe.join('/')} cm.` });
    if (!ok({ b: e.streich.b, h: e.streich.t }, zeile.streich)) hinweise.push({ stufe: 'fehler', text: `Handbuchtabelle: Streichbalken mind. ${zeile.streich.join('/')} cm.` });
  }
  hinweise.push({ stufe: 'warnung', text: 'Das Gegenlager (Nachbarwand) muss die Kräfte aufnehmen können – ggf. im Nachbargebäude innen abstützen (Strebstützen/Schalungsstützen über die Geschosse bis ins Fundament, Handbuch S. 25–27).' });
  hinweise.push({ stufe: 'warnung', text: 'Keile lockern sich durch Witterung: Streichbalken mit Schrauben/Bolzen an der Wand fixieren und Keile regelmäßig prüfen (Handbuch S. 44). Montagezeit 2–3 h – Arbeitsbereich darunter räumen.' });
  hinweise.push({ stufe: 'info', text: `Lastansatz wie Strebstütze (starre Wand um den Fußpunkt). Horizontalkraft je Spreize (Bemessungswert) ${kN(Hges)}; Achsabstand ${m(abst)}.` });

  const lSpreiz = L - 2 * ts - 30; // 15 mm Keilspiel je Seite
  const streichL = spr ? 2 * e.versatz + e.spreiz.h + 2 * 600 : e.spreiz.h + 2 * 600;
  const qs = (x: { b: number; h: number }): string => `${zahl(x.b / 10, 0)}/${zahl(x.h / 10, 0)} cm`;
  const knL = Math.max(500, ab.a3t + (nKn - 1) * ab.a1 + ab.a4 + 20);
  const mat: Position[] = [
    { pos: 'SP', bezeichnung: 'Spreizbalken (ab ca. 6 m zweiteilig, mittig gestoßen und beidseitig gelascht)', querschnitt: qs(e.spreiz), laenge: Math.round(lSpreiz), anzahl: anz },
    { pos: 'SB', bezeichnung: 'Streichbalken (je Wand)', querschnitt: `${zahl(e.streich.b / 10, 0)}/${zahl(e.streich.t / 10, 0)} cm`, laenge: Math.round(streichL), anzahl: 2 * anz },
    { pos: 'MK', bezeichnung: 'Mittelknagge unter dem Spreizbalken (je Wand)', querschnitt: qs(e.spreiz), laenge: knL, anzahl: 2 * anz },
    { pos: 'Ke', bezeichnung: 'Keilpaare (Spreizbalken und Streben)', querschnitt: '–', laenge: 0, anzahl: (spr ? 6 : 2) * anz },
  ];
  if (spr) {
    mat.push({ pos: 'ST', bezeichnung: 'Strebe (oben/unten, je Seite)', querschnitt: qs(e.strebe), laenge: Math.ceil(lStrebe + 100), anzahl: 4 * anz, bemerkung: `Klauen wie Strebstütze, Winkel ${grad(e.winkel)}` });
    mat.push({ pos: 'KN', bezeichnung: 'Knagge für Strebe (Streichbalken und Spreizbalken)', querschnitt: qs(e.strebe), laenge: knL, anzahl: 8 * anz });
    mat.push({ pos: 'B', bezeichnung: `Bolzen M${d} mit 2 Scheiben ≥ ${3 * d}×${3 * d}×${Math.ceil(0.3 * d)} mm`, querschnitt: `M${d}`, laenge: Math.ceil((e.strebe.h + e.spreiz.b + 40 + 2 * 0.8 * d) / 10) * 10, anzahl: 10 * nKn * anz });
    mat.push({ pos: 'Z', bezeichnung: 'Zange/Verschwertung Bohle', querschnitt: '4/30 cm', laenge: 3000, anzahl: 4 * anz });
  }
  if (e.verschwertet && anz >= 2) mat.push({ pos: 'V', bezeichnung: 'waagerechte Kreuzverschwertung benachbarter Spreizen', querschnitt: '4,5/24 cm', laenge: Math.ceil((Math.hypot(abst, L / 3) + 300) / 100) * 100, anzahl: 2 * (anz - 1) * 3 });

  const bohr: Bohrung[] = [
    { bauteil: 'Streichbalken / Mauerwerk', lage: 'oberhalb und unterhalb des Spreizbalkens, mind. 2 je Streichbalken', durchmesser: d + 1, tiefe: `Holz durchgehend, Mauerwerk mit Kernbohrung`, anzahl: 4 * anz, verbindungsmittel: `Gewindestange M${d}, innen Lastverteilholz` },
  ];
  if (spr) bohr.push({ bauteil: 'Knaggen', lage: `je Knagge ${nKn} Bolzen in Achse, erster ${cm(ab.a3t)} vom belasteten Ende, Abstand ${cm(ab.a1)}`, durchmesser: d + 1, tiefe: 'durchgehend', anzahl: 8 * nKn * anz, verbindungsmittel: `Bolzen M${d}, Muttern wandseitig eingelassen` });

  const zus = [
    `Spreizbalken ${m(lSpreiz, 3)} (lichter Wandabstand ${m(L)} − 2 × Streichbalken ${cm(ts)} − 2 × 15 mm Keilspiel); Enden rechtwinklig.`,
    ...(spr ? [`Streben: Länge auf der Mittellinie ${m(lStrebe, 3)}, Neigung ${grad(e.winkel)}; Knaggen am Spreizbalken ${m(xk + ts, 3)} von der Wandfläche, an den Streichbalken ${m(e.versatz)} über/unter der Spreizbalkenachse.`] : []),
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
      hinweis: 'Ab ca. 6 m zweiteilig, mittig gestoßen und beidseitig gelascht.',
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
    titel: spr ? 'Sprengwerk zwischen zwei Wänden' : 'Spreize zwischen zwei Wänden',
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
      { titel: 'Seitenansicht', svg: zeichne(e, xk, lStrebe) },
      { titel: 'Vorderansicht – auf die Wand gesehen', svg: zeichneVorne(e, anz, abst) },
      { titel: 'Draufsicht', svg: zeichneOben(e, anz, abst) },
    ],
    werte: { anzahl: anz, Hges },
    baugruppen: [
      { name: 'Spreizbalken', anzahl: anz, teile: [{ pos: 'SP', anzahl: 1 }] },
      { name: 'Streichbalken mit Mittelknagge', anzahl: 2 * anz, teile: [{ pos: 'SB', anzahl: 1 }, { pos: 'MK', anzahl: 1 }] },
    ],
  };
}

function zeichne(e: SpreizeEingabe, xk: number, lStrebe: number): string {
  const s = new Skizze(1.1);
  const L = e.abstand;
  const ts = e.streich.t;
  const tw = Math.max(e.wand.dicke, 250);
  const top = Math.max(e.hoehe + e.versatz + 1200, e.hoehe + 1500);
  s.boden(-tw - 300, L + tw + 300, 0);
  s.rect(-tw, 0, tw, top, FARBE.wand, FARBE.wandRand);
  s.rect(L, 0, tw, top, FARBE.wand, FARBE.wandRand);
  const spr = e.bauform === 'sprengwerk';
  const sl = spr ? 2 * e.versatz + e.spreiz.h + 1200 : e.spreiz.h + 1200;
  for (const x of [0, L - ts]) s.rect(x, e.hoehe - sl / 2, ts, sl, FARBE.holz2);
  s.rect(ts + 15, e.hoehe - e.spreiz.h / 2, L - 2 * ts - 30, e.spreiz.h, FARBE.holz);
  if (spr) {
    for (const seite of [0, 1]) {
      const xw = seite === 0 ? ts : L - ts;
      const xs = seite === 0 ? ts + xk : L - ts - xk;
      // Streben mit Klauen wie bei der Strebstütze: Ecke auf der Mittellinie, lotrechte Fläche hh/cos β, waagerechte hh/sin β
      for (const yw of [e.hoehe + e.versatz, e.hoehe - e.versatz]) s.poly(klaueStrebe(xw, yw, xs, e.hoehe, e.strebe.h / 2, e.winkel * RAD), 'rgba(233,196,143,.9)');
    }
    s.winkel(ts, e.hoehe - e.versatz, 500, 0, e.winkel, grad(e.winkel));
    s.mass(L - ts, e.hoehe, L - ts, e.hoehe + e.versatz, 400, m(e.versatz));
    s.text(ts + xk / 2 + 200, e.hoehe + e.versatz / 2 + 200, `${m(lStrebe)}`, { farbe: FARBE.mass, fett: true });
    s.mass(ts, e.hoehe - e.spreiz.h / 2, ts + xk, e.hoehe - e.spreiz.h / 2, -e.versatz - 300, m(xk));
  }
  s.mass(0, e.hoehe + e.spreiz.h / 2, L, e.hoehe + e.spreiz.h / 2, e.versatz + 700, `lichter Abstand ${m(L)}`);
  s.mass(-tw, 0, -tw, e.hoehe, -300, m(e.hoehe));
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
  s.rect(-300, 0, B + 600, top, FARBE.wand, FARBE.wandRand);
  const xs = Array.from({ length: anz }, (_, i) => abst / 2 + i * abst);
  for (const x of xs) {
    s.rect(x - e.streich.b / 2, e.hoehe - sl / 2, e.streich.b, sl, FARBE.holz2);
    if (e.bauform === 'sprengwerk') s.rect(x - e.strebe.b / 2, e.hoehe - e.versatz, e.strebe.b, 2 * e.versatz, 'rgba(233,196,143,.9)');
    s.rect(x - e.spreiz.b / 2, e.hoehe - e.spreiz.h / 2, e.spreiz.b, e.spreiz.h, FARBE.holz);
  }
  if (anz >= 2) s.mass(xs[0]!, e.hoehe - sl / 2, xs[1]!, e.hoehe - sl / 2, -500, `Achsabstand ${m(abst)}`);
  s.mass(0, -150, B, -150, -300, `Wandbreite ${m(B)}`);
  s.mass(B + 300, 0, B + 300, e.hoehe, -300, m(e.hoehe));
  return s.svg(0.05);
}

/** Draufsicht: beide Wände, Spreizbalken, Streichbalken, waagerechte Verschwertung */
function zeichneOben(e: SpreizeEingabe, anz: number, abst: number): string {
  const s = new Skizze(1.1);
  const B = e.breite;
  const L = e.abstand;
  const ts = e.streich.t;
  const tw = Math.max(e.wand.dicke, 250);
  s.rect(-300, -tw, B + 600, tw, FARBE.wand, FARBE.wandRand);
  s.rect(-300, L, B + 600, tw, FARBE.wand, FARBE.wandRand);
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
