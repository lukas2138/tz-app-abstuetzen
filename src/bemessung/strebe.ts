// Strebstütze / Strebstützbock (Wandabstützung) – Praxishandbuch S. 46–47, 73–85, 104–105, 123.
import { bolzenAbstaende, bolzenHolzHolz, bolzenHolzStarr, druckQuer, druckstab, fcAlphaD, nef, qsText, rechteck } from './ec5';
import { PRODUKT, STREBBOCK } from './handbuch';
import { wandlast, CP_NETTO, type WandlastEingabe } from './lasten';
import { GAMMA_G, GAMMA_Q, HOELZER, kmod as kmodF, type HolzId, type Kled, type Nkl } from './material';
import { cm, grad, kN, last, m, RAD, zahl, type Bohrung, type Ergebnis, type Hinweis, type Nachweis, type Position, type Teilkarte } from './typen';
import { FARBE, Skizze } from './zeichnung';
import { balken, beschriftung, bolzen, bolzenKopf, erdreich, holz, keilpaar, mauerwerk, rotRect, schrauben } from './details';

export interface StrebeEingabe {
  wand: WandlastEingabe;
  /** abzustützende Wandbreite in mm */
  breite: number;
  /** Anschlusshöhen der Streben über Gelände (mm), aufsteigend, 1–3 Stück */
  anschluss: number[];
  /** Neigung der Streben zur Waagerechten in Grad (30–60) */
  winkel: number;
  holz: HolzId;
  nkl: Nkl;
  kled: Kled;
  /** Strebe: b = Breite (quer zur Wand), h = Höhe (in der Strebenebene) */
  strebe: { b: number; h: number };
  /** Streichbalken: b = Breite (Ansicht), t = Dicke (von der Wand weg) */
  streich: { b: number; t: number };
  /** Treiblade: b = Breite, h = Höhe */
  treib: { b: number; h: number };
  /** Bolzen-Nenndurchmesser in mm (M20) */
  bolzenD: number;
  /** Bemessungswert Sohlwiderstand kN/m² */
  bodenSigmaRd: number;
  /** maximal zulässiger Abstand der Böcke (Eingabe, mm); 0 = nach Handbuchtabelle */
  bockAbstandMax: number;
  /** Fußpunkt: Treiblade mit Fußknagge (Strebstützbock) oder Erdwiderlager (einfache Strebstütze, Praxishandbuch S. 46) */
  fuss?: 'treiblade' | 'erde';
  /** Widerlagerholz der einfachen Strebstütze: b = Dicke in Kraftrichtung, h = Höhe der Anlagefläche zum Erdreich, l = Länge (mm) */
  widerlager?: { b: number; h: number; l: number };
  /** feste Anzahl Böcke (Last unbekannt) */
  bockFest?: number;
  /** Bemessungs-Kippmoment je m Wand in kNm/m statt aus der Wandlast (Last unbekannt) */
  momentD?: number;
}

interface StrebeLevel {
  h: number; // Anschlusshöhe
  Lax: number; // Achslänge
  xFuss: number; // Achs-Fußpunkt (Abstand von der Wand)
  /** Länge der Strebenkanten zwischen den Klauen (beide Kanten gleich lang) */
  kante: number;
  Hd: number;
  Vd: number;
  Nd: number;
}

export function berechneStrebe(e: StrebeEingabe): Ergebnis {
  const holz = HOELZER[e.holz];
  const km = kmodF(e.nkl, e.kled);
  const hinweise: Hinweis[] = [];
  const a = e.winkel * RAD;
  const sinA = Math.sin(a);
  const cosA = Math.cos(a);
  const tanA = Math.tan(a);
  const erd = e.fuss === 'erde';
  const wlH = e.widerlager ?? { b: 200, h: 200, l: 1000 };
  const hs = [...e.anschluss].filter((x) => x > 0).sort((x, y) => x - y).slice(0, erd ? 1 : 3);
  if (erd && e.anschluss.filter((x) => x > 0).length > 1) hinweise.push({ stufe: 'info', text: 'Einfache Strebstütze: nur eine Strebe (Strebe 1). Für mehrere Streben den Strebstützbock mit Treiblade wählen.' });
  if (!hs.length) return leer('Mindestens eine Anschlusshöhe angeben.');
  const fach = hs.length as 1 | 2 | 3;
  if (e.winkel < 30 || e.winkel > 60) hinweise.push({ stufe: 'fehler', text: 'Strebenwinkel außerhalb 30°–60° (FEMA: 60° ist der maximal empfohlene Winkel, Handbuch: EGS 45°, ASH 60°).' });
  if (hs[hs.length - 1]! > e.wand.hoehe) hinweise.push({ stufe: 'fehler', text: 'Eine Anschlusshöhe liegt über der Wandhöhe.' });

  // ---------- Lasten je m Wand ----------
  const wl = wandlast(e.wand);
  const Hw = e.wand.hoehe / 1000; // m
  const mG = wl.mSchief + wl.hMin * (Hw / 2); // kNm/m
  const mW = (wl.w * Hw * Hw) / 2; // kNm/m
  const mD = e.momentD ?? GAMMA_G * mG + GAMMA_Q * mW;
  const sumH2 = hs.reduce((s, h) => s + (h / 1000) ** 2, 0); // m²
  if (wl.qp === null) hinweise.push({ stufe: 'fehler', text: 'Gebäudehöhe > 2500 cm: vereinfachter Böengeschwindigkeitsdruck nicht anwendbar – Windlast vom Fachplaner ermitteln lassen.' });

  // ---------- Handbuchtabelle Bockabstand ----------
  const t = e.wand.dicke;
  let aTab = 1000;
  let sTab = 2000;
  if (t >= 365) {
    const r365 = STREBBOCK[36.5][fach];
    const r49 = STREBBOCK[49.0][fach];
    aTab = Math.min(r365.a, r49.a) * 1000;
    sTab = Math.min(r365.s, r49.s) * 1000;
    if (t >= 490) {
      aTab = r49.a * 1000;
      sTab = r49.s * 1000;
    }
  } else {
    hinweise.push({ stufe: 'warnung', text: `Wanddicke ${cm(t)} liegt unter dem Bereich der Handbuchtabelle (36,5/49 cm) – Bockabstand vorsichtig mit 100 cm angesetzt; Tragfähigkeit der Wand zwischen den Böcken vom Baufachberater beurteilen lassen.` });
    sTab = PRODUKT.zangenAbstandMaxM * 1000;
  }
  const aMaxEingabe = e.bockAbstandMax > 0 ? Math.min(e.bockAbstandMax, aTab) : aTab;
  const sZ = Math.min(sTab, PRODUKT.zangenAbstandMaxM * 1000);

  // ---------- Querschnitte, Geometrie ----------
  const qsS = rechteck(e.strebe.b, e.strebe.h);
  const yT = erd ? 0 : e.treib.h; // Oberkante Treiblade bzw. Gelände am Erdwiderlager
  const ts = e.streich.t;
  const geo = (h: number): Omit<StrebeLevel, 'Hd' | 'Vd' | 'Nd'> => {
    const Lax = (h - yT) / sinA;
    const xFuss = ts + (h - yT) / tanA;
    const hh = e.strebe.h / 2;
    return { h, Lax, xFuss, kante: Lax - hh * (tanA + 1 / tanA) };
  };

  // Bolzen
  const d = e.bolzenD;
  const ab = bolzenAbstaende(d);
  const tKnagge = e.strebe.h; // Knagge liegt flach auf dem Streichbalken, Dicke = Strebenhöhe
  const rdKnaggeBolzen = bolzenHolzHolz(holz, Math.min(tKnagge, 8 * d), 0, Math.min(e.streich.t, e.treib.h), 0, d, km).Rd;
  const rdWandBolzen = bolzenHolzStarr(holz, e.streich.t, d, 0, km).Rd;

  // ---------- Bockabstand iterativ ----------
  const nachweiseFuer = (abstand: number): { nw: Nachweis[]; lv: StrebeLevel[]; nKnagge: number[]; nWand: number } => {
    const lv: StrebeLevel[] = hs.map((h) => {
      const g = geo(h);
      const Hd = mD * (abstand / 1000) * (h / 1000) / sumH2 * 1000; // N
      return { ...g, Hd, Vd: Hd * tanA, Nd: Hd / cosA };
    });
    const nw: Nachweis[] = [];
    const nKnagge: number[] = [];
    for (const [i, l] of lv.entries()) {
      const nr = fach > 1 ? ` ${i + 1}` : '';
      const outOfPlane = abstand > 0 ? sZ : l.Lax; // Böcke paarweise verschwertet
      const st = druckstab(holz, qsS, Math.min(sZ, l.Lax), Math.min(outOfPlane, l.Lax), km);
      nw.push({ titel: `Strebe${nr} ${qsText(qsS)} – Knicken`, ed: l.Nd, rd: st.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.3.2', detail: `Knicklänge ${m(Math.min(sZ, l.Lax))} (Zangen/Verschwertung), λ = ${zahl(Math.max(st.knickY.lambda, st.knickZ.lambda), 0)}, kc = ${zahl(st.kc, 3)}` });
      // Kopf: lotrechte Anlage (H) und waagerechte Anlage an der Knagge (V), Klauenschnitt durch die Achse
      const hh = e.strebe.h / 2;
      const lv1 = hh / cosA; // Höhe lotrechte Fläche
      const lh1 = hh / sinA; // Länge waagerechte Fläche
      const fA = fcAlphaD(holz, e.winkel, km);
      const fB = fcAlphaD(holz, 90 - e.winkel, km);
      nw.push({ titel: `Strebe${nr} – Kopf/Fuß, lotrechte Anlagefläche (Druck ${grad(e.winkel)} zur Faser)`, ed: l.Hd / (e.strebe.b * lv1), rd: fA, einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 6.16', detail: `Fläche ${zahl(e.strebe.b / 10, 0)} × ${zahl(lv1 / 10, 1)} cm` });
      nw.push({ titel: `Strebe${nr} – Kopf/Fuß, waagerechte Anlagefläche (Druck ${grad(90 - e.winkel)} zur Faser)`, ed: l.Vd / (e.strebe.b * lh1), rd: fB, einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 6.16', detail: `Fläche ${zahl(e.strebe.b / 10, 0)} × ${zahl(lh1 / 10, 1)} cm` });
      const qdSB = druckQuer(holz, Math.min(e.strebe.b, e.streich.b), lv1, 1000, 1000, km);
      nw.push({ titel: `Streichbalken – Querdruck an Strebe${nr}`, ed: l.Hd, rd: qdSB.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5', detail: `A_ef = ${zahl(qdSB.Aef / 100, 0)} cm²` });
      if (!erd) {
        const qdTB = druckQuer(holz, Math.min(e.strebe.b, e.treib.b), lh1, 1000, 1000, km);
        nw.push({ titel: `Treiblade – Querdruck unter Strebe${nr}`, ed: l.Vd, rd: qdTB.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5', detail: `A_ef = ${zahl(qdTB.Aef / 100, 0)} cm²` });
      } else {
        // Fuß rechtwinklig zur Achse auf dem quer liegenden Widerlagerholz (Hirnholz auf Seitenholz)
        const qdW = druckQuer(holz, e.strebe.b, e.strebe.h, 1000, 1000, km);
        nw.push({ titel: 'Widerlagerholz – Querdruck unter dem Strebenfuß', ed: l.Nd, rd: qdW.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5', detail: `A_ef = ${zahl(qdW.Aef / 100, 0)} cm²` });
        const sig = (l.Nd / (wlH.l * wlH.h)) * 1000; // kN/m²
        nw.push({ titel: 'Erdwiderlager – Pressung auf den Boden hinter dem Widerlagerholz', ed: sig, rd: e.bodenSigmaRd, einheit: 'kN/m²', art: 'Boden', quelle: 'Eingabewert Bodenwiderstand (Baufachberater); Anlagefläche Länge × Höhe des Widerlagerholzes', detail: `Fläche ${zahl(wlH.l / 10, 0)} × ${zahl(wlH.h / 10, 0)} cm` });
      }
      // Knaggenbolzen
      let nk = 1;
      while (nk < 12 && nef(nk, ab.a1, d) * rdKnaggeBolzen < l.Vd) nk++;
      nKnagge.push(Math.max(3, nk));
      const nkU = Math.max(3, nk);
      nw.push({ titel: `Kopfknagge${nr} – ${nkU} Bolzen M${d} (Holz-Holz)`, ed: l.Vd, rd: nef(nkU, ab.a1, d) * rdKnaggeBolzen, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 8.6 und 8.34', detail: `R_d je Bolzen ${kN(rdKnaggeBolzen, 2)}, n_ef = ${zahl(nef(nkU, ab.a1, d), 2)}` });
      if (!erd) nw.push({ titel: `Fußknagge${nr} – ${nkU} Bolzen M${d} (Holz-Holz)`, ed: l.Hd, rd: nef(nkU, ab.a1, d) * rdKnaggeBolzen, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 8.6 und 8.34' });
    }
    // Wandverbolzung gegen Auftreiben (Summe V)
    const sumV = lv.reduce((s, l) => s + l.Vd, 0);
    let nW = 3;
    while (nW < 20 && nef(nW, 7 * d, d) * rdWandBolzen < sumV) nW++;
    nw.push({ titel: `Streichbalken–Wand: ${nW} Bolzen M${d} gegen Auftreiben`, ed: sumV, rd: nef(nW, 7 * d, d) * rdWandBolzen, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 8.10 (Holzseite; Wand als starr angenommen)', detail: `R_d je Bolzen ${kN(rdWandBolzen, 2)} – Verankerung im Mauerwerk gesondert beurteilen` });
    // Boden unter Treiblade je Fuß (Lastausbreitung 45° in der Treiblade)
    if (!erd) for (const [i, l] of lv.entries()) {
      const lh = e.strebe.h / 2 / sinA;
      const flaeche = e.treib.b * (lh + 2 * e.treib.h);
      nw.push({ titel: `Bodenpressung unter Treiblade, Strebe${fach > 1 ? ' ' + (i + 1) : ''}`, ed: (l.Vd / flaeche) * 1000, rd: e.bodenSigmaRd, einheit: 'kN/m²', art: 'Boden', quelle: 'Lastausbreitung 45° in der Treiblade', detail: `Fläche ${zahl(e.treib.b / 10, 0)} × ${zahl((lh + 2 * e.treib.h) / 10, 0)} cm` });
    }
    nw.push({ titel: 'Zangenabstand ≤ Handbuchwert', ed: sZ, rd: Math.min(sTab, 2000), einheit: 'mm', art: 'Geometrie', quelle: 'Praxishandbuch S. 77/81/123' });
    nw.push({ titel: `Bockabstand ≤ Handbuchtabelle (${fach}-fach)`, ed: abstand, rd: aTab, einheit: 'mm', art: 'Geometrie', quelle: 'Praxishandbuch S. 123' });
    return { nw, lv, nKnagge, nWand: nW };
  };

  let nB = e.bockFest && e.bockFest >= 1 ? Math.round(e.bockFest) : Math.max(2, Math.ceil(e.breite / aMaxEingabe));
  let res = nachweiseFuer(e.breite / nB);
  while (!e.bockFest && nB < 200 && res.nw.some((x) => x.art !== 'Boden' && x.ed > x.rd)) {
    nB++;
    res = nachweiseFuer(e.breite / nB);
    if (e.breite / nB < 300) break;
  }
  const abstand = e.breite / nB;
  const { nw: nachweise, lv, nKnagge, nWand } = res;
  if (nachweise.some((x) => x.art === 'EC5' && x.ed > x.rd)) hinweise.push({ stufe: 'fehler', text: 'Auch bei sehr engem Bockabstand nicht nachweisbar – größere Querschnitte wählen oder Fachplaner hinzuziehen.' });
  if (nachweise.some((x) => x.art === 'Boden' && x.ed > x.rd)) {
    hinweise.push({ stufe: 'fehler', text: `Bodenpressung zu hoch: unter den Strebenfüßen Lastverteilung aus kreuzweise gestapelten Bohlen/Kanthölzern vorsehen (bindiger Boden mind. 60 × 60 cm, nichtbindiger Boden mind. 100 × 100 cm – Handbuch S. 74) und nachweisen.` });
  }

  const sumHd = lv.reduce((s, l) => s + l.Hd, 0);
  const sumVd = lv.reduce((s, l) => s + l.Vd, 0);
  if (erd) hinweise.push({ stufe: 'warnung', text: `Einfache Strebstütze (Handbuch S. 46): Strebenfuß auf ein quer liegendes Widerlagerholz setzen, das rechtwinklig zur Strebe in gewachsenen Boden eingegraben ist (oder gegen ein anderes festes Widerlager). Strebenkraft (Bemessungswert) ${kN(lv[0]!.Nd)}. Mindestens zwei Strebstützen nebeneinander errichten und miteinander verschwerten.` });
  if (!erd) hinweise.push({ stufe: 'warnung', text: `Treiblade gegen Verschieben sichern: Horizontalkraft je Bock (Bemessungswert) ${kN(sumHd)} über Erdnägel hinter Füllhölzern, Querbalken am Treibladenende oder feste Widerlager (Gehwegkante, Fundament) ableiten (Handbuch S. 75/76). Erdnägel oben gegen Ausknicken sichern.` });
  hinweise.push({ stufe: 'warnung', text: `Auftreibende Kraft je Bock ${kN(sumVd)}: Streichbalken mehrfach mit der Wand verbolzen (Gewindestange ≥ M20, innen Kantholz zur Lastverteilung, Scheiben/Karosseriescheiben beidseitig) – Bohrung im Mauerwerk erschütterungsfrei mit Diamant-Kernbohrgerät (Handbuch S. 85). Bei Fenster-/Türöffnungen alternativ Knagge unter dem Sturz.` });
  hinweise.push({ stufe: 'info', text: 'Strebstützböcke immer mindestens paarweise errichten und über Kreuz verschwerten (Bohlen/Kanthölzer, keine Zugbänder) – reduziert die seitliche Knicklänge (Handbuch S. 81). Die Knicklänge quer zur Strebenebene ist hier gleich dem Zangenabstand angesetzt; das setzt diese Verschwertung an jeder Zangenebene voraus.' });
  hinweise.push({ stufe: 'info', text: `Lastansatz je m Wand: Wandgewicht ${last(wl.gewicht, 'kN/m', 1)}; Kippmoment aus Schiefstellung ${last(wl.mSchief, 'kNm/m')}; Mindesthorizontallast ${e.wand.mindestProzent} % (FEMA) = ${last(wl.hMin, 'kN/m')}; Wind q_p = ${zahl(wl.qp ?? 0)} kN/m² × c_p,net ${zahl(CP_NETTO[e.wand.cp].wert, 1)} = ${last(wl.w, 'kN/m²')}. Wand als starrer Körper, Drehung um den Fußpunkt; Verteilung auf die Streben proportional zur Anschlusshöhe.` });
  hinweise.push({ stufe: 'info', text: 'Zwischenräume zwischen Streichbalken und Wand mit Hölzern/Keilen ausfüllen; bei mehrschaligem Mauerwerk Dämm-/Luftschichten an den Druckpunkten auffüttern (Handbuch S. 23/77).' });

  // ---------- Zangen ----------
  const hMax = lv[lv.length - 1]!.h;
  const dy = sZ * sinA; // lotrechter Zangenabstand
  const zangen: { y: number; laenge: number }[] = [];
  for (let y = yT + dy; y < hMax - 200; y += dy) {
    const aussen = lv.filter((l) => l.h > y + 100);
    if (!aussen.length) break;
    const l = aussen[aussen.length - 1]!;
    const x = ts + (l.h - y) / tanA;
    zangen.push({ y, laenge: Math.ceil((x + e.strebe.b + 300) / 100) * 100 });
  }

  // ---------- Längen ----------
  const hh = e.strebe.h / 2;
  const kopfOben = (l: StrebeLevel): number => l.h; // Unterkante Kopfknagge = waagerechte Klauenfläche
  const knaggeL = (n: number): number => Math.max(500, ab.a3t + (n - 1) * ab.a1 + ab.a4 + 20);
  const streichLaenge = Math.ceil((kopfOben(lv[lv.length - 1]!) + knaggeL(nKnagge[nKnagge.length - 1]!) + 200 - yT) / 50) * 50;
  const fussAussen = lv[lv.length - 1]!.xFuss;
  const treibLaenge = Math.ceil((fussAussen + knaggeL(nKnagge[nKnagge.length - 1]!) + 300) / 50) * 50;

  // ---------- Material ----------
  const mat: Position[] = [];
  const qsT = (b: number, h: number): string => `${zahl(b / 10, 0)}/${zahl(h / 10, 0)} cm`;
  lv.forEach((l, i) => {
    mat.push({ pos: `S${i + 1}`, bezeichnung: `Strebe ${i + 1} (Anschluss ${m(l.h)})`, querschnitt: qsT(e.strebe.b, e.strebe.h), laenge: Math.ceil(l.Lax), anzahl: nB, bemerkung: `Rohlänge ≥ ${m(Math.ceil((l.Lax + 100) / 100) * 100, 1)}` });
  });
  mat.push({ pos: 'SB', bezeichnung: 'Streichbalken', querschnitt: qsT(e.streich.b, e.streich.t), laenge: streichLaenge, anzahl: nB });
  if (erd) mat.push({ pos: 'WL', bezeichnung: 'Widerlagerholz, quer zur Strebe eingegraben', querschnitt: qsT(wlH.b, wlH.h), laenge: wlH.l, anzahl: nB });
  else mat.push({ pos: 'TL', bezeichnung: 'Treiblade', querschnitt: qsT(e.treib.b, e.treib.h), laenge: treibLaenge, anzahl: nB });
  lv.forEach((_, i) => {
    mat.push({ pos: `KK${i + 1}`, bezeichnung: `Kopfknagge ${i + 1}`, querschnitt: qsT(e.strebe.b, tKnagge), laenge: knaggeL(nKnagge[i]!), anzahl: nB });
    if (!erd) mat.push({ pos: `FK${i + 1}`, bezeichnung: `Fußknagge ${i + 1} (Widerlager auf Treiblade)`, querschnitt: qsT(e.strebe.b, tKnagge), laenge: knaggeL(nKnagge[i]!), anzahl: nB });
  });
  if (zangen.length) {
    zangen.forEach((z, i) => mat.push({ pos: `Z${i + 1}`, bezeichnung: `Zange Höhe ${m(z.y)} (beidseitig)`, querschnitt: '4,5/24 cm', laenge: z.laenge, anzahl: 2 * nB }));
  }
  const kreuzL = Math.ceil((Math.hypot(abstand, dy) + 400) / 100) * 100;
  mat.push({ pos: 'KV', bezeichnung: 'Kreuzverschwertung zwischen benachbarten Böcken (je Zangenebene/Feld)', querschnitt: '4,5/24 cm', laenge: kreuzL, anzahl: 2 * (nB - 1) * Math.max(1, zangen.length + 1) });
  const sumNk = nKnagge.reduce((s, x) => s + x, 0);
  const lKnBolzen = Math.ceil((tKnagge + e.streich.t + 2 * (0.3 * d) + 2 * 0.8 * d + 20) / 10) * 10;
  mat.push({ pos: 'B1', bezeichnung: `Bolzen/Gewindestange M${d} für Knaggen, mit 2 Scheiben ≥ ${3 * d}×${3 * d}×${Math.ceil(0.3 * d)} mm und Mutter`, querschnitt: `M${d}`, laenge: lKnBolzen, anzahl: 2 * sumNk * nB });
  const lWandBolzen = Math.ceil((e.streich.t + e.wand.dicke + 100 + 2 * (0.3 * d) + 2 * 0.8 * d + 40) / 10) * 10;
  mat.push({ pos: 'B2', bezeichnung: `Gewindestange M${d} Streichbalken–Wand, 2 Scheiben ≥ ${3 * d}×${3 * d}×${Math.ceil(0.3 * d)} mm, 2 Muttern`, querschnitt: `M${d}`, laenge: lWandBolzen, anzahl: nWand * nB });
  mat.push({ pos: 'LV', bezeichnung: 'Lastverteilholz innen (Wandinnenseite) je Wandbolzen', querschnitt: '10/10 cm', laenge: 400, anzahl: nWand * nB });
  mat.push({ pos: 'Ke', bezeichnung: 'Keilpaare (Strebenfuß nachspannen, Spalt Streichbalken–Wand füllen)', querschnitt: '–', laenge: 0, anzahl: (fach + 2) * nB });
  if (!erd) mat.push({ pos: 'EN', bezeichnung: 'Erdnägel / Querbalken als Widerlager für die Treiblade', querschnitt: '–', laenge: 0, anzahl: 0, bemerkung: `nach Boden; ΣH_d je Bock ${kN(sumHd)}` });

  // ---------- Zuschnitt ----------
  const zus: string[] = [];
  if (erd) lv.forEach((l) => zus.push(`Strebe 1: Länge auf der Mittellinie ${m(l.Lax, 3)} (Klauenecke am Kopf bis Fußpunkt auf Geländehöhe). Kopf als Klaue: lotrechte Fläche ${cm(hh / cosA)} hoch, waagerechte Fläche ${cm(hh / sinA)} lang; Fuß rechtwinklig zur Strebenachse (vollflächige Anlage am Widerlagerholz).`));
  else lv.forEach((l, i) => {
    zus.push(`Strebe ${i + 1}: Gesamtlänge (Klauenecke bis Klauenecke, auf der Mittellinie) ${m(l.Lax, 3)}; beide Kanten zwischen den Klauen ${m(l.kante, 3)}. Kopf und Fuß als Klaue mit zwei rechtwinklig zueinander stehenden Flächen, Ecke genau auf der Mittellinie: lotrechte Fläche ${cm(hh / cosA)} hoch, waagerechte Fläche ${cm(hh / sinA)} lang. Winkel zwischen lotrechter Fläche und Strebenkante ${grad(90 - e.winkel)}, zwischen waagerechter Fläche und Strebenkante ${grad(e.winkel)}.`);
  });
  zus.push(`Sägeeinstellung (Gehrung gegenüber dem rechtwinkligen Schnitt): lotrechte Fläche ${grad(e.winkel)}, waagerechte Fläche ${grad(90 - e.winkel)}. Zuschnitt immer von der Mittellinie aus anreißen (Handbuch S. 102).${e.winkel > 45 ? ' Gehrungen über 45° erfordern eine Zimmereisäge (bis 60°) oder eine Schablone.' : ''}`);
  zus.push(erd ? `Streichbalken ${m(streichLaenge)}; Widerlagerholz ${m(wlH.l)}; Kopfknagge ${m(knaggeL(nKnagge[0]!))} lang.` : `Streichbalken ${m(streichLaenge)}; Treiblade ${m(treibLaenge)}; Knaggen ${lv.map((_, i) => m(knaggeL(nKnagge[i]!))).join(' / ')} lang.`);
  if (zangen.length) zus.push(`Zangen waagerecht in den Höhen ${zangen.map((z) => m(z.y)).join(', ')} über Gelände, beidseitig (lotrechter Abstand ${m(dy)} ≙ ${m(sZ)} entlang der Strebe).`);

  // ---------- Bohrungen ----------
  const bohr: Bohrung[] = [];
  const wandBolzenY: number[] = [];
  const yUnten = yT + ab.a3t;
  const yOben = yT + streichLaenge - ab.a3t;
  for (let i = 0; i < nWand; i++) wandBolzenY.push(nWand === 1 ? (yUnten + yOben) / 2 : yUnten + ((yOben - yUnten) * i) / (nWand - 1));
  bohr.push({ bauteil: 'Streichbalken', lage: `mittig in der Breite, Höhen über Gelände: ${wandBolzenY.map((y) => m(y)).join(', ')} (Abstand ≥ ${cm(7 * d)}; nicht in Knaggenbolzen-Lage)`, durchmesser: d + 1, tiefe: `durchgehend ${cm(e.streich.t)}`, anzahl: nWand * nB, verbindungsmittel: `Gewindestange M${d}, Wandseite flächenbündig eingelassen` });
  bohr.push({ bauteil: 'Mauerwerk', lage: 'in Flucht der Streichbalkenbohrungen', durchmesser: d + 4, tiefe: `durchgehend ${cm(e.wand.dicke)} (Diamant-Kernbohrung, erschütterungsfrei)`, anzahl: nWand * nB, verbindungsmittel: `Gewindestange M${d}, innen Lastverteilholz` });
  lv.forEach((l, i) => {
    const y0 = kopfOben(l);
    bohr.push({ bauteil: `Kopfknagge ${i + 1} + Streichbalken`, lage: `Knagge-Unterkante auf ${m(y0, 3)} über Gelände; Bolzen in Achse, erster ${cm(ab.a3t)} über Knaggen-Unterkante, dann alle ${cm(ab.a1)}`, durchmesser: d + 1, tiefe: `durchgehend ${cm(tKnagge + e.streich.t)}`, anzahl: nKnagge[i]! * nB, verbindungsmittel: `Bolzen M${d}, Mutter wandseitig eingelassen` });
    if (!erd) bohr.push({ bauteil: `Fußknagge ${i + 1} + Treiblade`, lage: `Knagge-Vorderkante bei ${m(l.xFuss, 3)} von der Wand; erster Bolzen ${cm(ab.a3t)} hinter der Vorderkante, dann alle ${cm(ab.a1)}`, durchmesser: d + 1, tiefe: `durchgehend ${cm(tKnagge + e.treib.h)}`, anzahl: nKnagge[i]! * nB, verbindungsmittel: `Bolzen M${d}` });
  });

  // ---------- Zuschnittkarten (Issue #9): dieselben Werte wie Zuschnitt und Bohrungen ----------
  const reihe = (start: number, n: number): number[] => Array.from({ length: n }, (_, k) => start + k * ab.a1);
  const mListe = (xs: number[]): string => xs.map((x) => m(x)).join(' / ');
  const teile: Teilkarte[] = [];
  lv.forEach((l, i) => {
    teile.push({
      pos: `S${i + 1}`, laenge: l.Lax, laengeText: `Länge auf der Mittellinie ${m(l.Lax, 3)}`, hoehe: e.strebe.h, links: 'Kopf', rechts: 'Fuß',
      umriss: erd ? [[0, 0], [hh / tanA, hh], [l.Lax, hh], [l.Lax, -hh], [hh * tanA, -hh]] : [[0, 0], [hh / tanA, hh], [l.Lax - hh * tanA, hh], [l.Lax, 0], [l.Lax - hh / tanA, -hh], [hh * tanA, -hh]],
      kanten: [{ y: hh, x1: hh / tanA, x2: l.Lax - hh * tanA, text: `Kante ${m(l.kante, 3)}` }, { y: -hh, x1: hh * tanA, x2: l.Lax - hh / tanA, text: `Kante ${m(l.kante, 3)}` }],
      winkel: [{ x: hh / tanA, y: hh, text: grad(e.winkel), anker: 'start' }, { x: hh * tanA, y: -hh, text: grad(90 - e.winkel), anker: 'start' }, { x: l.Lax - hh * tanA, y: hh, text: grad(90 - e.winkel), anker: 'end' }, { x: l.Lax - hh / tanA, y: -hh, text: grad(e.winkel), anker: 'end' }],
      angaben: [
        { name: 'Länge auf der Mittellinie (Klauenecke bis Klauenecke)', wert: m(l.Lax, 3) },
        { name: 'beide Kanten zwischen den Klauen', wert: m(l.kante, 3) },
        { name: 'Klaue an Kopf und Fuß', wert: `Ecke auf der Mittellinie; lotrechte Fläche ${cm(hh / cosA)}, waagerechte Fläche ${cm(hh / sinA)}` },
        { name: 'Winkel zur Strebenkante', wert: `lotrechte Fläche ${grad(90 - e.winkel)}, waagerechte Fläche ${grad(e.winkel)}` },
        { name: 'Sägeeinstellung (Gehrung)', wert: `lotrechte Fläche ${grad(e.winkel)}, waagerechte Fläche ${grad(90 - e.winkel)}` },
      ],
      hinweis: `Von der Mittellinie aus anreißen (Handbuch S. 102).${e.winkel > 45 ? ' Gehrungen über 45°: Zimmereisäge (bis 60°) oder Schablone.' : ''}`,
    });
  });
  const sbWand = wandBolzenY.map((y) => y - yT);
  const sbKnagge = lv.map((l, i) => reihe(kopfOben(l) + ab.a3t - yT, nKnagge[i]!));
  teile.push({
    pos: 'SB', laenge: streichLaenge, hoehe: e.streich.b, links: 'Unterkante', rechts: 'oben',
    bohrungen: [...sbWand, ...sbKnagge.flat()].map((x) => ({ x, d: d + 1 })),
    angaben: [
      { name: 'Länge', wert: `${m(streichLaenge)}` },
      { name: `Wandbolzen (${nWand} × Ø ${d + 1} mm, durchgehend ${cm(e.streich.t)})`, wert: `${mListe(sbWand)} ab Unterkante, mittig` },
      ...lv.map((l, i) => ({ name: `Kopfknagge ${i + 1} (${nKnagge[i]} × Ø ${d + 1} mm, durch Knagge und Streichbalken ${cm(tKnagge + e.streich.t)})`, wert: `Knagge-Unterkante ${m(kopfOben(l) - yT, 3)} ab Unterkante; Bolzen ${mListe(sbKnagge[i]!)}` })),
    ],
    hinweis: 'Ansicht von vorn, Maße ab Unterkante Streichbalken (= Oberkante Treiblade). Wandseite der Bohrungen flächenbündig einlassen.',
  });
  const tlKnagge = lv.map((l, i) => reihe(l.xFuss + ab.a3t, nKnagge[i]!));
  if (!erd) teile.push({
    pos: 'TL', laenge: treibLaenge, hoehe: e.treib.b, links: 'Kopf (Wand)', rechts: 'Ende',
    bohrungen: tlKnagge.flat().map((x) => ({ x, d: d + 1 })),
    angaben: [
      { name: 'Länge', wert: `${m(treibLaenge)}` },
      ...lv.map((l, i) => ({ name: `Fußknagge ${i + 1} (${nKnagge[i]} × Ø ${d + 1} mm, durch Knagge und Treiblade ${cm(tKnagge + e.treib.h)})`, wert: `Knagge-Vorderkante ${m(l.xFuss, 3)} ab Kopf; Bolzen ${mListe(tlKnagge[i]!)}` })),
    ],
    hinweis: 'Draufsicht, Maße ab dem Kopf der Treiblade an der Wand.',
  });
  lv.forEach((_, i) => {
    const xs = reihe(ab.a3t, nKnagge[i]!);
    for (const [pos, ende, durch] of ([[`KK${i + 1}`, 'Unterkante', cm(tKnagge + e.streich.t)], [`FK${i + 1}`, 'Vorderkante', cm(tKnagge + e.treib.h)]] as const).slice(0, erd ? 1 : 2)) {
      teile.push({
        pos, laenge: knaggeL(nKnagge[i]!), hoehe: e.strebe.b, links: `${ende} (Strebe)`, rechts: 'Ende',
        bohrungen: xs.map((x) => ({ x, d: d + 1 })),
        angaben: [
          { name: 'Länge', wert: `${m(knaggeL(nKnagge[i]!))}` },
          { name: `Bohrungen (${nKnagge[i]} × Ø ${d + 1} mm, durchgehend ${durch} mit dem Grundholz)`, wert: `${mListe(xs)} ab ${ende}, in der Achse` },
        ],
      });
    }
  });

  // ---------- Montage ----------
  const montage = erd ? [
    `Trümmerschatten (mind. 1/3 der Objekthöhe) absperren; Arbeiten unterhalb der Montagestelle einstellen (Handbuch S. 45/74).`,
    `Kopfknagge auf den Streichbalken bolzen; Streichbalken an der Wand aufstellen, Spalt zur Wand mit Hölzern/Keilen füllen.`,
    `Grube für das Widerlagerholz ${m(lv[0]!.xFuss, 2)} vor der Wand ausheben, Anlagefläche rechtwinklig zur Strebe in gewachsenem Boden; Widerlagerholz einsetzen.`,
    'Strebe bis unter die Knagge einpassen, Fuß rechtwinklig gegen das Widerlagerholz setzen und mit Keilpaaren anspannen.',
    'Strebe und Streichbalken mit dem Zangenpaar verbinden; Streichbalken mit der Wand verbolzen (Kernbohrung, Gewindestange, innen Lastverteilholz).',
    'Benachbarte Strebstützen miteinander verschwerten; Keile regelmäßig kontrollieren.',
  ] : [
    `Trümmerschatten (mind. 1/3 der Objekthöhe) absperren; Arbeiten unterhalb der Montagestelle einstellen (Handbuch S. 45/74).`,
    `Treiblade rechtwinklig zur Wand mit dem Kopf gegen die Wand legen; Hohlstellen unter den Strebenfüßen mit Füllhölzern unterfüttern.`,
    `Fußknaggen mit der Vorderkante in ${lv.map((l) => m(l.xFuss, 2)).join(' / ')} Abstand von der Wand aufbolzen. Treiblade mit Erdnägeln (oben gegen Ausknicken gesichert) und Querbalken am Ende fixieren.`,
    'Streichbalken mit vormontierten Kopfknaggen aufrichten und gegen Umfallen sichern; Spalt zur Wand mit Hölzern/Keilen füllen.',
    'Strebe(n) von unten nach oben einstellen: Klaue unter die Kopfknagge schwenken, Fuß vor die Fußknagge setzen.',
    'Streben erschütterungsarm mit Keilpaaren (oder hydraulischem Spreizer) am Fuß anspannen, danach sichern.',
    'Streichbalken mit der Wand verbolzen (Kernbohrung, Gewindestange, innen Lastverteilholz).',
    `Zangen beidseitig waagerecht anschrauben (Abstand ≤ ${m(sZ)} entlang der Strebe).`,
    'Benachbarte Böcke über Kreuz verschwerten (Streichbalken und Streben).',
    'Keile und Verbindungen regelmäßig kontrollieren und nachziehen.',
  ];

  // ---------- Zeichnungen ----------
  const zeichnungen = [
    { titel: 'Seitenansicht Strebstützbock', svg: zeichneBock(e, lv, zangen, streichLaenge, treibLaenge, wandBolzenY, nKnagge, knaggeL) },
    { titel: 'Vorderansicht – Böcke an der Wand', svg: zeichneBoeckeVorne(e, lv, nB, abstand, streichLaenge, wandBolzenY, nKnagge, knaggeL) },
    { titel: 'Draufsicht – Böcke an der Wand', svg: zeichneBoeckeOben(e, lv, nB, abstand, treibLaenge, nKnagge, knaggeL) },
    ...lv.map((l, i) => ({ titel: `Zuschnitt Strebe ${i + 1}`, svg: zeichneStrebeZuschnitt(e, l) })),
  ];

  return {
    titel: erd ? 'Einfache Strebstütze mit Erdwiderlager (Wandabstützung)' : `Strebstützbock ${fach}-fach (Wandabstützung)`,
    kennwerte: [
      { name: 'Böcke', wert: `${nB} Stück, Abstand ${m(abstand)} (max. nach Tabelle ${m(aTab)})` },
      { name: 'Strebenwinkel', wert: grad(e.winkel) },
      ...lv.map((l, i) => ({ name: `Strebe ${i + 1}: Anschluss / Fußabstand`, wert: `${m(l.h)} / ${m(l.xFuss)} (Wand bis Fußknagge)` })),
      ...lv.map((l, i) => ({ name: `Strebe ${i + 1}: H_d / N_d / auftreibend V_d`, wert: `${kN(l.Hd)} / ${kN(l.Nd)} / ${kN(l.Vd)}` })),
      { name: 'Bemessungs-Kippmoment je m Wand', wert: last(mD, 'kNm/m') },
      { name: 'kmod / Holz', wert: `${zahl(km)} / ${holz.id}` },
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: zus,
    bohrungen: bohr,
    montage,
    teile,
    zeichnungen,
    werte: { boecke: nB, bockAbstand: abstand, sumHd, sumVd, ...Object.fromEntries(lv.map((l, i) => [`Hd${i + 1}`, l.Hd])) },
    baugruppen: [
      { name: 'Streichbalken mit Kopfknaggen', anzahl: nB, teile: [{ pos: 'SB', anzahl: 1 }, ...lv.map((_, i) => ({ pos: `KK${i + 1}`, anzahl: 1 })), { pos: 'B1', anzahl: sumNk }] },
      ...(erd ? [] : [{ name: 'Treiblade mit Fußknaggen', anzahl: nB, teile: [{ pos: 'TL', anzahl: 1 }, ...lv.map((_, i) => ({ pos: `FK${i + 1}`, anzahl: 1 })), { pos: 'B1', anzahl: sumNk }] }]),
      ...lv.map((_, i) => ({ name: `Strebe ${i + 1}`, anzahl: nB, teile: [{ pos: `S${i + 1}`, anzahl: 1 }] })),
    ],
  };
}

function leer(text: string): Ergebnis {
  return { titel: 'Strebstütze', kennwerte: [], nachweise: [], hinweise: [{ stufe: 'fehler', text }], material: [], zuschnitt: [], bohrungen: [], montage: [], zeichnungen: [] };
}

function zeichneBock(
  e: StrebeEingabe, lv: StrebeLevel[], zangen: { y: number; laenge: number }[], streichLaenge: number, treibLaenge: number,
  wandBolzenY: number[], nKnagge: number[], knaggeL: (n: number) => number,
): string {
  const s = new Skizze(1.1);
  const erd = e.fuss === 'erde';
  const wl = e.widerlager ?? { b: 200, h: 200, l: 1000 };
  const a = e.winkel * RAD;
  const ux = -Math.cos(a), uy = Math.sin(a); // Richtung Fuß → Kopf
  const ts = e.streich.t;
  const yT = erd ? 0 : e.treib.h;
  const hh = e.strebe.h / 2;
  const tk = e.strebe.h;
  const d = e.bolzenD;
  const Hw = e.wand.hoehe;
  const tw = e.wand.dicke;
  const xMax = erd ? lv[lv.length - 1]!.xFuss + wl.b + 600 : treibLaenge + 400;
  erdreich(s, -tw - 500, xMax, 0);
  mauerwerk(s, -tw, 0, tw, Hw);
  s.text(-tw / 2, Hw + 150, 'Wand', { groesse: 0.9 });
  if (!erd) holz(s, 0, 0, treibLaenge, yT, true);
  holz(s, 0, yT, ts, streichLaenge, true);
  // Zangen (beidseitig, hier die vordere) mit Bolzen
  for (const z of zangen) {
    s.rect(0, z.y - 120, z.laenge, 240, 'rgba(201,150,90,.55)', FARBE.holzRand);
    bolzenKopf(s, ts / 2, z.y, d * 0.8);
    const l = lv.filter((x) => x.h > z.y + 100).pop();
    if (l) bolzenKopf(s, ts + (l.h - z.y) / Math.tan(a), z.y, d * 0.8);
  }
  lv.forEach((l, i) => {
    const kl = knaggeL(nKnagge[i]!);
    if (erd) {
      const F: [number, number] = [l.xFuss, 0];
      const nx = -uy, ny = ux;
      const K: [number, number] = [ts, l.h];
      const Ko: [number, number] = [ts + hh / Math.sin(a), l.h];
      const Ku: [number, number] = [ts, l.h - hh / Math.cos(a)];
      s.poly([K, Ko, [F[0] - nx * hh, F[1] - ny * hh], [F[0] + nx * hh, F[1] + ny * hh], Ku], FARBE.holz);
      rotRect(s, F[0] - ux * (wl.b / 2), F[1] - uy * (wl.b / 2), wl.b, wl.h, ux, uy, FARBE.holz2, FARBE.holzRand);
      beschriftung(s, F[0] - ux * (wl.b / 2), F[1] - uy * (wl.b / 2), 'Widerlagerholz (in gewachsenen Boden eingegraben)', l.xFuss + wl.b + 500, -500);
    } else {
      const K: [number, number] = [ts, l.h];
      const Ko: [number, number] = [ts + hh / Math.sin(a), l.h];
      const Ku: [number, number] = [ts, l.h - hh / Math.cos(a)];
      const F: [number, number] = [l.xFuss, yT];
      const Fo: [number, number] = [l.xFuss, yT + hh / Math.cos(a)];
      const Fu: [number, number] = [l.xFuss - hh / Math.sin(a), yT];
      s.poly([K, Ko, Fo, F, Fu, Ku], FARBE.holz);
      holz(s, l.xFuss + 30, yT, kl, tk, true);
      keilpaar(s, l.xFuss, yT, 30, hh / Math.cos(a));
      for (let k = 0; k < nKnagge[i]!; k++) bolzenKopf(s, l.xFuss + 30 + (kl * (k + 0.5)) / nKnagge[i]!, yT + tk / 2, d * 0.8);
    }
    holz(s, ts, l.h, tk, kl, true);
    for (let k = 0; k < nKnagge[i]!; k++) bolzenKopf(s, ts + tk / 2, l.h + (kl * (k + 0.5)) / nKnagge[i]!, d * 0.8);
    s.linie(ts, l.h, l.xFuss, yT, FARBE.mass, 0.6, '10 8');
    s.winkel(l.xFuss, yT, Math.min(700, l.Lax * 0.22), 180 - e.winkel, 180, grad(e.winkel));
    s.mass(-tw, 0, -tw, l.h, 300 + i * 320, m(l.h));
    s.mass(0, 0, l.xFuss, 0, -260 - i * 300, m(l.xFuss));
    const mx = (ts + l.xFuss) / 2, my = (l.h + yT) / 2;
    s.text(mx + 160, my + 160, `S${i + 1} = ${m(l.Lax, 3)}`, { farbe: FARBE.mass, fett: true, drehung: -e.winkel });
  });
  for (const y of wandBolzenY) {
    bolzen(s, -tw, y, ts, y, d);
    holz(s, -tw - 100 - 30, y - 50, 100, 100); // Lastverteilholz innen
  }
  const lo = lv[lv.length - 1]!;
  const xR = Math.max(xMax, lo.xFuss + 600);
  beschriftung(s, ts / 2, yT + streichLaenge * 0.75, 'Streichbalken', xR, yT + streichLaenge * 0.8);
  beschriftung(s, ts + tk / 2, lo.h + knaggeL(nKnagge[nKnagge.length - 1]!) * 0.6, 'Kopfknagge mit Bolzen', xR, lo.h + knaggeL(nKnagge[nKnagge.length - 1]!) + 450);
  beschriftung(s, ts + (lo.h - yT) / Math.tan(a) * 0.55, yT + (lo.h - yT) * 0.45, 'Strebe', xR, lo.h * 0.6);
  if (zangen.length) beschriftung(s, zangen[0]!.laenge * 0.7, zangen[0]!.y, 'Zange (beidseitig, verbolzt)', xR, zangen[0]!.y + 250);
  if (wandBolzenY.length) beschriftung(s, -tw / 2, wandBolzenY[0]!, 'Verbolzung durch das Mauerwerk', -tw - 600, wandBolzenY[0]! + 500);
  if (!erd) {
    beschriftung(s, treibLaenge * 0.85, yT / 2, 'Treiblade', xR, -350);
    beschriftung(s, lo.xFuss + 30 + knaggeL(nKnagge[nKnagge.length - 1]!) / 2, yT + tk / 2, 'Fußknagge mit Bolzen', xR, yT + tk + 400);
    beschriftung(s, lo.xFuss + 15, yT + 40, 'Keilpaar', lo.xFuss + 400, -500);
    for (const x of [treibLaenge - 60, treibLaenge + 60]) s.linie(x, yT, x, -500, FARBE.stahl, 3);
  }
  return s.svg(0.06);
}

function zeichneStrebeZuschnitt(e: StrebeEingabe, l: StrebeLevel): string {
  // Strebe waagerecht dargestellt (Kopf links), y = quer zur Achse, obere Kante = Außenseite
  const s = new Skizze(0.55);
  const a = e.winkel * RAD;
  const hh = e.strebe.h / 2;
  const tA = Math.tan(a);
  const K: [number, number] = [0, 0];
  const Ko: [number, number] = [hh / tA, hh];
  const Ku: [number, number] = [hh * tA, -hh];
  const F: [number, number] = [l.Lax, 0];
  const Fo: [number, number] = [l.Lax - hh * tA, hh];
  const Fu: [number, number] = [l.Lax - hh / tA, -hh];
  s.poly([K, Ko, Fo, F, Fu, Ku], FARBE.holz);
  s.linie(-150, 0, l.Lax + 150, 0, FARBE.mass, 0.6, '10 8');
  s.mass(0, 0, l.Lax, 0, hh + 420, `Länge auf Mittellinie ${m(l.Lax, 3)}`);
  s.mass(Ko[0], hh, Fo[0], hh, 200, `Kante ${m(l.kante, 3)}`);
  s.mass(Ku[0], -hh, Fu[0], -hh, -200, `Kante ${m(l.kante, 3)}`);
  s.text(Ko[0] + 60, hh + 60, grad(e.winkel), { farbe: FARBE.warn, fett: true, anker: 'start' });
  s.text(Ku[0] + 60, -hh - 140, grad(90 - e.winkel), { farbe: FARBE.warn, fett: true, anker: 'start' });
  s.text(Fo[0] - 60, hh + 60, grad(90 - e.winkel), { farbe: FARBE.warn, fett: true, anker: 'end' });
  s.text(Fu[0] - 60, -hh - 140, grad(e.winkel), { farbe: FARBE.warn, fett: true, anker: 'end' });
  s.text(-200, 0, 'Kopf', { anker: 'end', fett: true });
  s.text(l.Lax + 200, 0, 'Fuß', { anker: 'start', fett: true });
  s.text(l.Lax / 2, -hh - 520, `Klaue: lotr. ${cm(hh / Math.cos(a))} / waagr. ${cm(hh / Math.sin(a))}`, { groesse: 0.9 });
  return s.svg(0.05);
}

/** Vorderansicht (von außen auf die Wand): Streichbalken, Streben und Treiblade bzw. Widerlager im Querschnitt, Kopfknaggen, Wandbolzen, Verschwertung */
function zeichneBoeckeVorne(
  e: StrebeEingabe, lv: StrebeLevel[], nB: number, abstand: number, streichLaenge: number, wandBolzenY: number[],
  nKnagge: number[], knaggeL: (n: number) => number,
): string {
  const s = new Skizze(1.1);
  const erd = e.fuss === 'erde';
  const yT = erd ? 0 : e.treib.h;
  const d = e.bolzenD;
  const xs = Array.from({ length: nB }, (_, i) => i * abstand);
  const B = (nB - 1) * abstand;
  const rand = Math.max(500, (e.breite - B) / 2);
  const top = yT + streichLaenge;
  const hW = Math.max(e.wand.hoehe, top + 200);
  erdreich(s, -rand - 300, B + rand + 300, 0);
  mauerwerk(s, -rand, 0, B + 2 * rand, hW, true);
  for (let i = 0; i + 1 < nB; i++) {
    balken(s, xs[i]!, yT + 200, xs[i + 1]!, top - 200, 45);
    balken(s, xs[i]!, top - 200, xs[i + 1]!, yT + 200, 45);
    schrauben(s, [[xs[i]! + 40, yT + 230], [xs[i + 1]! - 40, top - 230], [xs[i]! + 40, top - 230], [xs[i + 1]! - 40, yT + 230]]);
  }
  for (const x of xs) {
    holz(s, x - e.streich.b / 2, yT, e.streich.b, streichLaenge, true);
    lv.forEach((l, i) => {
      holz(s, x - e.strebe.b / 2, yT, e.strebe.b, l.h - yT);
      const kl = knaggeL(nKnagge[i]!);
      holz(s, x - e.strebe.b / 2, l.h, e.strebe.b, kl, true);
      for (let k = 0; k < nKnagge[i]!; k++) bolzenKopf(s, x, l.h + (kl * (k + 0.5)) / nKnagge[i]!, d * 0.8);
    });
    if (erd) {
      const wl = e.widerlager ?? { b: 200, h: 200, l: 1000 };
      s.rect(x - wl.l / 2, -wl.h, wl.l, wl.h, 'rgba(217,168,102,.55)', FARBE.holzRand);
    } else holz(s, x - e.treib.b / 2, 0, e.treib.b, yT, true);
    for (const y of wandBolzenY) bolzenKopf(s, x, y, d);
  }
  const x0 = xs[0]!;
  beschriftung(s, x0, wandBolzenY[0] ?? yT + 300, 'Wandbolzen mit Scheibe und Mutter', -rand - 500, (wandBolzenY[0] ?? 300) + 300);
  if (nB >= 2) beschriftung(s, (xs[0]! + xs[1]!) / 2, (yT + top) / 2, 'Kreuzverschwertung (Bohlen, verschraubt)', B + rand + 500, (yT + top) / 2);
  if (erd) beschriftung(s, x0, -100, 'Widerlagerholz im Boden', -rand - 500, -400);
  if (nB >= 2) s.mass(xs[0]!, top, xs[1]!, top, 350, `Abstand ${m(abstand)}`);
  s.mass(-rand, -150, B + rand, -150, -400, `Wandbreite ${m(e.breite)}`);
  lv.forEach((l, i) => s.mass(B + rand, 0, B + rand, l.h, -300 - i * 320, m(l.h)));
  s.text(B / 2, hW + 900, `${nB} ${erd ? 'Strebstützen' : 'Böcke'}, benachbarte über Kreuz verschwertet`, { groesse: 0.8 });
  return s.svg(0.06);
}

/** Draufsicht: Treibladen bzw. Widerlager, Streichbalken, Streben, Knaggen, Verschwertung */
function zeichneBoeckeOben(
  e: StrebeEingabe, lv: StrebeLevel[], nB: number, abstand: number, treibLaenge: number, nKnagge: number[], knaggeL: (n: number) => number,
): string {
  const s = new Skizze(1.1);
  const erd = e.fuss === 'erde';
  const ts = e.streich.t;
  const tw = e.wand.dicke;
  const xs = Array.from({ length: nB }, (_, i) => i * abstand);
  const B = (nB - 1) * abstand;
  const rand = Math.max(500, (e.breite - B) / 2);
  const xF = Math.max(...lv.map((l) => l.xFuss));
  mauerwerk(s, -rand, -tw, B + 2 * rand, tw);
  s.text(B / 2, -tw / 2 - 60, 'Wand', { groesse: 0.9 });
  for (let i = 0; i + 1 < nB; i++) {
    s.linie(xs[i]!, ts, xs[i + 1]!, xF, FARBE.holzRand, 1, '12 8');
    s.linie(xs[i]!, xF, xs[i + 1]!, ts, FARBE.holzRand, 1, '12 8');
  }
  for (const x of xs) {
    if (erd) {
      const wl = e.widerlager ?? { b: 200, h: 200, l: 1000 };
      holz(s, x - wl.l / 2, xF, wl.l, wl.b, true);
    } else holz(s, x - e.treib.b / 2, 0, e.treib.b, treibLaenge, true);
    holz(s, x - e.streich.b / 2, 0, e.streich.b, ts, true);
    holz(s, x - e.strebe.b / 2, ts, e.strebe.b, xF - ts);
    if (!erd) lv.forEach((l, i) => holz(s, x - e.strebe.b / 2, l.xFuss + 30, e.strebe.b, knaggeL(nKnagge[i]!), true));
  }
  if (nB >= 2) s.mass(xs[0]!, (erd ? xF + 300 : treibLaenge), xs[1]!, (erd ? xF + 300 : treibLaenge), 250, `Abstand ${m(abstand)}`);
  if (!erd) s.mass(B + rand, 0, B + rand, treibLaenge, -300, `Treiblade ${m(treibLaenge)}`);
  lv.forEach((l, i) => s.mass(-rand, 0, -rand, l.xFuss, 300 + i * 320, m(l.xFuss)));
  return s.svg(0.06);
}
