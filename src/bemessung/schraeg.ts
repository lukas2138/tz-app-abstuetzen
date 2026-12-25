// Abstützung schräger Decken/Rutschflächen – Praxishandbuch S. 57–60 (nach FEMA).
import { biegungSchub, bolzenAbstaende, bolzenHolzHolz, bolzenHolzStarr, druckQuer, druckstab, nef, qsText, rechteck } from './ec5';
import type { Flaechenlast } from './lasten';
import { TITAN_QUELLE, titanStuetze, type TitanScheibe, type TitanSpindel } from './titanhv';
import { HOELZER, kmod as kmodF, type HolzId, type Kled, type Nkl } from './material';
import { cm, grad, kN, m, RAD, zahl, type Bohrung, type Teilkarte, type Ergebnis, type Hinweis, type Nachweis, type Position } from './typen';
import { FARBE, Skizze } from './zeichnung';
import { beschriftung, beton, betonRect, bolzenKopf, holz, keilpaar, lochband } from './details';
import { titanForm, titanStuetze as titanZeichnen } from './titanzeichnung';

export interface SchraegEingabe {
  methode: 'lotrecht' | 'rechtwinklig';
  /** Neigung der Platte zur Waagerechten in Grad */
  neigung: number;
  /** Höhe Unterkante Platte über Boden am unteren Ende des Abstützbereichs, mm */
  hoeheUnten: number;
  /** Länge des Abstützbereichs entlang der Platte (Falllinie), mm */
  laenge: number;
  /** Breite quer zur Falllinie, mm */
  breite: number;
  /** Abstand der Stützreihen (Streichbalken) quer zur Falllinie, mm */
  reihenabstand: number;
  /** Last je m² PLATTENFLÄCHE */
  last: Flaechenlast;
  holz: HolzId;
  nkl: Nkl;
  kled: Kled;
  /** Stempel: b = Maß in der Falllinie, h = quer dazu */
  stempel: { b: number; h: number };
  streich: { b: number; h: number };
  schwelle: { b: number; h: number };
  keilmass: number;
  bolzenD: number;
  nachbeben: boolean;
  /** Stempel aus Spindelstützen TITAN HV statt Holz (nur lotrechte Methode, Issue #15) */
  titan?: { spindel: TitanSpindel; scheibe: TitanScheibe };
  /** feste Anzahl Stempel je Reihe (Last unbekannt) */
  fest?: number;
}

export function berechneSchraeg(e: SchraegEingabe): Ergebnis {
  const holz = HOELZER[e.holz];
  const km = kmodF(e.nkl, e.kled);
  const hinweise: Hinweis[] = [];
  const be = e.neigung * RAD;
  const sinB = Math.sin(be);
  const cosB = Math.cos(be);
  const lot = e.methode === 'lotrecht';
  const titan = lot && e.titan ? e.titan : null;
  const keil = titan ? 0 : e.keilmass;
  if (e.neigung <= 0 || e.neigung >= 60) hinweise.push({ stufe: 'fehler', text: 'Neigung außerhalb 0°–60° – Abstützung nur nach Fachplanung.' });
  const qsSt = rechteck(e.stempel.b, e.stempel.h);
  const qsSB = rechteck(e.streich.b, e.streich.h);
  const nR = Math.max(1, Math.ceil(e.breite / e.reihenabstand));
  const eR = e.breite / nR;
  const lineD = e.last.ed * (eR / 1000); // N/mm entlang der Platte
  const lineK = e.last.ek * (eR / 1000);
  const d = e.bolzenD;
  const ab = bolzenAbstaende(d);

  // Geometrie einer Stütze bei Plattenkoordinate s (entlang der Platte ab unterem Ende)
  const stuetze = (s: number): { x: number; yKopf: number; L: number; xFuss: number } => {
    const xS = s * cosB;
    const yS = e.hoeheUnten + s * sinB; // UK Platte
    if (lot) {
      // lotrechte Stütze unter geneigtem Streichbalken (lotrechte Dicke h/cosβ), auf Schwelle + Keil
      const yKopf = yS - e.streich.h / cosB;
      const L = yKopf - e.schwelle.h - keil;
      return { x: xS, yKopf, L, xFuss: xS };
    }
    // rechtwinklig: Achse senkrecht zur Platte, Fuß auf Treiblade (Oberkante = Schwellenhöhe)
    const px = xS + e.streich.h * sinB;
    const py = yS - e.streich.h * cosB;
    const L = (py - e.schwelle.h) / cosB;
    return { x: px, yKopf: py, L, xFuss: px + L * sinB };
  };

  // Stempelstellung entlang der Platte: lotrechte Stempel ganz unter der (rechtwinklig abgeschnittenen) Unterseite des Streichbalkens (Issue #10)
  const sA = lot ? (e.streich.h * sinB + e.stempel.b / 2) / cosB : e.stempel.b / 2;
  const sE = lot ? (e.laenge * cosB + e.streich.h * sinB - e.stempel.b / 2) / cosB : e.laenge - e.stempel.b / 2;
  const pruefe = (n: number): { a: number; nw: Nachweis[]; Nd: number; nKn: number } => {
    const a = n > 1 ? (sE - sA) / (n - 1) : e.laenge;
    const fR = n <= 2 ? 0.5 : 1.25;
    // Plattenlast je Stütze (Bemessung): 2 Stützen je halbe Länge; mehr Stützen Durchlaufträger (Innenstütze 1,25·a) bzw. Randstütze mit Kragarm
    const einzug = n <= 2 ? e.laenge / 2 : Math.max(fR * a, Math.max(sA, e.laenge - sE) + a / 2);
    const Rlast = lineD * einzug;
    const Nd = lot ? Rlast : Rlast * cosB;
    const Lmax = Math.max(stuetze(sA).L, stuetze(sE).L);
    const nw: Nachweis[] = [];
    if (titan) {
      // Gebrauchslast je Stempel; jede Stempellänge mit ihrer Ausführung (HV, HV Maxi oder zusammengesetzt)
      const Nk = lineK * einzug;
      const wahl = Array.from({ length: n }, (_, i) => { const L = stuetze(sA + i * a).L; return { i, L, w: titanStuetze(L, 'auto', titan.spindel, titan.scheibe) }; });
      const aus = wahl.find((x) => !x.w);
      if (aus) nw.push({ titel: `Stempel ${aus.i + 1}: Auszugshöhe ${m(aus.L)} außerhalb der Tabellen TITAN HV (1,75–6,10 m)`, ed: 1, rd: 0, einheit: 'N', art: 'Geometrie', quelle: `${TITAN_QUELLE}, S. 12–13` });
      else {
        const mass = wahl.reduce((x, y) => (y.w!.zul < x.w!.zul ? y : x));
        nw.push({ titel: `Stempel ${mass.i + 1}: ${mass.w!.name} – zulässige Last (Gebrauchslast)`, ed: Nk, rd: mass.w!.zul * 1000, einheit: 'N', art: 'HB', quelle: `${TITAN_QUELLE}, S. 12–13 (nächsthöhere Auszugshöhe)`, detail: `Auszugshöhe ${m(mass.L)}; ${mass.w!.detail}${titan.scheibe === 'iflon' ? '; Iflonscheibe: höchstens 40 kN' : ''}` });
      }
    } else {
      const st = druckstab(holz, qsSt, Lmax, Lmax, km);
      nw.push({ titel: `Stempel ${qsText(qsSt)} – Knicken (längster ${m(Lmax)})`, ed: Nd, rd: st.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.3.2', detail: `kc = ${zahl(st.kc, 3)}` });
    }
    // Streichbalken quer zur Achse belastet
    const qn = lineD * cosB;
    const bs = biegungSchub(holz, qsSB, 0.125 * qn * a * a, 0.625 * qn * a, km);
    nw.push({ titel: `Streichbalken ${qsText(qsSB)} – Biegung`, ed: bs.sigmaM, rd: bs.fmd, einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.6', detail: `Stützenabstand entlang der Platte ${m(a)}` });
    nw.push({ titel: 'Streichbalken – Schub', ed: bs.tau, rd: bs.fvd, einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.7' });
    const qd = druckQuer(holz, Math.min(e.streich.b, e.stempel.h), lot ? e.stempel.b / cosB : e.stempel.b, 0, 1000, km);
    nw.push({ titel: 'Streichbalken – Querdruck über Stempel', ed: Rlast * cosB, rd: qd.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5' });
    const qs = druckQuer(holz, Math.min(e.schwelle.b, e.stempel.h), lot ? e.stempel.b : e.stempel.b / cosB, 0, 1000, km);
    nw.push({ titel: `${lot ? 'Schwelle' : 'Treiblade'} – Querdruck unter Stempel`, ed: lot ? Nd : Nd * cosB, rd: qs.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5' });
    // Knagge je Stempelkopf (lotrecht) bzw. Fußknagge (rechtwinklig)
    const T = lot ? Rlast * sinB : Nd * sinB; // Kraft in Längsrichtung Streichbalken bzw. Treiblade
    const rdB = bolzenHolzHolz(holz, Math.min(e.stempel.h, 8 * d), 0, lot ? e.streich.h : e.schwelle.h, 0, d, km).Rd;
    let nKn = 2;
    while (nKn < 10 && nef(nKn, ab.a1, d) * rdB < T) nKn++;
    nw.push({ titel: `${lot ? 'Kopfknagge am Streichbalken' : 'Fußknagge auf der Treiblade'} – ${nKn} Bolzen M${d}`, ed: T, rd: nef(nKn, ab.a1, d) * rdB, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 8.6/8.34' });
    return { a, nw, Nd, nKn };
  };

  let n = e.fest && e.fest >= 2 ? Math.round(e.fest) : 2;
  let r = pruefe(n);
  while (!e.fest && n < 40 && r.nw.some((x) => x.ed > x.rd) && !r.nw.some((x) => x.art === 'Geometrie' && x.ed > x.rd)) r = pruefe(++n);
  if (titan && r.nw.some((x) => x.art === 'Geometrie' && x.ed > x.rd)) hinweise.push({ stufe: 'fehler', text: 'Stempellängen außerhalb der Tabellen TITAN HV (Auszugshöhe 1,75–6,10 m) – Holzstempel verwenden oder Schwelle/Unterbau anpassen.' });
  const nachweise = r.nw;
  if (nachweise.some((x) => x.ed > x.rd)) hinweise.push({ stufe: 'fehler', text: 'Nicht nachweisbar – größere Querschnitte oder engere Reihen wählen.' });

  const Wd = e.last.ed * (e.laenge / 1000) * (eR / 1000) * 1000; // N je Reihe
  const bohr: Bohrung[] = [];
  let nPlatte = 0;
  if (lot) {
    const S = Wd * sinB;
    const rdP = bolzenHolzStarr(holz, e.streich.h, d, 0, km).Rd;
    nPlatte = 2;
    while (nPlatte < 30 && nef(nPlatte, 7 * d, d) * rdP < S) nPlatte++;
    nachweise.push({ titel: `Sicherungsbolzen Streichbalken–Platte: ${nPlatte} × M${d} je Reihe`, ed: S, rd: nef(nPlatte, 7 * d, d) * rdP, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, Gl. 8.10 (Holzseite; Verankerung in der Platte gesondert)', detail: `Abtriebskraft W·sin β = ${kN(S)}` });
    bohr.push({ bauteil: 'Streichbalken + Platte', lage: `gleichmäßig über die Länge, Abstand ≥ ${cm(7 * d)}, nicht über den Stempeln`, durchmesser: d + 1, tiefe: `Holz durchgehend ${cm(e.streich.h)}, in die Platte nach Verankerungssystem`, anzahl: nPlatte * nR, verbindungsmittel: `Stahlbolzen/Anker M${d} (Zulassung des Ankers beachten)` });
    hinweise.push({ stufe: 'warnung', text: 'Lotrechte Methode: Platte ist nicht gegen Abrutschen gesichert. Die Abstützung muss die Platte so tragen, als gäbe es keinen weiteren Haltepunkt – Raumfachwerk bilden (Reihen verschwerten, Kreuzverband aus Brettern oder Windrispenband) und Platte mit Bolzen durch den Streichbalken sichern (Handbuch S. 57).' });
  } else {
    const Hfuss = r.Nd * sinB;
    hinweise.push({ stufe: 'warnung', text: `Rechtwinkelmethode nur, wenn die Platte sicher nicht mehr rutschen kann (Widerlager am Fußpunkt oder Zwangslage). Abtriebskraft der Platte W·sin β = ${kN(Wd * sinB)} je Reihe muss vom vorhandenen Widerlager aufgenommen werden (Handbuch S. 57/58).` });
    hinweise.push({ stufe: 'warnung', text: `Treiblade gegen Verschieben fixieren (Dübel, Erdnägel, Verstrebung zu Widerlagern): Horizontalkraft je Stempel (Bemessungswert) ${kN(Hfuss)}.` });
  }
  hinweise.push({ stufe: 'info', text: `Aussteifung: Kreuzverband für mind. ${e.nachbeben ? 10 : 2} % der Vertikallast (FEMA) – ${kN(((e.nachbeben ? 10 : 2) / 100) * Wd)} je Reihe. Holzquerschnitte ab 15/15 cm empfohlen (Handbuch S. 59).` });

  if (titan) hinweise.push({ stufe: 'info', text: `Stempel aus Spindelstützen TITAN HV: Auszugshöhe je Stempel nach Zuschnitt, Ausführung je Länge (HV, HV Maxi oder zusammengesetzt). Zwischen Kopfplatte und geneigtem Streichbalken ein Ausgleichsholz mit ${grad(e.neigung)} Neigung setzen. Querdruck und Knaggen mit dem Maß „Stempel“ gerechnet – auf die Plattengröße setzen (in der Herstellerbroschüre nicht angegeben).${titan.spindel === 'unbekannt' ? ' Lage der Spindel unbekannt: kleinerer Tabellenwert.' : ''}` });
  const posis: number[] = [];
  for (let i = 0; i < n; i++) posis.push(sA + i * r.a);
  const st = posis.map((s) => stuetze(s));
  const mat: Position[] = [];
  const qs = (x: { b: number; h: number }): string => `${zahl(x.b / 10, 0)}/${zahl(x.h / 10, 0)} cm`;
  if (titan) {
    st.forEach((p, i) => {
      const w = titanStuetze(p.L, 'auto', titan.spindel, titan.scheibe);
      (w?.teile ?? []).forEach((t, k) => mat.push({ pos: `S${i + 1}${k ? String.fromCharCode(96 + k) : ''}`, bezeichnung: t.name, querschnitt: 'TITAN', laenge: k ? 0 : Math.round(p.L), anzahl: t.anzahl * nR, bemerkung: k ? `zu Stempel ${i + 1}` : `Stempel ${i + 1}: Auszugshöhe ${m(p.L, 3)}, Lage ${m(posis[i]!)} vom unteren Plattenende` }));
    });
    mat.push({ pos: 'AK', bezeichnung: `Ausgleichsholz mit Neigung ${grad(e.neigung)} zwischen Kopfplatte und Streichbalken, mit der Kopfplatte verschraubt`, querschnitt: '–', laenge: 0, anzahl: n * nR, bemerkung: 'Maße nach Kopfplatte' });
  } else st.forEach((p, i) => mat.push({ pos: `S${i + 1}`, bezeichnung: `Stempel ${i + 1} (Plattenmaß ${m(posis[i]!)} vom unteren Ende)`, querschnitt: qs(e.stempel), laenge: Math.round(p.L + (e.stempel.b / 2) * Math.tan(be)), anzahl: nR, bemerkung: lot ? `Kopf schräg ${grad(e.neigung)}` : `Fuß schräg ${grad(e.neigung)}` }));
  mat.push({ pos: 'SB', bezeichnung: 'Streichbalken (an der Plattenunterseite)', querschnitt: qs(e.streich), laenge: Math.round(e.laenge), anzahl: nR });
  const lSchw = lot ? Math.round(e.laenge * cosB + e.stempel.b) : Math.round(st[st.length - 1]!.xFuss - st[0]!.xFuss + e.stempel.b + 2 * 500);
  mat.push({ pos: lot ? 'SW' : 'TL', bezeichnung: lot ? 'Schwelle' : 'Treiblade', querschnitt: qs(e.schwelle), laenge: lSchw, anzahl: nR });
  mat.push({ pos: 'KN', bezeichnung: lot ? 'Kopfknagge am Streichbalken (talseitig je Stempel)' : 'Fußknagge auf Treiblade (je Stempel)', querschnitt: qs(e.stempel), laenge: Math.max(400, ab.a3t + (r.nKn - 1) * ab.a1 + ab.a4 + 20), anzahl: n * nR });
  mat.push({ pos: 'B', bezeichnung: `Bolzen M${d} für Knaggen mit Scheiben`, querschnitt: `M${d}`, laenge: Math.ceil((e.stempel.h + (lot ? e.streich.h : e.schwelle.h) + 2 * 0.3 * d + 2 * 0.8 * d + 20) / 10) * 10, anzahl: r.nKn * n * nR });
  if (lot) mat.push({ pos: 'SiB', bezeichnung: `Sicherungsbolzen/Anker M${d} Streichbalken–Platte`, querschnitt: `M${d}`, laenge: 0, anzahl: nPlatte * nR });
  if (!titan) mat.push({ pos: 'Ke', bezeichnung: 'Keilpaare', querschnitt: '–', laenge: 0, anzahl: n * nR });
  mat.push({ pos: 'KV', bezeichnung: 'Kreuzverband (Bretter/Bohlen oder Windrispenband)', querschnitt: '4,5/24 cm', laenge: 0, anzahl: 2 * Math.max(1, n - 1) * nR + 2 * (nR - 1) });

  const zus = st.map((p, i) => titan
    ? `Stempel ${i + 1}: Spindelstütze TITAN HV auf Auszugshöhe ${m(p.L, 3)} (Schwelle bis Unterkante Streichbalken in der Stempelachse, ohne Ausgleichsholz) einstellen. Lage: ${m(p.x)} waagerecht vom unteren Plattenende.`
    : lot
    ? `Stempel ${i + 1}: Länge an der langen Kante ${m(p.L + (e.stempel.b / 2) * Math.tan(be), 3)}, Mittellinie ${m(p.L, 3)}; Fuß rechtwinklig, Kopf mit ${grad(e.neigung)} Gehrung (passend zur Neigung des Streichbalkens). Lage: ${m(p.x)} waagerecht vom unteren Plattenende.`
    : `Stempel ${i + 1}: Mittellinie ${m(p.L, 3)}, lange Kante ${m(p.L + (e.stempel.b / 2) * Math.tan(be), 3)}; Kopf rechtwinklig (an den Streichbalken), Fuß mit ${grad(e.neigung)} Gehrung (waagerechte Auflage auf der Treiblade). Fußpunkt ${m(p.xFuss)} waagerecht vom unteren Plattenende.`);
  zus.push(titan ? `Ausgleichsholz: Neigung ${grad(e.neigung)}, damit die Kopfplatte vollflächig am Streichbalken anliegt; seine Dicke von der Auszugshöhe abziehen.` : `Sägeeinstellung Gehrung ${grad(e.neigung)}; Winkel zwischen Schnittfläche und Kante ${grad(90 - e.neigung)}.`);

  // ---------- Zuschnittkarten (Issue #9) ----------
  const hb = e.stempel.b / 2;
  const knLs = Math.max(400, ab.a3t + (r.nKn - 1) * ab.a1 + ab.a4 + 20);
  const knXs = Array.from({ length: r.nKn }, (_, k) => ab.a3t + k * ab.a1);
  const teile: Teilkarte[] = (titan ? [] : st).map((p, i) => {
    const lang = p.L + hb * Math.tan(be);
    const kurz = p.L - hb * Math.tan(be);
    return {
      pos: `S${i + 1}`, laenge: p.L, laengeText: `Mittellinie ${m(p.L, 3)}`, hoehe: e.stempel.b,
      links: lot ? 'Fuß' : 'Kopf', rechts: lot ? 'Kopf (Gehrung)' : 'Fuß (Gehrung)',
      umriss: [[0, -hb], [kurz, -hb], [lang, hb], [0, hb]],
      kanten: [{ y: hb, x1: 0, x2: lang, text: `lange Kante ${m(lang, 3)}` }],
      winkel: [{ x: lang, y: hb, text: grad(90 - e.neigung), anker: 'end' }],
      angaben: [
        { name: 'lange Kante', wert: m(lang, 3) },
        { name: 'Mittellinie', wert: m(p.L, 3) },
        { name: lot ? 'Fuß' : 'Kopf', wert: lot ? 'rechtwinklig' : 'rechtwinklig (an den Streichbalken)' },
        { name: lot ? 'Kopf' : 'Fuß', wert: `Gehrung ${grad(e.neigung)} ${lot ? '(passend zur Neigung des Streichbalkens)' : '(waagerechte Auflage auf der Treiblade)'}` },
        { name: 'Sägeeinstellung', wert: `Gehrung ${grad(e.neigung)}; Winkel Schnittfläche–Kante ${grad(90 - e.neigung)}` },
        { name: 'Lage', wert: lot ? `${m(p.x)} waagerecht vom unteren Plattenende` : `Fußpunkt ${m(p.xFuss)} waagerecht vom unteren Plattenende` },
      ],
    };
  });
  teile.push({
    pos: 'SB', laenge: e.laenge, hoehe: e.streich.b, links: 'unteres Ende', rechts: 'oberes Ende',
    angaben: [
      { name: 'Länge', wert: m(e.laenge) },
      { name: 'Stempel (Plattenmaß vom unteren Ende)', wert: posis.map((x) => m(x)).join(' / ') },
    ],
    ...(lot ? { bohrText: `Sicherungsbolzen M${d} (${nPlatte} je Reihe, Ø ${d + 1} mm, Holz durchgehend ${cm(e.streich.h)}): gleichmäßig über die Länge, Abstand ≥ ${cm(7 * d)}, nicht über den Stempeln.` } : {}),
  });
  teile.push({
    pos: 'KN', laenge: knLs, hoehe: e.stempel.b, links: 'belastetes Ende', rechts: 'Ende',
    bohrungen: knXs.map((x) => ({ x, d: d + 1 })),
    angaben: [
      { name: 'Länge', wert: m(knLs) },
      { name: `Bohrungen (${r.nKn} × Ø ${d + 1} mm, durchgehend mit ${lot ? 'dem Streichbalken' : 'der Treiblade'})`, wert: `${knXs.map((x) => m(x)).join(' / ')} ab belastetem Ende, in der Achse` },
    ],
  });

  return {
    teile,
    titel: `Abstützung schräge Decke – ${lot ? 'lotrechte Methode' : 'Rechtwinkelmethode'}`,
    kennwerte: [
      { name: 'Reihen', wert: `${nR} im Abstand ${m(eR)}` },
      { name: 'Stempel je Reihe', wert: `${n} (Abstand entlang der Platte ${m(r.a)})` },
      { name: 'Stempelkraft N_d (max.)', wert: kN(r.Nd) },
      { name: 'Neigung', wert: grad(e.neigung) },
      { name: 'kmod / Holz', wert: `${zahl(km)} / ${holz.id}` },
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: zus,
    bohrungen: [
      ...bohr,
      { bauteil: lot ? 'Kopfknagge + Streichbalken' : 'Fußknagge + Treiblade', lage: `je Knagge ${r.nKn} Bolzen in Achse, erster ${cm(ab.a3t)} vom belasteten Ende, Abstand ${cm(ab.a1)}`, durchmesser: d + 1, tiefe: 'durchgehend', anzahl: r.nKn * n * nR, verbindungsmittel: `Bolzen M${d}` },
    ],
    montage: lot
      ? ['Schwellen großflächig auf tragfähigem Grund auslegen.', 'Streichbalken mit Knaggen vorbereiten, Stempel (Kopf mit Gehrung) zuschneiden.', 'Stempel aufstellen, Streichbalken auflegen, Stempel mit Keilpaaren am Fuß anspannen.', 'Sicherungsbolzen durch Streichbalken in die Platte setzen.', 'Kreuzverband zwischen Schwelle, Stempel und Streichbalken; Reihen untereinander verschwerten (Raumfachwerk).']
      : ['Bei Erdreich schrägen Aushub (90° zum Stempel) mit kreuzweise geschichtetem Auflager, bei festem Boden Treiblade auslegen und fixieren.', 'Fußknaggen auf die Treiblade bolzen.', 'Stempel rechtwinklig zur Platte einstellen, Streichbalken anlegen und mit Keilpaaren am Fuß anspannen.', 'Kreuzverband anbringen, Reihen verschwerten.'],
    zeichnungen: [
      { titel: 'Seitenansicht – Schnitt in der Falllinie', svg: zeichne(e, st, { nKn: r.nKn, nPlatte, knL: knLs, titan: titan ? st.map((p) => titanStuetze(p.L, 'auto', titan.spindel, titan.scheibe)?.name ?? '') : undefined }) },
      { titel: 'Vorderansicht – quer zur Falllinie', svg: zeichneVorne(e, st, nR, eR) },
      { titel: 'Draufsicht', svg: zeichneOben(e, st, nR, eR) },
    ],
    werte: { stempelJeReihe: n, reihen: nR, Nd: r.Nd },
    baugruppen: [
      lot
        ? { name: 'Streichbalken mit Kopfknaggen', anzahl: nR, teile: [{ pos: 'SB', anzahl: 1 }, { pos: 'KN', anzahl: n }, { pos: 'B', anzahl: r.nKn * n }] }
        : { name: 'Treiblade mit Fußknaggen', anzahl: nR, teile: [{ pos: 'TL', anzahl: 1 }, { pos: 'KN', anzahl: n }, { pos: 'B', anzahl: r.nKn * n }] },
    ],
  };
}

/** Schnitt in der Falllinie mit Platte, Streichbalken, Stempeln, Knaggen, Keilpaaren, Sicherungsbolzen, Kreuzverband und Schwelle/Treiblade */
function zeichne(e: SchraegEingabe, st: { x: number; yKopf: number; L: number; xFuss: number }[], det: { nKn: number; nPlatte: number; knL: number; titan?: string[] } = { nKn: 2, nPlatte: 0, knL: 400 }): string {
  const s = new Skizze(1.1);
  const be = e.neigung * RAD;
  const c = Math.cos(be), si = Math.sin(be);
  const L = e.laenge;
  const d = e.bolzenD;
  const lot = e.methode === 'lotrecht';
  const x0 = -300 * c, y0 = e.hoeheUnten - 300 * si;
  const x1 = (L + 300) * c, y1 = e.hoeheUnten + (L + 300) * si;
  const xMax = Math.max(x1, ...st.map((p) => p.xFuss)) + 500;
  betonRect(s, -600, -200, xMax + 600, 200);
  // Platte (Rutschfläche) – Beton
  const pd = 200;
  beton(s, [[x0, y0], [x1, y1], [x1 - pd * si, y1 + pd * c], [x0 - pd * si, y0 + pd * c]]);
  if (!lot) {
    // Widerlager am Fußpunkt der Platte (Trümmer, schematisch)
    s.poly([[x0 - 450, 0], [x0 - 50, 0], [x0 - 150, y0 + 250], [x0 - 500, 420]], '#d1d5db', '#6b7280', 1);
    beschriftung(s, x0 - 280, 200, 'tragfähiges Widerlager', x0 - 700, y0 + 900);
  }
  // Streichbalken
  const h = e.streich.h;
  s.poly([[0, e.hoeheUnten], [L * c, e.hoeheUnten + L * si], [L * c + h * si, e.hoeheUnten + L * si - h * c], [h * si, e.hoeheUnten - h * c]], FARBE.holz2);
  const yS = e.schwelle.h;
  if (lot) holz(s, -200, 0, L * c + 400, yS, true);
  else holz(s, st[0]!.xFuss - 600, 0, st[st.length - 1]!.xFuss - st[0]!.xFuss + 1200, yS, true);
  const hb = e.stempel.b / 2;
  const tB = Math.tan(be);
  const titan = lot && !!e.titan;
  // Kreuzverband zwischen den Stempeln (Lochband/Bretter)
  for (let i = 0; i + 1 < st.length; i++) {
    const p = st[i]!, q = st[i + 1]!;
    const fa: [number, number] = [lot ? p.x : p.xFuss, yS + 150];
    const kb: [number, number] = lot ? [q.x, q.yKopf - 150] : [q.x - 150 * si, q.yKopf - 150 * c];
    lochband(s, fa[0], fa[1], kb[0], kb[1], 50);
  }
  for (const [k, p] of st.entries()) {
    if (lot) {
      const yF = yS + (titan ? 0 : e.keilmass);
      if (titan) {
        titanZeichnen(s, p.x, yS, p.yKopf - 60, titanForm(det.titan?.[k] ?? ''));
        s.poly([[p.x - 90, p.yKopf - 60], [p.x + 90, p.yKopf - 60], [p.x + 90, p.yKopf + 90 * tB], [p.x - 90, p.yKopf - 90 * tB]], '#e8a65a', FARBE.holzRand); // Ausgleichsholz
      } else {
        keilpaar(s, p.x - hb, yS, 2 * hb, Math.max(e.keilmass, 30));
        s.poly([[p.x - hb, yF], [p.x + hb, yF], [p.x + hb, p.yKopf + hb * tB], [p.x - hb, p.yKopf - hb * tB]], FARBE.holz);
      }
      // Kopfknagge talseitig am Streichbalken
      const kx = p.x - hb - 20, ky = p.yKopf - hb * tB;
      const kux = -c, kuy = -si; // entlang des Streichbalkens talwärts
      const tk = e.stempel.h * 0.8;
      const kp: [number, number][] = [[kx, ky], [kx + kux * det.knL, ky + kuy * det.knL], [kx + kux * det.knL + si * tk, ky + kuy * det.knL - c * tk], [kx + si * tk, ky - c * tk]];
      s.poly(kp, FARBE.holz2);
      for (let b = 0; b < det.nKn; b++) {
        const t = det.knL * (b + 0.5) / det.nKn;
        bolzenKopf(s, kx + kux * t + si * tk / 2, ky + kuy * t - c * tk / 2, d * 0.7);
      }
    } else {
      const seite = (v: number): [[number, number], [number, number]] => {
        const ax = p.x + v * hb * c, ay = p.yKopf + v * hb * si;
        const t = (ay - yS) / c;
        return [[ax, ay], [ax + t * si, yS]];
      };
      const [k1, f1] = seite(1);
      const [k2, f2] = seite(-1);
      s.poly([k1, f1, f2, k2], FARBE.holz);
      // Fußknagge auf der Treiblade (hangabwärts hinter dem Stempelfuß) mit Keilpaar
      const xf = Math.max(f1[0], f2[0]);
      keilpaar(s, xf, yS, 30, e.stempel.h * 0.6);
      holz(s, xf + 30, yS, det.knL, e.stempel.h * 0.8, true);
      for (let b = 0; b < det.nKn; b++) bolzenKopf(s, xf + 30 + det.knL * (b + 0.5) / det.nKn, yS + e.stempel.h * 0.4, d * 0.7);
    }
  }
  // Sicherungsbolzen Streichbalken – Platte (lotrechte Methode), rot
  if (lot && det.nPlatte > 0) {
    for (let k = 0; k < det.nPlatte; k++) {
      const sp = (L * (k + 0.5)) / det.nPlatte;
      const px = sp * c, py = e.hoeheUnten + sp * si;
      s.balken(px + h * si * 1.1, py - h * c * 1.1, px - pd * 0.6 * si, py + pd * 0.6 * c, d, FARBE.warn);
    }
    const sp = L / (2 * det.nPlatte);
    beschriftung(s, sp * c, e.hoeheUnten + sp * si, 'Sicherungsbolzen in die Platte', -900, e.hoeheUnten + 900);
  }
  const p0 = st[0]!;
  beschriftung(s, L * 0.75 * c + h * si / 2, e.hoeheUnten + L * 0.75 * si - h * c / 2, 'Streichbalken', xMax + 300, e.hoeheUnten + L * si + 300);
  beschriftung(s, lot ? p0.x : (p0.x + p0.xFuss) / 2, (p0.yKopf + yS) / 2, titan ? 'Spindelstütze TITAN HV' : 'Stempel', xMax + 300, (p0.yKopf + yS) / 2 + 400);
  beschriftung(s, xMax - 600, yS / 2, lot ? 'Schwelle' : 'Treiblade (fixiert)', xMax + 300, -400);
  if (st.length > 1) beschriftung(s, (st[0]!.x + st[1]!.x) / 2, (yS + st[1]!.yKopf) / 2, 'Kreuzverband (Lochband/Bretter)', xMax + 300, yS + 900);
  if (lot) beschriftung(s, p0.x - hb - 20 - c * det.knL / 2, p0.yKopf - hb * tB - si * det.knL / 2 - e.stempel.h * 0.4, titan ? 'Kopfknagge, Ausgleichsholz' : 'Kopfknagge mit Bolzen', -900, p0.yKopf + 300);
  if (!titan) beschriftung(s, lot ? p0.x : p0.xFuss + 15, yS + 20, 'Keilpaar', xMax + 300, yS + 400);
  s.winkel(0, e.hoeheUnten, 900, 0, e.neigung, grad(e.neigung));
  s.mass(-400, 0, -400, e.hoeheUnten, 0, '');
  s.punkt(-1300, 0);
  s.text(-500, e.hoeheUnten / 2, m(e.hoeheUnten), { anker: 'end', farbe: FARBE.mass, fett: true });
  st.forEach((p, i) => s.text(lot ? p.x + 160 : (p.x + p.xFuss) / 2 + 150, lot ? (p.yKopf + yS) / 2 : (p.yKopf + yS) / 2, `${i + 1}: ${m(p.L, 2)}`, { anker: 'start', farbe: FARBE.mass, groesse: 0.85, drehung: lot ? 90 : 90 - e.neigung }));
  return s.svg(0.06);
}

type Stuetze = { x: number; yKopf: number; L: number; xFuss: number };

/** Vorderansicht quer zur Falllinie (talseitig gesehen): Reihen mit vorderem und hinterem Stempel, Streichbalken, Schwelle, Verschwertung */
function zeichneVorne(e: SchraegEingabe, st: Stuetze[], nR: number, eR: number): string {
  const s = new Skizze(1.1);
  const B = e.breite;
  const be = e.neigung * RAD;
  const yOben = e.hoeheUnten + e.laenge * Math.sin(be);
  s.boden(-300, B + 300, 0);
  s.rect(-300, e.hoeheUnten, B + 600, yOben - e.hoeheUnten + 200, 'rgba(201,204,211,.55)', FARBE.wandRand);
  s.text(B / 2, yOben + 320, 'Platte (geneigt, von unten nach hinten ansteigend)', { groesse: 0.8 });
  const xs = Array.from({ length: nR }, (_, k) => eR / 2 + k * eR);
  const vorn = st[0]!;
  const hinten = st[st.length - 1]!;
  const yF = e.schwelle.h + (e.methode === 'lotrecht' ? e.keilmass : 0);
  for (let k = 0; k + 1 < nR; k++) {
    s.balken(xs[k]!, yF + 150, xs[k + 1]!, vorn.yKopf - 150, 45, 'rgba(217,168,102,.75)');
    s.balken(xs[k]!, vorn.yKopf - 150, xs[k + 1]!, yF + 150, 45, 'rgba(217,168,102,.75)');
  }
  for (const x of xs) {
    s.rect(x - e.schwelle.b / 2, 0, e.schwelle.b, e.schwelle.h, FARBE.holz2);
    s.rect(x - e.stempel.h / 2, yF, e.stempel.h, hinten.yKopf - yF, 'rgba(233,196,143,.55)');
    s.rect(x - e.streich.b / 2, hinten.yKopf, e.streich.b, e.streich.h, 'rgba(217,168,102,.55)');
    s.rect(x - e.stempel.h / 2, yF, e.stempel.h, vorn.yKopf - yF, FARBE.holz);
    s.rect(x - e.streich.b / 2, vorn.yKopf, e.streich.b, e.streich.h, FARBE.holz2);
  }
  if (nR >= 2) s.mass(xs[0]!, -120, xs[1]!, -120, -300, `Reihenabstand ${m(eR)}`);
  s.mass(0, -120, B, -120, -750, `Breite ${m(B)}`);
  s.text(B / 2, yOben + 650, `kräftig: vorderer Stempel 1, hell dahinter: Stempel ${st.length}`, { groesse: 0.75 });
  return s.svg(0.06);
}

/** Draufsicht: Plattenumriss, Reihen mit Streichbalken und Stempelstellung, Schwellen bzw. Treibladen */
function zeichneOben(e: SchraegEingabe, st: Stuetze[], nR: number, eR: number): string {
  const s = new Skizze(1.1);
  const B = e.breite;
  const c = Math.cos(e.neigung * RAD);
  const Lh = e.laenge * c;
  const lot = e.methode === 'lotrecht';
  s.poly([[0, 0], [B, 0], [B, Lh], [0, Lh]], 'rgba(0,51,153,.06)', FARBE.mass, 1, 'stroke-dasharray="6 4"');
  const xs = Array.from({ length: nR }, (_, k) => eR / 2 + k * eR);
  const yMin = Math.min(0, ...st.map((p) => p.xFuss)) - 300;
  const yMax = Math.max(Lh, ...st.map((p) => p.xFuss)) + 300;
  for (const x of xs) {
    if (lot) s.rect(x - e.schwelle.b / 2, -200, e.schwelle.b, Lh + 400, FARBE.holz2);
    else s.rect(x - e.schwelle.b / 2, yMin, e.schwelle.b, yMax - yMin, FARBE.holz2);
    s.rect(x - e.streich.b / 2, 0, e.streich.b, Lh, 'rgba(217,168,102,.8)');
    for (const p of st) {
      if (lot) s.rect(x - e.stempel.h / 2, p.x - e.stempel.b / 2, e.stempel.h, e.stempel.b, FARBE.holz);
      else s.rect(x - e.stempel.h / 2, Math.min(p.x, p.xFuss), e.stempel.h, Math.abs(p.xFuss - p.x), FARBE.holz);
    }
  }
  if (nR >= 2) s.mass(xs[0]!, yMax + 100, xs[1]!, yMax + 100, 250, `Reihenabstand ${m(eR)}`);
  s.mass(B, 0, B, Lh, -300, `${m(Lh)} waagerecht`);
  s.text(B / 2, yMin - 300, 'unteres Ende der Platte', { groesse: 0.8 });
  return s.svg(0.06);
}
