// Lotrechte Abstützung von Decken: Holzstützen / Schwelljoch, Schalungsstützen (EN 1065), EGS-Stütztürme.
import { biegungSchub, druckQuer, druckstab, qsText, rechteck, type Querschnitt } from './ec5';
import { EGS_BOHLE_MIN_MM, EGS_REGEL_MAX_MM, EGS_REGEL_MIN_MM, EGS_STIEL_KN, egsRegel } from './egs';
import { DOPPELSCHWELLJOCH, PRODUKT, zulStuetze } from './handbuch';
import type { Flaechenlast } from './lasten';
import { HOELZER, kmod as kmodF, type HolzId, type Kled, type Nkl } from './material';
import { cm, kN, last, m, zahl, type Teilkarte, type Ergebnis, type Hinweis, type Nachweis, type Position } from './typen';
import { FARBE, Skizze } from './zeichnung';
import { EGS_MASS, EGS_VERMERK, EgsZeichner } from './egsteile';
import { balken, beschriftung, betonRect, erdreich, holz, keilpaar, lochband, schrauben } from './details';
import { TITAN_VERMERK, titanForm, titanOben, titanStuetze as titanZeichnen, type TitanForm } from './titanzeichnung';
import { TITAN_QUELLE, TITAN_RAHMEN_HOEHE, titanStuetze, titanTurm, type TitanAusfuehrung, type TitanScheibe, type TitanSpindel } from './titanhv';

export type LotrechtSystem = 'holz' | 'schalung' | 'egs' | 'titan';

export interface LotrechtEingabe {
  system: LotrechtSystem;
  /** lichte Höhe: OK tragender Boden bis UK tragende Decke, mm */
  lichteHoehe: number;
  /** Länge des Abstützbereichs in Jochrichtung, mm */
  laenge: number;
  /** Breite des Abstützbereichs quer zu den Jochen, mm */
  breite: number;
  /** Abstand der Joche (= Einzugsbreite je Joch), mm */
  jochabstand: number;
  last: Flaechenlast;
  holz: HolzId;
  nkl: Nkl;
  kled: Kled;
  stempel: Querschnitt;
  /** Unterzug hochkant: b = Breite, h = Höhe (mm) */
  unterzug: { b: number; h: number };
  /** Schwelle liegend: b = Breite (Auflage), h = Höhe (mm) */
  schwelle: { b: number; h: number };
  keilmass: number;
  untergrund: 'beton' | 'boden';
  /** Bemessungswert des Sohlwiderstands in kN/m² (nur Untergrund „boden“) */
  bodenSigmaRd: number;
  /** Nachbeben/Erschütterungen/Wiederholung des Schadensereignisses zu erwarten */
  nachbeben: boolean;
  /** zulässige Last je Schalungsstütze in kN (Herstellerangabe, Handbuch: 20 kN) */
  schalungZul: number;
  /** EGS: Unterlegholz unten + Kantholz/Bohle oben zusammen, mm (Issue #11) */
  egsHolz?: number;
  /** Spindelstütze TITAN HV (Issue #15) */
  titan?: { ausf: TitanAusfuehrung; spindel: TitanSpindel; scheibe: TitanScheibe; achsmass: number; holz: number };
  /** Einzelstütze (lotrechte Stütze, Handbuch S. 40): ein Stempel mittig, Unterzug kragt beidseitig L/2 aus */
  einzel?: boolean;
  /** feste Aufteilung (Last unbekannt): Stützen je Joch; bei EGS > 0 = Turmraster nur aus dem Abstand */
  fest?: number;
}

interface Feld {
  n: number;
  a: number;
  NdStuetze: number;
  NkStuetze: number;
  nachweise: Nachweis[];
}

export function berechneLotrecht(e: LotrechtEingabe): Ergebnis {
  if (e.system === 'egs') return berechneEgs(e);
  if (e.system === 'titan' && e.titan?.ausf === 'turm') return berechneTitanTurm(e);
  const holz = HOELZER[e.holz];
  const km = kmodF(e.nkl, e.kled);
  const hinweise: Hinweis[] = [];
  const nass = e.nkl === 3;
  const istHolz = e.system === 'holz';

  const stempelLaenge = e.lichteHoehe - e.unterzug.h - e.schwelle.h - (istHolz ? e.keilmass : 0);
  if (stempelLaenge < 300) {
    return fehlerErgebnis('Lotrechte Abstützung', 'Die lichte Höhe ist zu klein für Unterzug, Schwelle und Stütze.');
  }
  const ti = e.titan ?? { ausf: 'auto', spindel: 'unbekannt', scheibe: 'stahl', achsmass: 1250, holz: 0 };
  const tw = e.system === 'titan' ? titanStuetze(stempelLaenge, ti.ausf, ti.spindel, ti.scheibe) : null;
  if (e.system === 'titan' && !tw) {
    return fehlerErgebnis('Lotrechte Abstützung – Spindelstützen TITAN HV', `Auszugshöhe ${m(stempelLaenge)} (lichte Höhe − Unterzug − Schwelle) liegt außerhalb der Tabellen für die gewählte Ausführung (Einzelstütze 175–425 cm, zusammengesetzt 350–610 cm). Hölzer anpassen oder andere Ausführung wählen.`);
  }
  const bp = e.stempel.b; // Stützenmaß in Jochrichtung
  const bq = e.stempel.art === 'rund' ? e.stempel.b : e.stempel.h; // quer dazu
  // Streckenlast je Joch: kN/m² · m = kN/m = N/mm
  const einzel = !!e.einzel;
  const einzug = einzel ? e.breite : e.jochabstand; // Einzelstütze: ganze Breite auf einem Unterzug
  const lineD = e.last.ed * (einzug / 1000); // N/mm
  const lineK = e.last.ek * (einzug / 1000); // N/mm

  const uz = rechteck(e.unterzug.b, e.unterzug.h);
  const stab = istHolz ? druckstab(holz, e.stempel, stempelLaenge, stempelLaenge, km) : null;
  let hbZul: number | null = null;
  if (istHolz) {
    const z = zulStuetze(e.stempel.art, Math.round(e.stempel.b / 10), Math.round(e.stempel.h / 10), stempelLaenge / 1000);
    hbZul = z === null ? null : z * 1000 * (nass ? 2 / 3 : 1);
  }

  const pruefe = (n: number): Feld => {
    const a = n > 1 ? (e.laenge - bp) / (n - 1) : e.laenge;
    const fR = n <= 2 ? 0.5 : 1.25; // Auflagerbeiwert Durchlaufträger (2 Felder: 1,25)
    const fM = 0.125;
    const fV = n <= 2 ? 0.5 : 0.625;
    // Einzelstütze: ganze Last auf einen Stempel; Unterzug als Kragarm L/2 nach beiden Seiten (M = q·(L/2)²/2, V = q·L/2)
    const NdStuetze = n === 1 ? lineD * e.laenge : fR * lineD * a + (n <= 2 ? lineD * bp / 2 : 0);
    const NkStuetze = n === 1 ? lineK * e.laenge : fR * lineK * a + (n <= 2 ? lineK * bp / 2 : 0);
    const kr = (e.laenge - bp) / 2; // Kraglänge ab Stempelrand
    const Md = n === 1 ? lineD * kr * kr / 2 : fM * lineD * a * a;
    const Vd = n === 1 ? lineD * kr : fV * lineD * a;
    const nw: Nachweis[] = [];
    if (istHolz && stab) {
      nw.push({
        titel: `Stütze ${qsText(e.stempel)} – Knicken (l = ${m(stempelLaenge)})`, ed: NdStuetze, rd: stab.Rd, einheit: 'N', art: 'EC5',
        quelle: 'DIN EN 1995-1-1, 6.3.2', detail: `λ = ${zahl(Math.max(stab.knickY.lambda, stab.knickZ.lambda), 0)}, kc = ${zahl(stab.kc, 3)}, fc,0,d = ${zahl(stab.fc0d)} N/mm²`,
      });
      if (hbZul !== null) {
        nw.push({ titel: `Stütze ${qsText(e.stempel)} – Handbuchtabelle${nass ? ' (×2/3, feuchtes Holz)' : ''}`, ed: NkStuetze, rd: hbZul, einheit: 'N', art: 'HB', quelle: 'Praxishandbuch S. 120/121 (zul. Last bei nächstgrößerer Tabellenhöhe)' });
      }
    } else if (tw) {
      nw.push({ titel: `${tw.name} – zulässige Last (Gebrauchslast)`, ed: NkStuetze, rd: tw.zul * 1000, einheit: 'N', art: 'HB', quelle: `${TITAN_QUELLE}, S. 12–13 (nächsthöhere Auszugshöhe)`, detail: `${tw.detail}${ti.scheibe === 'iflon' ? '; Iflonscheibe: höchstens 40 kN' : ''}` });
    } else {
      nw.push({ titel: 'Schalungsstütze – zulässige Last (Gebrauchslast)', ed: NkStuetze, rd: e.schalungZul * 1000, einheit: 'N', art: 'HB', quelle: 'EN 1065 / Praxishandbuch S. 83 bzw. Herstellerangabe' });
    }
    // Unterzug
    const bs = biegungSchub(holz, uz, Md, Vd, km);
    nw.push({ titel: `Unterzug ${zahl(e.unterzug.b / 10, 0)}/${zahl(e.unterzug.h / 10, 0)} cm hochkant – Biegung${n === 1 ? ' (Kragarm)' : ''}`, ed: bs.sigmaM, rd: bs.fmd, einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.6', detail: n === 1 ? `M_d = ${zahl(Md / 1e6)} kNm, Kragarm ${m(kr)} je Seite` : `M_d = ${zahl(Md / 1e6)} kNm bei Stützenabstand ${m(a)}` });
    nw.push({ titel: 'Unterzug – Schub', ed: bs.tau, rd: bs.fvd, einheit: 'N/mm²', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.7', detail: `kcr = ${zahl(holz.kcr)}` });
    // Querdruck Unterzug über Stütze und Schwelle unter Stütze (Endstütze: kein Überstand auf einer Seite)
    const kontaktB = Math.min(e.unterzug.b, bq);
    const qdU = druckQuer(holz, kontaktB, bp, 0, 1000, km);
    nw.push({ titel: 'Querdruck Unterzug über Stütze', ed: NdStuetze, rd: qdU.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5 (kc,90 = 1,0)', detail: `A_ef = ${zahl(qdU.Aef / 100, 0)} cm²` });
    const qdS = druckQuer(holz, Math.min(e.schwelle.b, bq), bp, 0, 1000, km);
    nw.push({ titel: `Querdruck Schwelle${istHolz ? ' / Keilpaar' : ''} unter Stütze`, ed: NdStuetze, rd: qdS.Rd, einheit: 'N', art: 'EC5', quelle: 'DIN EN 1995-1-1, 6.1.5 (kc,90 = 1,0)', detail: `A_ef = ${zahl(qdS.Aef / 100, 0)} cm²` });
    if (e.untergrund === 'boden') {
      const ls = Math.min(a, bp + 2 * e.schwelle.h);
      const sig = NdStuetze / (e.schwelle.b * ls); // N/mm²
      nw.push({ titel: 'Bodenpressung unter Schwelle', ed: sig * 1000, rd: e.bodenSigmaRd, einheit: 'kN/m²', art: 'Boden', quelle: 'Lastausbreitung 45° in der Schwelle (sichere Seite)', detail: `wirksame Fläche ${zahl(e.schwelle.b / 10, 0)} × ${zahl(ls / 10, 0)} cm` });
    }
    return { n, a, NdStuetze, NkStuetze, nachweise: nw };
  };

  let feld = pruefe(2);
  if (einzel) feld = pruefe(1);
  else if (e.fest && e.fest >= 2) feld = pruefe(Math.round(e.fest));
  else {
    const max = Math.max(2, Math.ceil(e.laenge / Math.max(bp, 1)) + 1);
    for (let n = 2; n <= max; n++) {
      feld = pruefe(n);
      if (feld.nachweise.every((x) => x.ed <= x.rd)) break;
    }
  }

  // Joche
  let nJ = einzel ? 1 : Math.max(1, Math.ceil(e.breite / e.jochabstand));
  if (einzel) {
    hinweise.push({ stufe: 'info', text: `Einzelstütze (lotrechte Stütze nach Handbuch S. 40): ein Stempel mittig unter dem Unterzug, die ganze Last der Fläche ${m(e.laenge)} × ${m(e.breite)} = ${kN(feld.NdStuetze)} (Bemessung) auf einem Stempel. Der Unterzug kragt je Seite ${m((e.laenge - bp) / 2)} aus; die Decke muss die Breite ${m(e.breite)} quer zum Unterzug selbst überbrücken. Stempel und Unterzug mit Lochband verbinden (Lochband ist der Bauklammer vorzuziehen, Handbuch S. 42).` });
    if (e.nachbeben) hinweise.push({ stufe: 'fehler', text: 'Nachbeben/erneute Einwirkung erwartet: eine einzelne Stütze kann umkippen – Raumfachwerk (mindestens 2 verschwertete Joche) bauen (Handbuch S. 41).' });
  } else if (e.nachbeben && nJ < 2) {
    nJ = 2;
    hinweise.push({ stufe: 'warnung', text: 'Nachbeben/erneute Einwirkung erwartet: ein einzelnes Schwelljoch (Flächenfachwerk) darf nicht verwendet werden – es werden mindestens 2 Joche als Raumfachwerk (Doppelschwelljoch) miteinander verschwertet (Handbuch S. 41).' });
  }
  const nGesamt = feld.n * nJ;
  const hProzent = e.nachbeben ? 10 : 2;
  const lastJochK = lineK * e.laenge; // N
  const hLat = (hProzent / 100) * lastJochK;

  const nachweise = feld.nachweise;
  const alleOk = nachweise.every((x) => x.ed <= x.rd);
  if (!alleOk && einzel) hinweise.push({ stufe: 'fehler', text: 'Die Einzelstütze trägt diese Fläche nicht: Abstützfläche verkleinern, größere Querschnitte wählen oder ein Schwelljoch bauen (Haken bei „Einzelstütze“ entfernen).' });
  else if (!alleOk) hinweise.push({ stufe: 'fehler', text: 'Mit den gewählten Querschnitten ist kein ausreichender Stützenabstand möglich (selbst bei dichtester Stellung). Größere Querschnitte, kleineren Jochabstand oder ein anderes System (Kreuzholzstapel) wählen.' });

  if (istHolz && !einzel) {
    const streifen = lineK; // kN/m
    const zeile = DOPPELSCHWELLJOCH.find((z) => streifen <= z.lastKnM + 1e-9);
    if (!zeile) {
      hinweise.push({ stufe: 'info', text: `Streifenlast ${last(streifen, 'kN/m', 1)} liegt über der Handbuchtabelle Doppelschwelljoch (bis 30 kN/m) – Bemessung nur nach EC5.` });
    } else {
      const stempelMin = e.stempel.art === 'rund' ? zeile.rund : zeile.stempel;
      const stMass = Math.round(Math.min(e.stempel.b, e.stempel.h) / 10);
      const holmOk = Math.round(e.unterzug.b / 10) >= zeile.holm[0] && Math.round(e.unterzug.h / 10) >= zeile.holm[1];
      if (!holmOk || stMass < stempelMin) {
        hinweise.push({ stufe: 'fehler', text: `Handbuchtabelle Doppelschwelljoch (Streifenlast ≤ ${zeile.lastKnM} kN/m): mindestens Ober-/Unterholm ${zeile.holm[0]}/${zeile.holm[1]} cm und Stempel ${stempelMin} cm${e.stempel.art === 'rund' ? ' Ø' : ''} erforderlich.` });
      }
    }
  }

  if (e.untergrund === 'beton') {
    hinweise.push({ stufe: 'warnung', text: 'Die Stützkräfte müssen bis ins Fundament abgeleitet werden: in darunterliegenden Geschossen die gleiche Stützenstellung übereinander anordnen (Handbuch S. 25). Estrich unter den Stützen ggf. öffnen und Stützen auf die tragende Decke stellen (S. 23).' });
  } else {
    hinweise.push({ stufe: 'info', text: `Sohlwiderstand ${zahl(e.bodenSigmaRd, 0)} kN/m² ist eine Eingabe – vom Baufachberater bestätigen lassen. Weiche Böden: Schwelle großflächig, ggf. kreuzweise Bohlenlage.` });
  }
  if (e.untergrund === 'boden' && nachweise.some((x) => x.art === 'Boden' && x.ed > x.rd)) {
    const flaeche = feld.NdStuetze / (e.bodenSigmaRd / 1000); // mm²
    const s = Math.sqrt(flaeche);
    hinweise.push({ stufe: 'fehler', text: `Bodenpressung zu hoch: je Stütze Lastverteilplatte von mindestens ${cm(Math.ceil(s / 50) * 50)} × ${cm(Math.ceil(s / 50) * 50)} (kreuzweise Bohlen/Kanthölzer) unter der Schwelle anordnen.` });
  }
  hinweise.push({ stufe: 'info', text: `Aussteifung: Horizontalkraft je Joch nach FEMA US&R ${hProzent} % der Vertikallast (Mindestwert ${e.nachbeben ? 'bei Nachbeben' : 'ohne Nachbeben'}) = ${kN(hLat)}. Verschwertung mit zwei gekreuzten Bohlen über alle Stempel, je Anschluss mind. 3 Schrauben/Nägel, Länge ≥ 3 × Bohlendicke (Handbuch S. 41).` });
  if (tw) {
    hinweise.push({ stufe: 'info', text: `${tw.name}: zulässige Last ${zahl(tw.zul, 1)} kN bei ${Math.round(tw.tabH * 100)} cm Auszugshöhe (Herstellertabelle, Gebrauchslast)${ti.scheibe === 'iflon' ? ', mit Iflonscheibe auf 40 kN begrenzt' : ''}. Querdruck in Unterzug und Schwelle mit dem eingegebenen Maß „Stempel / Stützenkopfplatte“ – auf die Plattengröße der Stütze setzen (in der Herstellerbroschüre nicht angegeben).` });
    if (ti.spindel === 'unbekannt' && tw.teile.length === 1) hinweise.push({ stufe: 'info', text: 'Lage der Spindel unbekannt: angesetzt ist der kleinere Tabellenwert von „Spindel oben“ und „Spindel unten“.' });
  }
  hinweise.push({ stufe: 'info', text: 'Abgehängte Decken öffnen und die Stütze an die tragende Decke setzen; bei Holzbalkendecken Unterzug quer zu den Balken legen, Füllungen nicht belasten (Handbuch S. 23/24).' });

  // ---------- Material ----------
  const mat: Position[] = [];
  const zus: string[] = [];
  const bohr: never[] = [];
  const bohlenLaenge = Math.ceil((Math.hypot(e.laenge, stempelLaenge) + 300) / 100) * 100;
  if (istHolz) {
    mat.push({ pos: 'S', bezeichnung: 'Stempel (Stütze)', querschnitt: qsText(e.stempel), laenge: Math.round(stempelLaenge), anzahl: nGesamt, bemerkung: 'beide Enden rechtwinklig, vollflächig' });
  } else if (tw) {
    tw.teile.forEach((t, i) => mat.push({ pos: `S${i + 1}`, bezeichnung: t.name, querschnitt: 'TITAN', laenge: i === 0 ? Math.round(stempelLaenge) : 0, anzahl: t.anzahl * nGesamt, ...(i === 0 ? { bemerkung: `Auszugshöhe ${m(stempelLaenge, 3)} einstellen (Feineinstellung mit der Wirbelmutter)` } : {}) }));
  } else {
    mat.push({ pos: 'S', bezeichnung: `Schalungsstütze EN 1065 (zul. ${zahl(e.schalungZul, 0)} kN)`, querschnitt: '–', laenge: Math.round(stempelLaenge), anzahl: nGesamt, bemerkung: 'Auszugslänge = angegebene Länge, mit Steckbügel und Drehspindel einstellen' });
  }
  mat.push({ pos: 'U', bezeichnung: 'Unterzug (hochkant)', querschnitt: `${zahl(e.unterzug.b / 10, 0)}/${zahl(e.unterzug.h / 10, 0)} cm`, laenge: Math.round(e.laenge), anzahl: nJ });
  mat.push({ pos: 'Sw', bezeichnung: 'Schwelle (liegend)', querschnitt: `${zahl(e.schwelle.b / 10, 0)}/${zahl(e.schwelle.h / 10, 0)} cm`, laenge: Math.round(e.laenge), anzahl: nJ });
  if (istHolz) {
    const keileJe = Math.max(1, Math.ceil(bq / 50));
    mat.push({ pos: 'K', bezeichnung: 'Keilpaar (Hartholz), Breite gesamt ≥ Stempelbreite', querschnitt: `${keileJe} × 50 mm nebeneinander`, laenge: Math.round(Math.max(bp, 200) + 100), anzahl: nGesamt * keileJe, bemerkung: 'vollflächige Auflage (Handbuch S. 42)' });
    mat.push({ pos: 'L', bezeichnung: 'Lochband (Stempel–Unterzug, Stempel–Schwelle), mit Schrauben', querschnitt: '–', laenge: 0, anzahl: nGesamt * 2, bemerkung: 'Lochband ist der Bauklammer vorzuziehen (Handbuch S. 42)' });
    const keileJe2 = Math.max(1, Math.ceil(bq / 50));
    hinweise.push({ stufe: 'info', text: `Keile und Verbindungen (Handbuch S. 41–43): Keile immer paarweise übereinander, damit parallele Auflagerflächen entstehen. Handelsübliche Keile sind ca. 50 mm breit – ein einzelnes Keilpaar unter einem ${cm(bq)} breiten Stempel trägt nur einen Teil der Fläche; deshalb ${keileJe2} Keilpaare nebeneinander, bis die ganze Stempelfläche aufliegt. Nägel und Schrauben: 1/3 der Länge im angeschlossenen Holz, 2/3 im Grundholz (Bohle 45 mm → mindestens 135 mm lang), mindestens 3 je Verbindung; Schrauben mit Torx- oder AW-Kopf sind Nägeln vorzuziehen (weniger Erschütterung). Bauklammern können das Holz aufspalten – Lochband verwenden.` });
  }
  if (feld.n >= 2 && e.system === 'holz') {
    mat.push({ pos: 'V', bezeichnung: 'Verschwertung (Bohle, gekreuzt)', querschnitt: '4,5/24 cm', laenge: bohlenLaenge, anzahl: 2 * nJ });
    mat.push({ pos: 'Sr', bezeichnung: 'Holzbauschraube ≥ 140 mm (Torx/AW)', querschnitt: 'Ø ≥ 6 mm', laenge: 0, anzahl: 2 * nJ * feld.n * 3 });
  } else if (e.system === 'schalung') {
    mat.push({ pos: 'V', bezeichnung: 'Verschwertungsbrett mit Verschwertungsklammern', querschnitt: '3/15 cm', laenge: bohlenLaenge, anzahl: 2 * nJ });
  } else if (tw && feld.n >= 2) {
    mat.push({ pos: 'V', bezeichnung: 'Aussteifung: Gerüstrohr Ø 48 mm, gekreuzt, mit Halbkupplungen an den Alu-Außenrohren', querschnitt: 'Ø 48,3', laenge: bohlenLaenge, anzahl: 2 * nJ, bemerkung: `Halbkupplungen: ${2 * nJ * feld.n} Stück` });
  }
  if (nJ >= 2) {
    const quer = Math.ceil((Math.hypot(e.jochabstand, stempelLaenge) + 300) / 100) * 100;
    mat.push({ pos: 'Q', bezeichnung: 'Querverschwertung zwischen den Jochen (Raumfachwerk)', querschnitt: '4,5/24 cm', laenge: quer, anzahl: 2 * (nJ - 1) * 2 });
  }

  zus.push(`Stempel: lichte Höhe ${m(e.lichteHoehe)} − Unterzug ${cm(e.unterzug.h)} − Schwelle ${cm(e.schwelle.h)}${istHolz ? ` − Keilmaß ${cm(e.keilmass)}` : ''} = ${m(stempelLaenge, 3)}.`);
  zus.push(feld.n === 1 ? `Unterzug und Schwelle je ${m(e.laenge)} lang; Stütze mittig.` : `Unterzug und Schwelle je ${m(e.laenge)} lang; Stützen in Achsabständen von ${m(feld.a)} (erste/letzte Stütze bündig mit den Holzenden).`);
  if (istHolz) zus.push(`Verschwertung: ${2 * nJ} Bohlen à ca. ${m(bohlenLaenge, 1)}, Enden nach dem Anlegen am Bauteil anreißen und ablängen.`);

  // ---------- Zuschnittkarten (Issue #9) ----------
  const achsen = feld.n === 1 ? [e.laenge / 2] : Array.from({ length: feld.n }, (_, k) => e.stempel.b / 2 + k * feld.a);
  const teile: Teilkarte[] = [
    ...(istHolz ? [{
      pos: 'S', laenge: stempelLaenge, hoehe: e.stempel.b, links: 'Fuß', rechts: 'Kopf',
      angaben: [
        { name: 'Länge', wert: `${m(stempelLaenge, 3)} = lichte Höhe ${m(e.lichteHoehe)} − Unterzug ${cm(e.unterzug.h)} − Schwelle ${cm(e.schwelle.h)} − Keilmaß ${cm(e.keilmass)}` },
        { name: 'Enden', wert: 'beide rechtwinklig, vollflächig' },
      ],
    } satisfies Teilkarte] : []),
    ...(['U', 'Sw'] as const).map((pos): Teilkarte => ({
      pos, laenge: e.laenge, hoehe: pos === 'U' ? e.unterzug.b : e.schwelle.b, links: 'Ende', rechts: 'Ende', anrisse: achsen,
      angaben: [
        { name: 'Länge', wert: m(e.laenge) },
        { name: `${istHolz ? 'Stempel' : 'Stützen'}achsen (anreißen)`, wert: feld.n === 1 ? `${m(e.laenge / 2)} ab Ende (mittig)` : `${achsen.map((x) => m(x)).join(' / ')} ab Ende; Achsabstand ${m(feld.a)}, erste und letzte Stütze bündig mit den Holzenden` },
      ],
    })),
  ];

  const montage = istHolz
    ? [
        'Gefahrenbereich absperren, Rückzugsweg festlegen, Sicherungsposten stellen.',
        'Lichte Höhe an jeder Stützenstelle nachmessen; bei Abweichungen > 10 mm Stempel einzeln zuschneiden.',
        'Schwelle (liegend, lange Kante unten) auf tragfähigen Untergrund legen und ausrichten.',
        'Unterzug am Boden vormontieren: Stempel im angegebenen Abstand mit Lochband/Bauklammern am hochkant liegenden Unterzug befestigen.',
        'Vormontiertes Joch aufstellen (je Stempel eine Einsatzkraft) und auf die Schwelle setzen.',
        'Keilpaare (übereinander geschoben, vollflächig) zwischen Stempel und Schwelle gleichmäßig antreiben, bis alle Stempel tragen – erschütterungsarm.',
        'Stempel mit Lochband/Bauklammern an der Schwelle sichern.',
        'Zwei Bohlen gekreuzt über alle Stempel verschrauben (je Anschluss mind. 3 Schrauben).',
        ...(nJ >= 2 ? ['Joche untereinander quer verschwerten (Raumfachwerk).'] : []),
        'Keile und Verbindungen regelmäßig kontrollieren und nachziehen (Schwinden des Holzes, Handbuch S. 26).',
      ]
    : tw
      ? [
          'Gefahrenbereich absperren, Rückzugsweg festlegen.',
          `Stützen am Boden auf die Auszugshöhe ${m(stempelLaenge, 3)} voreinstellen${tw.teile.length > 1 ? ` und zusammensetzen (${tw.name}; höchstens ein Stoß in der Höhe, Kopfplatten mit zwei Aufstock-Klammern HV bzw. Zusatzspindel mit zwei Spindelhalterungen sichern)` : ''}.`,
          'Schwelle auslegen, Stützen mit dem Unterzug aufstellen und mit der Wirbelmutter unter das Bauteil spindeln (Feineinstellung auch unter Last möglich).',
          'Stützen mit Gerüstrohren und Halbkupplungen an der Stützennut gekreuzt aussteifen; Kopf- und Fußplatten über das Lochraster gegen Verrutschen sichern.',
          'Spannung regelmäßig prüfen und mit der Wirbelmutter nachstellen.',
        ]
      : [
        'Gefahrenbereich absperren, Rückzugsweg festlegen.',
        'Schwelle auslegen, Schalungsstützen mit befestigtem Unterzug aufstellen.',
        'Innenrohr bis unter das Bauteil ausfahren, Steckbügel einstecken, mit der Drehspindel spannen.',
        'Stützen mit Brettern und Verschwertungsklammern verschwerten.',
        'Stützenkopf/-fuß gegen Verrutschen sichern; Spannung regelmäßig prüfen.',
      ];

  const zeichnungen = [
    { titel: 'Seitenansicht – quer zu den Jochen', svg: zeichneJochSeite(e, nJ, e.breite / nJ, stempelLaenge, tw ? titanForm(tw.name) : undefined) },
    { titel: 'Vorderansicht – Joch', svg: zeichneJoch(e, feld.n, feld.a, stempelLaenge, tw ? titanForm(tw.name) : undefined) },
    { titel: 'Draufsicht – Lage der Joche', svg: zeichneGrundriss(e.laenge, e.breite, nJ, e.breite / nJ, feld.n, feld.a, bp, !!tw) },
  ];

  return {
    titel: einzel ? `Lotrechte Stütze (Einzelstütze) – ${istHolz ? 'Holz' : tw ? 'Spindelstütze TITAN HV' : 'Schalungsstütze'}` : istHolz ? 'Lotrechte Abstützung – Holzstützen / Schwelljoch' : tw ? 'Lotrechte Abstützung – Spindelstützen TITAN HV' : 'Lotrechte Abstützung – Schalungsstützen',
    kennwerte: [
      { name: 'Flächenlast g_k / q_k', wert: `${last(e.last.gk, 'kN/m²')} / ${last(e.last.qk, 'kN/m²')}` },
      { name: 'Bemessungslast 1,35 g_k + 1,5 q_k', wert: last(e.last.ed, 'kN/m²') },
      { name: 'Joche', wert: einzel ? 'Einzelstütze (1 Stempel mittig)' : `${nJ} × im Abstand ${m(e.jochabstand)}` },
      { name: 'Stützen je Joch', wert: `${feld.n} (Achsabstand ${m(feld.a)})` },
      { name: 'Stützen gesamt', wert: String(nGesamt) },
      { name: `${istHolz ? 'Stempel' : 'Stützen'}länge`, wert: m(stempelLaenge, 3) },
      ...(tw ? [{ name: 'Spindelstütze', wert: `${tw.name}, zulässig ${zahl(tw.zul, 1)} kN` }] : []),
      { name: 'Last je Stütze (Bemessung / Gebrauch)', wert: `${kN(feld.NdStuetze)} / ${kN(feld.NkStuetze)}` },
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
    werte: { stuetzenJeJoch: feld.n, joche: nJ, stuetzen: nGesamt, NdStuetze: feld.NdStuetze, NkStuetze: feld.NkStuetze },
    baugruppen: istHolz ? [{ name: 'Joch vormontiert: Unterzug mit Stempeln', anzahl: nJ, teile: [{ pos: 'U', anzahl: 1 }, { pos: 'S', anzahl: feld.n }] }] : [],
  };
}

function berechneEgs(e: LotrechtEingabe): Ergebnis {
  const hinweise: Hinweis[] = [];
  // Last je Stiel: EGS-Handbuch 2019 (20 kN) und Praxishandbuch S. 62 (ca. 25 kN) – maßgebend der kleinere Wert (Issue #11)
  const stielKn = Math.min(EGS_STIEL_KN, PRODUKT.egsStielKn);
  const turmKn = 4 * stielKn;
  const flaeche = (e.laenge / 1000) * (e.breite / 1000);
  const lastK = e.last.ek * flaeche; // kN
  const nx = Math.max(1, Math.ceil(e.laenge / e.jochabstand));
  const ny = Math.max(1, Math.ceil(e.breite / e.jochabstand));
  let nT = e.fest ? nx * ny : Math.max(nx * ny, Math.ceil(lastK / turmKn));
  let gx = nx;
  let gy = ny;
  while (gx * gy < nT) {
    if (e.laenge / gx >= e.breite / gy) gx++;
    else gy++;
  }
  nT = gx * gy;
  const jeTurm = (lastK / nT) * 1000; // N
  const holz = e.egsHolz ?? 0;
  const H = e.lichteHoehe - holz; // Systemhöhe ohne Unterleghölzer und Kantholz oben
  const regel = egsRegel(H);
  const modular = !regel && H > EGS_REGEL_MAX_MM;
  // über den Regelausführungen: Grundriss nach Praxishandbuch S. 51 (Höhe ≤ 3 × kürzeste Grundseite)
  const basis = regel ? 1000 : [1000, 2000, 3000].find((b) => H <= PRODUKT.schlankheitMax * b) ?? null;
  const nachweise: Nachweis[] = [
    { titel: `EGS-Turm (4 Stiele à ${zahl(stielKn, 0)} kN) – Gebrauchslast`, ed: jeTurm, rd: turmKn * 1000, einheit: 'N', art: 'HB', quelle: 'Ausbildungshandbuch EGS 2019, Deckenabstützung 200 cm / 300 cm / 400 cm (20 kN je Vertikalstiel; Praxishandbuch S. 62: ca. 25 kN – der kleinere Wert gilt)' },
    regel
      ? { titel: `Systemhöhe – ${regel.name}`, ed: H, rd: regel.max, einheit: 'mm', art: 'Geometrie', quelle: `Ausbildungshandbuch EGS 2019, Höhentabelle (${Math.round(regel.min / 10)}–${Math.round(regel.max / 10)} cm mit Gewindefußplatten ${regel.spindeln})` }
      : { titel: 'Systemhöhe – modulare Erweiterung', ed: H, rd: PRODUKT.egsMaxHoeheM * 1000, einheit: 'mm', art: 'Geometrie', quelle: 'Praxishandbuch S. 62 (bis 900 cm); Regelausführungen EGS 2019 nur bis 492 cm' },
  ];
  if (H < EGS_REGEL_MIN_MM) hinweise.push({ stufe: 'fehler', text: `Systemhöhe ${m(H)} (lichte Höhe ${m(e.lichteHoehe)} − Hölzer ${cm(holz)}) liegt unter der kleinsten Regelausführung (${m(EGS_REGEL_MIN_MM)}) – Holzstützen oder Schalungsstützen verwenden.` });
  if (modular) hinweise.push({ stufe: 'warnung', text: `Systemhöhe ${m(H)} über ${m(EGS_REGEL_MAX_MM)}: keine Regelausführung im EGS-Handbuch 2019 – modulare Erweiterung im 200-cm-Raster wie die Deckenabstützung 400 cm, Aufbau mit der befähigten Person EGS bzw. dem Baufachberater abstimmen. Stückzahlen sind Richtwerte.` });
  if (!regel && H >= EGS_REGEL_MIN_MM && !modular) hinweise.push({ stufe: 'fehler', text: 'Systemhöhe liegt in keinem Höhenbereich der Regelausführungen.' });
  if (!basis) hinweise.push({ stufe: 'fehler', text: 'Höhe/Breite > 3 auch bei 300 cm Turmbreite – Türme miteinander verbinden (Raumfachwerk) und Fachplanung hinzuziehen.' });
  if (regel?.ausleger) hinweise.push({ stufe: 'warnung', text: 'Deckenabstützung 300 cm / 400 cm mit vier Auslegern (Riegel 200) am Grundrahmen aufbauen. Die Ausleger dürfen erst nach Fertigstellung entfernt werden und sind vor dem Abbau wieder anzubauen (EGS 2019).' });
  if (regel) hinweise.push({ stufe: 'info', text: `Regelausführung ${regel.name}: Systemhöhe ${Math.round(regel.min / 10)}–${Math.round(regel.max / 10)} cm mit Gewindefußplatten ${regel.spindeln} cm (unten/oben), benötigt Bausatz ${regel.bausatz}. Fußplatten möglichst wenig ausspindeln, größere Höhenunterschiede mit Holz ausgleichen (EGS 2019).` });
  hinweise.push({ stufe: 'info', text: `Unter jede Fußplatte eine Holzbohle von mindestens ${cm(EGS_BOHLE_MIN_MM)} Dicke, zwischen Gerüst und Decke eine Bohle oder ein Kantholz (EGS 2019). Die Lastabtragung in den Untergrund ist gesondert zu beurteilen, z. B. durch den Baufachberater.` });
  if (e.untergrund === 'beton') hinweise.push({ stufe: 'warnung', text: 'Stützkräfte bis ins Fundament ableiten (Stützenstellung in den darunterliegenden Geschossen wiederholen, Handbuch S. 25).' });
  const turmB = basis ?? 3000;
  const stiele = Math.ceil(H / 2000);
  const mat: Position[] = regel
    ? [
        { pos: 'T', bezeichnung: `EGS-Stützturm 100 × 100 cm – ${regel.name}`, querschnitt: 'Regelausführung', laenge: Math.round(H), anzahl: nT, bemerkung: `Systemhöhe; Bausatz ${regel.bausatz}` },
        ...regel.teile.map(([b, n], i): Position => ({ pos: `E${i + 1}`, bezeichnung: b, querschnitt: 'EGS', laenge: 0, anzahl: n * nT, bemerkung: `${n} je Turm` })),
        { pos: 'KP', bezeichnung: 'Kopfplatte (statt oberer Gewindefußplatte, bei Bedarf)', querschnitt: 'EGS', laenge: 0, anzahl: 0 },
        { pos: 'U', bezeichnung: 'Kantholz/Bohle zwischen Gerüst und Decke', querschnitt: '12/12 cm', laenge: 1500, anzahl: nT * 2 },
        { pos: 'UB', bezeichnung: `Holzbohle unter den Fußplatten (Dicke ≥ ${cm(EGS_BOHLE_MIN_MM)})`, querschnitt: '–', laenge: 0, anzahl: 0, bemerkung: 'nach Bedarf, Fläche nach Untergrund' },
      ]
    : [
        { pos: 'T', bezeichnung: `EGS-Stützturm ${m(turmB, 0)} × ${m(turmB, 0)} (modulare Erweiterung)`, querschnitt: '4 Stiele', laenge: Math.round(H), anzahl: nT, bemerkung: 'Systemhöhe; keine Regelausführung' },
        { pos: 'St', bezeichnung: 'Vertikalstiel 200 cm (Richtwert)', querschnitt: '–', laenge: 2000, anzahl: nT * 4 * stiele },
        { pos: 'G', bezeichnung: 'Gewindefußplatte (unten und oben)', querschnitt: '–', laenge: 0, anzahl: nT * 8 },
        { pos: 'R', bezeichnung: 'Riegel (je Ebene alle 200 cm und an Fuß/Kopf)', querschnitt: '–', laenge: turmB, anzahl: nT * 4 * (stiele + 1) },
        { pos: 'D', bezeichnung: 'Vertikaldiagonale (je Turmseite und 200-cm-Feld)', querschnitt: '–', laenge: 0, anzahl: nT * 4 * stiele },
        { pos: 'U', bezeichnung: 'Kantholz/Bohle zwischen Gerüst und Decke', querschnitt: '12/12 cm', laenge: turmB + 500, anzahl: nT * 2 },
      ];
  const posVon = (name: string): string | undefined => mat.find((p) => p.bezeichnung.startsWith(name))?.pos;
  return {
    titel: 'Lotrechte Abstützung – EGS-Stütztürme',
    kennwerte: [
      { name: 'Abstützfläche', wert: `${zahl(flaeche, 1)} m²` },
      { name: 'Gebrauchslast gesamt', wert: last(lastK, 'kN', 1) },
      { name: 'Türme', wert: `${nT} (Raster ${gx} × ${gy})` },
      { name: 'Last je Turm', wert: kN(jeTurm) },
      { name: 'Systemhöhe (lichte Höhe − Hölzer)', wert: `${m(H)} = ${m(e.lichteHoehe)} − ${cm(holz)}` },
      { name: regel ? 'Regelausführung' : 'Turmgrundriss (H ≤ 3 × B)', wert: regel ? `${regel.name}, Gewindefußplatten ${regel.spindeln} cm` : `${m(turmB, 0)} × ${m(turmB, 0)}` },
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: [regel ? 'Systemteile, kein Zuschnitt. Stückzahlen nach der Materialliste der Regelausführung (EGS 2019).' : 'Systemteile, kein Zuschnitt. Stückzahlen von Stielen, Riegeln und Diagonalen sind Richtwerte für die modulare Erweiterung.'],
    bohrungen: [],
    montage: [
      'Grundrahmen aus Anfangsstücken, Gewindefußplatten und Riegeln auf Holzbohlen stellen und mit der Wasserwaage ausrichten.',
      ...(regel?.ausleger ? ['Ausleger (Riegel 200 mit Anfangsstück und kurzer Gewindefußplatte) an den Grundrahmen anbauen und ebenfalls unterlegen.'] : []),
      'Vertikalstiele aufstecken, Riegel je Ebene einbauen und mit Vertikaldiagonalen aussteifen – mindestens eine Diagonale gegenläufig, Riegel und Diagonalen an denselben Lochscheiben (Knotenpunkte).',
      ...(regel?.ausleger ? ['Arbeiten über 200 cm nur mit Absturzsicherung (Anschlagpunkt am Stiel, Bodenbeläge auf Ebene 200 cm).'] : []),
      'Rohrverbinder der oberen Stiele entfernen, Gewindefußplatten (oder Kopfplatten) von oben einstecken.',
      'Kantholz/Bohle zwischen Gewindefußplatten und Decke einlegen, gegen Herabfallen sichern und auf Spannung unter die Decke spindeln.',
      ...(regel?.ausleger ? ['Ausleger erst nach Fertigstellung entfernen; vor dem Abbau wieder anbauen.'] : []),
      'Kein Material werfen, nichts auf dem Gerüst ablegen.',
    ],
    werte: { tuerme: nT },
    zeichnungen: [
      { titel: 'Grundriss – Turmraster', svg: zeichneGrundriss(e.laenge, e.breite, gy, e.breite / gy, gx, gx > 1 ? (e.laenge - turmB) / (gx - 1) : 0, turmB) },
      { titel: 'Seitenansicht EGS-Turm', svg: zeichneEgsTurm(e.lichteHoehe, holz, H, regel ? 1000 : turmB, !!regel?.ausleger, false, posVon) },
      { titel: 'Vorderansicht EGS-Turm', svg: zeichneEgsTurm(e.lichteHoehe, holz, H, regel ? 1000 : turmB, !!regel?.ausleger, true, posVon) },
      { titel: 'Draufsicht EGS-Turm', svg: zeichneEgsTurmOben(regel ? 1000 : turmB, !!regel?.ausleger, posVon) },
    ],
  };
}

/** Geometrie eines EGS-Turms für die Skizzen (mm ab Gelände; Grundrahmen und Kopfspindel schematisch) */
function turmGeometrie(holz: number, H: number) {
  const unten = Math.min(holz, 60); // Bohle unten (schematisch höchstens 6 cm)
  const oben = Math.max(holz - unten, 0);
  const zA = unten + 400; // Lochscheibe Anfangsstück
  const yS = unten + H - 300; // Stielkopf (Kopfspindel schematisch 30 cm)
  const zTop = zA + Math.floor((yS - 100 - zA) / EGS_MASS.raster) * EGS_MASS.raster; // oberste Lochscheibe
  const ebenen: number[] = [zA];
  for (let z = zA + 2000; z < zTop - 300; z += 2000) ebenen.push(z);
  ebenen.push(zTop);
  return { unten, oben, zA, yS, ebenen };
}

/** Ansicht eines EGS-Turms mit gezeichneten Teilen; gespiegelt = Vorderansicht (Diagonalen gegenläufig) */
function zeichneEgsTurm(lichte: number, holz: number, H: number, B: number, ausleger: boolean, gespiegelt: boolean, pos: (n: string) => string | undefined): string {
  const s = new Skizze(1.0);
  const z = new EgsZeichner(s);
  const { unten, oben, zA, yS, ebenen } = turmGeometrie(holz, H);
  const xa = ausleger ? -2000 : 0;
  const xe = ausleger ? B + 2000 : B;
  s.boden(xa - 600, xe + 600, 0);
  s.rect(xa - 600, lichte, xe - xa + 1200, 200, FARBE.wand, FARBE.wandRand);
  s.text((xa + xe) / 2, lichte + 100, 'Decke', { groesse: 0.8 });
  if (oben > 0) s.rect(-150, unten + H, B + 300, oben, FARBE.holz2);
  const fuss = ausleger ? [xa, 0, B, xe] : [0, B];
  for (const x of fuss) {
    z.holz(x - 250, 0, 500, unten);
    z.gfp(x, unten, zA - 80);
    z.anfangsstueck(x, zA);
  }
  for (const x of [0, B]) {
    z.stiel(x, zA - 80 + EGS_MASS.anfangsstueck, yS, zA);
    z.gfpKopf(x, yS, unten + H);
  }
  ebenen.forEach((h) => z.riegel(0, B, h));
  for (let i = 0; i + 1 < ebenen.length; i++) {
    const links = (i % 2 === 0) !== gespiegelt;
    z.diagonale(links ? 0 : B, ebenen[i]!, links ? B : 0, ebenen[i + 1]!);
  }
  if (ausleger) {
    z.riegel(xa, 0, zA).riegel(B, xe, zA);
    z.diagonale(xa, zA, 0, zA + 2000).diagonale(xe, zA, B, zA + 2000);
    z.marke(xa / 2, zA, pos('Riegel 200'), xa / 2 - 300, zA - 450);
    z.marke(xa / 2, zA + 1000, pos('Vertikaldiagonale 200'), xa / 2 - 500, zA + 1300);
  }
  z.marke(B / 2, zA, pos('Riegel 100'), B / 2 + 250, zA + 450);
  if (ebenen.length > 1) z.marke(B / 2, (ebenen[0]! + ebenen[1]!) / 2, pos('Vertikaldiagonale 100'), B + 450, (ebenen[0]! + ebenen[1]!) / 2 + 300);
  z.marke(0, zA + 1250, pos('Vertikalstiel'), -450, zA + 1500);
  z.marke(B, zA - 40, pos('Anfangsstück'), B + 450, zA - 300);
  z.marke(B, unten + H - 120, pos('Gewindefußplatte'), B + 450, unten + H - 500);
  s.mass(xe, 0, xe, lichte, -700, `lichte Höhe ${m(lichte)}`);
  s.mass(xa, unten, xa, unten + H, 600, `System ${m(H)}`);
  s.mass(0, -150, B, -150, -300, m(B, 0));
  s.text(xe + 600, -800, EGS_VERMERK, { anker: 'end', groesse: 0.7 });
  return s.svg(0.06);
}

/** Draufsicht eines EGS-Turms: Stiele, Riegel, Ausleger (Lage schematisch), Bohlen */
function zeichneEgsTurmOben(B: number, ausleger: boolean, pos: (n: string) => string | undefined): string {
  const s = new Skizze(1.0);
  const z = new EgsZeichner(s);
  const ecken: [number, number][] = [[0, 0], [B, 0], [B, B], [0, B]];
  // Ausleger windmühlenartig je Seite (Lage schematisch, EGS 2019 nennt nur „4 Ausleger-Riegel 200“)
  const aus: [number, number, number, number][] = ausleger ? [[0, 0, -2000, 0], [B, 0, B, -2000], [B, B, B + 2000, B], [0, B, 0, B + 2000]] : [];
  for (const [x, y] of [...ecken, ...aus.map(([, , x, y]) => [x, y] as [number, number])]) z.holz(x - 200, y - 200, 400, 400);
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = ecken[i]!;
    const [x2, y2] = ecken[(i + 1) % 4]!;
    z.riegelOben(x1, y1, x2, y2);
  }
  for (const [x1, y1, x2, y2] of aus) z.riegelOben(x1, y1, x2, y2);
  for (const [x, y] of ecken) z.stielOben(x, y);
  for (const [, , x, y] of aus) z.stielOben(x, y);
  z.marke(B / 2, 0, pos('Riegel 100'), B / 2 + 200, -450);
  if (ausleger) {
    z.marke(-1000, 0, pos('Riegel 200'), -1000, 450);
    s.text(B / 2, -2600, 'Lage der Ausleger schematisch', { groesse: 0.75 });
  }
  const r = ausleger ? 2300 : 300;
  s.mass(0, B + r, B, B + r, 200, m(B, 0));
  s.mass(B + r, 0, B + r, B, -200, m(B, 0));
  if (ausleger) s.mass(-2000, -400, 0, -400, -200, m(2000, 0));
  s.text(ausleger ? B + 2300 : B + 500, ausleger ? -2900 : -700, EGS_VERMERK, { anker: 'end', groesse: 0.7 });
  return s.svg(0.06);
}

/** 4-stielige Türme aus Spindelstützen TITAN HV mit Alu-Aussteifungsrahmen (Issue #15) */
function berechneTitanTurm(e: LotrechtEingabe): Ergebnis {
  const ti = e.titan!;
  const hinweise: Hinweis[] = [];
  const H = e.lichteHoehe - ti.holz; // Auszugshöhe der Stiele
  const tw = titanTurm(H, ti.scheibe, ti.achsmass);
  if (!tw) return fehlerErgebnis('Lotrechte Abstützung – Türme TITAN HV', `Auszugshöhe ${m(H)} (lichte Höhe − Hölzer) liegt außerhalb der Turmtabelle (350–610 cm). Darunter Einzelstützen verwenden.`);
  const turmKn = 4 * tw.zul;
  const flaeche = (e.laenge / 1000) * (e.breite / 1000);
  const lastK = e.last.ek * flaeche; // kN
  // Türme der Breite a, lichter Abstand zwischen den Türmen höchstens der Joch-/Turmabstand
  const aT = ti.achsmass;
  const nx = Math.max(1, Math.ceil((e.laenge + e.jochabstand) / (aT + e.jochabstand) - 1e-9));
  const ny = Math.max(1, Math.ceil((e.breite + e.jochabstand) / (aT + e.jochabstand) - 1e-9));
  let nT = e.fest ? nx * ny : Math.max(nx * ny, Math.ceil(lastK / turmKn));
  let gx = nx;
  let gy = ny;
  while (gx * gy < nT) {
    if (e.laenge / gx >= e.breite / gy) gx++;
    else gy++;
  }
  nT = gx * gy;
  const jeStiel = (lastK / nT / 4) * 1000; // N
  const a = ti.achsmass;
  const nachweise: Nachweis[] = [
    { titel: `Turm TITAN HV – Last je Stiel (Gebrauchslast)`, ed: jeStiel, rd: tw.zul * 1000, einheit: 'N', art: 'HB', quelle: `${TITAN_QUELLE}, S. 13 (4-stieliger Turm, mind. ein Rahmen in der Höhe)`, detail: `${tw.detail}${ti.scheibe === 'iflon' ? '; Iflonscheibe: höchstens 40 kN' : ''}` },
  ];
  hinweise.push({ stufe: 'info', text: `Je Turmseite ein Alu-Aussteifungsrahmen (Rahmenhöhe ${cm(TITAN_RAHMEN_HOEHE)}); der Hersteller empfiehlt für bessere Stabilität zwei Rahmen in der Höhe. Stiele höchstens mit einem Stoß zusammensetzen.` });
  hinweise.push({ stufe: 'info', text: `Unter jede Fußplatte eine Bohle, zwischen Kopfplatten und Decke Kantholz/Bohle (zusammen ${cm(ti.holz)} von der lichten Höhe abgezogen). Lastabtragung in den Untergrund gesondert beurteilen.` });
  if (e.untergrund === 'beton') hinweise.push({ stufe: 'warnung', text: 'Stützkräfte bis ins Fundament ableiten (Stützenstellung in den darunterliegenden Geschossen wiederholen, Handbuch S. 25).' });
  const mat: Position[] = [
    { pos: 'T', bezeichnung: `${tw.name}`, querschnitt: '4 Stiele', laenge: Math.round(H), anzahl: nT, bemerkung: 'Auszugshöhe der Stiele' },
    ...tw.teile.map((t, i): Position => ({ pos: `S${i + 1}`, bezeichnung: t.name, querschnitt: 'TITAN', laenge: 0, anzahl: t.anzahl * nT, bemerkung: `${t.anzahl} je Turm` })),
    { pos: 'U', bezeichnung: 'Kantholz/Bohle zwischen Türmen und Decke', querschnitt: '12/12 cm', laenge: a + 500, anzahl: nT * 2 },
    { pos: 'UB', bezeichnung: 'Bohle unter den Fußplatten', querschnitt: '–', laenge: 0, anzahl: 0, bemerkung: 'nach Bedarf, Fläche nach Untergrund' },
  ];
  return {
    titel: 'Lotrechte Abstützung – Türme aus Spindelstützen TITAN HV',
    kennwerte: [
      { name: 'Abstützfläche', wert: `${zahl(flaeche, 1)} m²` },
      { name: 'Gebrauchslast gesamt', wert: last(lastK, 'kN', 1) },
      { name: 'Türme', wert: `${nT} (Raster ${gx} × ${gy})` },
      { name: 'Last je Stiel', wert: `${kN(jeStiel)} (zulässig ${zahl(tw.zul, 1)} kN)` },
      { name: 'Auszugshöhe (lichte Höhe − Hölzer)', wert: `${m(H)} = ${m(e.lichteHoehe)} − ${cm(ti.holz)}` },
      { name: 'Turmgrundriss (Achsmaß Rahmen)', wert: `${m(a)} × ${m(a)}` },
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: ['Systemteile, kein Zuschnitt.'],
    bohrungen: [],
    montage: [
      'Gefahrenbereich absperren, Rückzugsweg festlegen.',
      `Stiele am Boden zusammensetzen (${tw.detail.split(',')[0]}) und auf ${m(H, 3)} voreinstellen.`,
      'Je Turm vier Stiele mit vier Alu-Aussteifungsrahmen (je Seite einer) verbinden; Rahmen an der Stützennut befestigen.',
      'Türme auf Bohlen stellen, ausrichten, Kantholz/Bohle auflegen und mit der Wirbelmutter unter die Decke spindeln.',
      'Spannung regelmäßig prüfen und nachstellen.',
    ],
    werte: { tuerme: nT },
    zeichnungen: [
      { titel: 'Grundriss – Turmraster', svg: zeichneGrundriss(e.laenge, e.breite, gy, e.breite / gy, gx, gx > 1 ? (e.laenge - a) / (gx - 1) : 0, a) },
      { titel: 'Seitenansicht Turm TITAN HV', svg: zeichneTitanTurm(e.lichteHoehe, ti.holz, H, a, titanForm(tw.detail)) },
      { titel: 'Vorderansicht Turm TITAN HV', svg: zeichneTitanTurm(e.lichteHoehe, ti.holz, H, a, titanForm(tw.detail)) },
      { titel: 'Draufsicht Turm TITAN HV', svg: zeichneTitanTurmOben(a) },
    ],
  };
}

/** Ansicht eines TITAN-HV-Turms: zwei Stiele (Spindelstützen) und ein Alu-Aussteifungsrahmen auf halber Höhe */
function zeichneTitanTurm(lichte: number, holzD: number, H: number, a: number, form: TitanForm): string {
  const s = new Skizze(1.0);
  const unten = Math.min(holzD, 60);
  const oben = Math.max(holzD - unten, 0);
  erdreich(s, -900, a + 900, 0);
  betonRect(s, -900, lichte, a + 1800, 200);
  if (oben > 0) holz(s, -250, unten + H, a + 500, oben, true);
  for (const x of [0, a]) {
    holz(s, x - 250, 0, 500, unten);
    titanZeichnen(s, x, unten, unten + H, form);
  }
  const zR = unten + H / 2 - TITAN_RAHMEN_HOEHE / 2;
  const r = 60; // Rahmenrohr (schematisch)
  s.rect(45, zR, a - 90, r, '#e3e7ec', '#6b7280');
  s.rect(45, zR + TITAN_RAHMEN_HOEHE - r, a - 90, r, '#e3e7ec', '#6b7280');
  s.balken(60, zR + r, a / 2, zR + TITAN_RAHMEN_HOEHE - r, 35, '#e3e7ec');
  s.balken(a / 2, zR + TITAN_RAHMEN_HOEHE - r, a - 60, zR + r, 35, '#e3e7ec');
  beschriftung(s, a * 0.75, zR + TITAN_RAHMEN_HOEHE - r / 2, 'Alu-Aussteifungsrahmen (Höhe 84 cm)', a + 1300, zR + TITAN_RAHMEN_HOEHE + 300);
  beschriftung(s, a, unten + H * 0.25, 'Spindelstütze TITAN HV', a + 1300, unten + H * 0.25);
  s.mass(a + 500, 0, a + 500, lichte, -350, `lichte Höhe ${m(lichte)}`);
  s.mass(-500, unten, -500, unten + H, 350, `Auszugshöhe ${m(H)}`);
  s.mass(0, -150, a, -150, -300, `Achsmaß ${m(a)}`);
  s.text(a + 900, -850, TITAN_VERMERK, { anker: 'end', groesse: 0.65 });
  return s.svg(0.06);
}

function zeichneTitanTurmOben(a: number): string {
  const s = new Skizze(1.0);
  const ecken: [number, number][] = [[0, 0], [a, 0], [a, a], [0, a]];
  for (const [x, y] of ecken) holz(s, x - 200, y - 200, 400, 400);
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = ecken[i]!;
    const [x2, y2] = ecken[(i + 1) % 4]!;
    s.balken(x1, y1, x2, y2, 60, '#e3e7ec');
  }
  for (const [x, y] of ecken) titanOben(s, x, y);
  s.mass(0, a + 350, a, a + 350, 200, `Achsmaß ${m(a)}`);
  s.mass(a + 350, 0, a + 350, a, -200, `Achsmaß ${m(a)}`);
  s.text(a / 2, -550, 'je Seite ein Alu-Aussteifungsrahmen', { groesse: 0.7 });
  return s.svg(0.08);
}

function fehlerErgebnis(titel: string, text: string): Ergebnis {
  return { titel, kennwerte: [], nachweise: [], hinweise: [{ stufe: 'fehler', text }], material: [], zuschnitt: [], bohrungen: [], montage: [], zeichnungen: [] };
}

/** gemeinsame Teile der Jochansichten: Decke, Boden, Stütze (Holz, Schalungsstütze oder TITAN HV) */
function jochBasis(s: Skizze, e: LotrechtEingabe, x0: number, x1: number): void {
  const H = e.lichteHoehe;
  betonRect(s, x0, H, x1 - x0, 220);
  s.text((x0 + x1) / 2, H + 110, 'tragende Decke', { groesse: 0.8 });
  if (e.untergrund === 'beton') betonRect(s, x0, -200, x1 - x0, 200);
  else erdreich(s, x0, x1, 0);
}

function stuetzeZeichnen(s: Skizze, e: LotrechtEingabe, xm: number, breite: number, y0: number, ls: number, tform?: TitanForm): void {
  if (e.system === 'holz') {
    keilpaar(s, xm - breite / 2, e.schwelle.h, breite, Math.max(e.keilmass, 30));
    holz(s, xm - breite / 2, y0, breite, ls);
    lochband(s, xm - 20, y0 - 120, xm - 20, y0 + 220, 40);
    lochband(s, xm - 20, y0 + ls - 220, xm - 20, y0 + ls + 120, 40);
  } else if (e.system === 'titan') titanZeichnen(s, xm, y0, y0 + ls, tform ?? 'einzel');
  else {
    s.rect(xm - 30, y0, 60, ls * 0.55, '#cbd5e1', FARBE.stahl); // Außenrohr Schalungsstütze (schematisch)
    s.rect(xm - 22, y0 + ls * 0.55, 44, ls * 0.45, '#e2e8f0', FARBE.stahl); // Innenrohr
    s.rect(xm - 75, y0, 150, 10, '#7d8792', FARBE.stahl);
    s.rect(xm - 75, y0 + ls - 10, 150, 10, '#7d8792', FARBE.stahl);
    s.rect(xm - 45, y0 + ls * 0.55 - 40, 90, 40, '#b91c1c', FARBE.stahl); // Henkelmutter
  }
}

/** Vorderansicht eines Jochs: Unterzug, Stempel, Keilpaare, Lochband, Schwelle, gekreuzte Verschwertung */
function zeichneJoch(e: LotrechtEingabe, n: number, a: number, ls: number, tform?: TitanForm): string {
  const s = new Skizze();
  const L = e.laenge;
  const H = e.lichteHoehe;
  const bp = e.stempel.b;
  const holzSys = e.system === 'holz';
  jochBasis(s, e, -300, L + 300);
  holz(s, 0, 0, L, e.schwelle.h, true);
  const y0 = e.schwelle.h + (holzSys ? e.keilmass : 0);
  holz(s, 0, H - e.unterzug.h, L, e.unterzug.h, true);
  const xs = n === 1 ? [L / 2] : Array.from({ length: n }, (_, i) => i * a + bp / 2);
  for (const x of xs) stuetzeZeichnen(s, e, x, bp, y0, ls, tform);
  const yU = y0 + 150, yO = H - e.unterzug.h - 150;
  if (n >= 2 && e.system === 'titan') {
    s.balken(0, yU, L, yO, 48, '#d1d5db');
    s.balken(0, yO, L, yU, 48, '#d1d5db');
    beschriftung(s, L * 0.25, yU + (yO - yU) * 0.25, 'Aussteifung: Gerüstrohr Ø 48 mit Halbkupplungen', -700, H * 0.55);
  }
  if (n >= 2 && holzSys) {
    balken(s, 0, yU, L, yO, 45);
    balken(s, 0, yO, L, yU, 45);
    for (const x of xs) {
      const t = x / L;
      for (const yy of [yU + (yO - yU) * t, yO + (yU - yO) * t]) schrauben(s, [[x - 30, yy], [x, yy + 25], [x + 30, yy]]);
    }
    beschriftung(s, L * 0.25, yU + (yO - yU) * 0.25, 'Verschwertung (Bohle, je Kreuzung 3 Schrauben)', -700, H * 0.55);
  }
  const x1 = xs[n - 1]!;
  beschriftung(s, L / 2, H - e.unterzug.h / 2, 'Unterzug (hochkant)', L + 700, H - 150);
  beschriftung(s, x1, y0 + ls * 0.6, e.system === 'holz' ? 'Stempel' : e.system === 'titan' ? 'Spindelstütze TITAN HV' : 'Schalungsstütze', L + 700, y0 + ls * 0.6);
  if (holzSys) {
    beschriftung(s, x1 - 20, y0 + ls - 100, 'Lochband', L + 700, y0 + ls - 450);
    beschriftung(s, x1 + bp / 4, e.schwelle.h + e.keilmass / 2, 'Keilpaar', L + 700, e.schwelle.h + 350);
  }
  beschriftung(s, L / 2 + a / 2, e.schwelle.h / 2, 'Schwelle (liegend)', L + 700, -150);
  s.mass(-300, 0, -300, H, 350, `lichte Höhe ${m(H)}`);
  s.mass(L, y0, L, y0 + ls, -350, `${e.system === 'titan' ? 'Auszugshöhe' : 'Stempel'} ${m(ls, 3)}`);
  if (n >= 2) s.mass(xs[0]!, -250, xs[1]!, -250, -200, `a = ${m(a)}`);
  s.mass(0, -250, L, -250, -520, `${m(L)}`);
  if (e.system === 'titan') s.text(L + 300, -950, TITAN_VERMERK, { anker: 'end', groesse: 0.65 });
  return s.svg();
}

/** Seitenansicht quer zu den Jochen: Schwelle, Keil, Stempel und Unterzug im Querschnitt, Verschwertung zwischen den Jochen */
function zeichneJochSeite(e: LotrechtEingabe, nJ: number, eAbst: number, ls: number, tform?: TitanForm): string {
  const s = new Skizze();
  const B = e.breite;
  const H = e.lichteHoehe;
  const holzSys = e.system === 'holz';
  const bq = e.stempel.h; // Stempelmaß quer zum Joch
  jochBasis(s, e, -300, B + 300);
  const y0 = e.schwelle.h + (holzSys ? e.keilmass : 0);
  const mitten = Array.from({ length: nJ }, (_, j) => eAbst / 2 + j * eAbst);
  const yU = y0 + 150, yO = H - e.unterzug.h - 150;
  if (nJ >= 2 && (holzSys || e.system === 'titan'))
    for (let j = 0; j + 1 < nJ; j++) {
      const ya = mitten[j]!, yb = mitten[j + 1]!;
      if (holzSys) {
        balken(s, ya, yU, yb, yO, 45);
        balken(s, ya, yO, yb, yU, 45);
        schrauben(s, [[ya, yU + 20], [ya, yO - 20], [yb, yU + 20], [yb, yO - 20]]);
      } else {
        s.balken(ya, yU, yb, yO, 48, '#d1d5db');
        s.balken(ya, yO, yb, yU, 48, '#d1d5db');
      }
    }
  for (const y of mitten) {
    holz(s, y - e.schwelle.b / 2, 0, e.schwelle.b, e.schwelle.h, true);
    stuetzeZeichnen(s, e, y, bq, y0, ls, tform);
    holz(s, y - e.unterzug.b / 2, H - e.unterzug.h, e.unterzug.b, e.unterzug.h, true);
  }
  if (nJ >= 2 && (holzSys || e.system === 'titan')) beschriftung(s, (mitten[0]! + mitten[1]!) / 2, (yU + yO) / 2, holzSys ? 'Querverschwertung (Bohlen)' : 'Aussteifung (Gerüstrohr Ø 48)', B + 600, (yU + yO) / 2);
  beschriftung(s, mitten[0]!, H - e.unterzug.h / 2, 'Unterzug im Querschnitt', -600, H - 300);
  beschriftung(s, mitten[0]!, e.schwelle.h / 2, 'Schwelle im Querschnitt', -600, 400);
  s.mass(-300, 0, -300, H, 350, `lichte Höhe ${m(H)}`);
  if (nJ >= 2) s.mass(mitten[0]!, -250, mitten[1]!, -250, -200, `e = ${m(eAbst)}`);
  s.mass(0, -250, B, -250, -520, m(B));
  return s.svg();
}

function zeichneGrundriss(L: number, B: number, nJ: number, eAbst: number, n: number, a: number, bp: number, titan = false): string {
  const s = new Skizze();
  s.poly([[0, 0], [L, 0], [L, B], [0, B]], 'rgba(0,51,153,.06)', FARBE.mass, 1, 'stroke-dasharray="6 4"');
  for (let j = 0; j < nJ; j++) {
    const y = eAbst / 2 + j * eAbst;
    s.rect(0, y - 60, L, 120, FARBE.holz2);
    for (let i = 0; i < n; i++) {
      const xm = n === 1 ? L / 2 : i * a + bp / 2;
      if (titan) titanOben(s, xm, y);
      else s.rect(xm - bp / 2, y - bp / 2, bp, bp, FARBE.holz);
    }
  }
  s.mass(0, 0, L, 0, -300, m(L));
  s.mass(0, 0, 0, B, 300, m(B));
  if (nJ >= 2) s.mass(L, eAbst / 2, L, eAbst * 1.5, -300, `e = ${m(eAbst)}`);
  return s.svg();
}
