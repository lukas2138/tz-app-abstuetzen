// Verbindet Formularwerte mit dem Rechenkern.
import { rechteck, rund } from './bemessung/ec5';
import { berechneKreuzstapel } from './bemessung/kreuzstapel';
import { deckenlast, type CpId, type Flaechenlast } from './bemessung/lasten';
import { berechneLotrecht, type LotrechtSystem } from './bemessung/lotrecht';
import { GAMMA_G, GAMMA_Q, type HolzId, type Kled, type Nkl, type NutzlastId } from './bemessung/material';
import { berechneSchraeg } from './bemessung/schraeg';
import type { TitanAusfuehrung, TitanScheibe, TitanSpindel } from './bemessung/titanhv';
import { berechneSpreize } from './bemessung/spreize';
import { berechneStrebe } from './bemessung/strebe';
import { berechneEgsWand, type EgsWandVariante } from './bemessung/egswand';
import { berechnePkw } from './bemessung/pkw';
import { berechneOeffnung, type Sturz } from './bemessung/oeffnung';
import { kN, last as lastT, zahl, type Ergebnis, type Kennwert } from './bemessung/typen';
import { groessteLast } from './bemessung/tragfaehigkeit';
import type { ArtId, Wert } from './formular';

const z = (w: Record<string, Wert>, k: string): number => {
  const v = Number(w[k]);
  return Number.isFinite(v) ? v : 0;
};
const s = (w: Record<string, Wert>, k: string): string => String(w[k]);
const mm = (w: Record<string, Wert>, k: string): number => z(w, k) * 10; // Längen und Höhen in cm (Issue #21) → mm
const cmmm = (w: Record<string, Wert>, k: string): number => z(w, k) * 10; // cm → mm

function holzAngaben(w: Record<string, Wert>): { holz: HolzId; nkl: Nkl; kled: Kled } {
  return { holz: s(w, 'holz') as HolzId, nkl: Number(w.nkl) as Nkl, kled: s(w, 'kled') as Kled };
}

export function lastAus(w: Record<string, Wert>): Flaechenlast {
  const schichten = [] as { name: string; dickeCm: number; wichte: number }[];
  if (w.deckenart === 'stb') schichten.push({ name: 'Stahlbetondecke', dickeCm: z(w, 'dicke'), wichte: 25 });
  // Eigenlast in kN/m² als 1-m-Schicht mit „Wichte“ = Flächenlast
  else schichten.push({ name: 'Deckeneigenlast', dickeCm: 100, wichte: z(w, 'eigenlast') });
  if (z(w, 'aufbau') > 0) schichten.push({ name: 'Fußbodenaufbau', dickeCm: z(w, 'aufbau'), wichte: 25 });
  const l = deckenlast({
    schichten,
    anzahlDecken: z(w, 'anzahlDecken'),
    schuttHoeheCm: z(w, 'schutt'),
    schuttWichte: z(w, 'schuttWichte'),
    nutzlast: s(w, 'nutzlast') as NutzlastId,
    zusatzG: z(w, 'zusatzG'),
  });
  l.aufschluesselung = l.aufschluesselung.map((a) => (a.name.startsWith('Deckeneigenlast') ? { ...a, name: 'Deckeneigenlast (Eingabe)' } : a));
  return l;
}

export interface Tragfaehigkeit {
  /** Tragfähigkeit ermittelt (false: schon ohne Last nicht nachweisbar) */
  ok: boolean;
  /** Kurztext, z. B. „q ≤ 12,3 kN/m²“ */
  text: string;
  kennwerte: Kennwert[];
}

export interface Rechnung {
  ergebnis: Ergebnis;
  last?: Flaechenlast;
  /** nur bei „Last unbekannt – Tragfähigkeit ermitteln“ (Issue #4) */
  tragfaehigkeit?: Tragfaehigkeit;
}

/** Flächen- oder Einzellast, vollständig als veränderliche Last (Tragfähigkeit) */
const nurQ = (q: number): Flaechenlast => ({ gk: 0, qk: q, ek: q, ed: GAMMA_Q * q, aufschluesselung: [{ name: 'Last unbekannt – als veränderliche Last angesetzt', wert: q }] });

export function rechne(art: ArtId, w: Record<string, Wert>): Rechnung {
  const h = holzAngaben(w);
  const nachbeben = w.nachbeben === true;
  const tf = w.modus === 'tragfaehigkeit';
  const fest = Math.round(z(w, 'fest'));

  if (art === 'decke') {
    const ein = (last: Flaechenlast): Ergebnis => {
      const rundholz = w.system === 'holz' && w.stempelForm === 'rund';
      return berechneLotrecht({
        system: s(w, 'system') as LotrechtSystem,
        lichteHoehe: mm(w, 'lichteHoehe'),
        laenge: mm(w, 'laenge'),
        breite: mm(w, 'breite'),
        jochabstand: mm(w, 'jochabstand'),
        last,
        ...h,
        stempel: rundholz ? rund(cmmm(w, 'stempelB')) : rechteck(cmmm(w, 'stempelB'), cmmm(w, 'stempelH')),
        unterzug: { b: cmmm(w, 'unterzugB'), h: cmmm(w, 'unterzugH') },
        schwelle: { b: cmmm(w, 'schwelleB'), h: cmmm(w, 'schwelleH') },
        keilmass: z(w, 'keilmass'),
        untergrund: s(w, 'untergrund') as 'beton' | 'boden',
        bodenSigmaRd: z(w, 'sigma'),
        nachbeben,
        schalungZul: z(w, 'schalungZul'),
        einzel: w.einzel === true,
        egsHolz: cmmm(w, 'egsHolz'),
        titan: { ausf: s(w, 'titanAusf') as TitanAusfuehrung, spindel: s(w, 'titanSpindel') as TitanSpindel, scheibe: s(w, 'titanScheibe') as TitanScheibe, achsmass: Number(w.titanRahmen) || 1250, holz: cmmm(w, 'titanHolz') },
        fest: tf ? (w.system === 'egs' || (w.system === 'titan' && w.titanAusf === 'turm') ? 1 : Math.max(2, fest)) : undefined,
      });
    };
    if (!tf) {
      const last = lastAus(w);
      return { ergebnis: ein(last), last };
    }
    const flaeche = (z(w, 'laenge') / 100) * (z(w, 'breite') / 100); // m²
    return grenze((q) => ein(nurQ(q)), 1, (q) => ({
      text: `q ≤ ${lastT(q, 'kN/m²', 2, true)}`,
      kennwerte: [
        { name: 'aufnehmbare Flächenlast (Gebrauchslast g + q)', wert: lastT(q, 'kN/m²', 2, true) },
        { name: 'entspricht auf der Abstützfläche', wert: `${lastT(q * flaeche, 'kN', 1, true)} auf ${zahl(flaeche, 2)} m²` },
      ],
    }), (q) => nurQ(q));
  }

  if (art === 'kreuz') {
    const ue = Math.max(cmmm(w, 'kB'), 100);
    const nMax = Math.max(2, Math.min(10, Math.floor((mm(w, 'holzLaenge') - 2 * ue) / Math.max(cmmm(w, 'kB'), 1))));
    const ein = (gk: number, qk: number): Ergebnis =>
      berechneKreuzstapel({
        gk, qk, ...h,
        b: cmmm(w, 'kB'), h: cmmm(w, 'kH'),
        holzLaenge: mm(w, 'holzLaenge'),
        hoehe: mm(w, 'hoehe'),
        untergrund: s(w, 'untergrund') as 'beton' | 'boden',
        bodenSigmaRd: z(w, 'sigma'),
        nFest: w.stapelArt === 'palette' ? (tf ? 1 : 0) : tf && Number(w.nFest) < 2 ? nMax : Number(w.nFest),
        art: w.stapelArt === 'palette' ? 'palette' : 'kantholz',
        sonderform: !!w.sonderform,
        ueberblattet: !!w.ueberblattet,
      });
    if (!tf) {
      const last = lastAus(w);
      const flaecheL = w.lastart === 'flaeche';
      const gk = flaecheL ? last.gk * z(w, 'einzug') : z(w, 'gk');
      const qk = flaecheL ? last.qk * z(w, 'einzug') : z(w, 'qk');
      const ergebnis = ein(gk, qk);
      if (flaecheL) ergebnis.kennwerte.unshift({ name: 'Einzugsfläche × Flächenlast', wert: `${zahl(z(w, 'einzug'))} m² × (${zahl(last.gk)} + ${zahl(last.qk)}) kN/m² = ${lastT(gk + qk, 'kN', 1)}` });
      return { ergebnis, last: flaecheL ? last : undefined };
    }
    return grenze((F) => ein(0, F), 10, (F) => ({
      text: `F ≤ ${lastT(F, 'kN', 1, true)}`,
      kennwerte: [{ name: 'aufnehmbare Last auf den Stapel (Gebrauchslast)', wert: lastT(F, 'kN', 1, true) }],
    }));
  }

  const wand = {
    hoehe: mm(w, 'wandHoehe'),
    dicke: cmmm(w, 'wandDicke'),
    wichte: z(w, 'wichte'),
    auslenkung: cmmm(w, 'auslenkung'),
    mindestProzent: nachbeben ? 10 : 2,
    windzone: Number(w.windzone) as 1 | 2 | 3 | 4,
    gebaeudehoeheM: z(w, 'gebaeudehoehe') / 100,
    cp: s(w, 'cp') as CpId,
  };

  if (art === 'wand' && (w.wandSystem === 'egs42' || w.wandSystem === 'egs21')) {
    const ein = (momentK?: number): Ergebnis =>
      berechneEgsWand({
        wand,
        breite: mm(w, 'wandBreite'),
        variante: s(w, 'wandSystem') as EgsWandVariante,
        abstand: cmmm(w, 'egsAbstand'),
        aufgleiten: w.egsAufgleiten === 'verbindung' ? 'verbindung' : 'ballast',
        momentK,
      });
    if (!tf) return { ergebnis: ein() };
    return grenze(ein, 1, (M) => ({
      text: `M ≤ ${lastT(M, 'kNm/m', 2, true)}`,
      kennwerte: [{ name: 'aufnehmbares Kippmoment je m Wand (Gebrauchslast)', wert: lastT(M, 'kNm/m', 2, true) }],
    }));
  }

  if (art === 'oeffnung') {
    return {
      ergebnis: berechneOeffnung({
        art: w.oeArt === 'tuer' ? 'tuer' : 'fenster',
        breite: mm(w, 'oeBreite'),
        hoehe: mm(w, 'oeHoehe'),
        tiefe: cmmm(w, 'oeTiefe'),
        sturz: (w.sturz as Sturz) || 'bogen',
        holz: { b: cmmm(w, 'oeHolzB'), h: cmmm(w, 'oeHolzH') },
        rahmen: Math.max(1, Math.round(z(w, 'oeRahmen'))),
        keilmass: cmmm(w, 'oeKeil'),
      }),
    };
  }

  if (art === 'pkw') {
    const ein = (F: number): Ergebnis => berechnePkw({ last: F, stiel: Number(w.pkwStiel) || 1500, gurte: Number(w.pkwGurte) || 2, fest: tf ? Math.max(1, Math.round(z(w, 'festPkw'))) : undefined });
    if (!tf) return { ergebnis: ein(z(w, 'pkwLast')) };
    return grenze(ein, 1, (F) => ({
      text: `F ≤ ${lastT(F, 'kN', 1, true)}`,
      kennwerte: [{ name: 'aufnehmbare Last aller Schnellabstützungen (Gebrauchslast)', wert: lastT(F, 'kN', 1, true) }],
    }));
  }

  if (art === 'wand') {
    const ein = (momentD?: number): Ergebnis =>
      berechneStrebe({
        wand,
        breite: mm(w, 'wandBreite'),
        anschluss: [mm(w, 'h1'), mm(w, 'h2'), mm(w, 'h3')],
        winkel: z(w, 'winkel'),
        ...h,
        strebe: { b: cmmm(w, 'strebeB'), h: cmmm(w, 'strebeH') },
        streich: { b: cmmm(w, 'streichB'), t: cmmm(w, 'streichT') },
        treib: { b: cmmm(w, 'treibB'), h: cmmm(w, 'treibH') },
        fuss: w.fussArt === 'erde' ? 'erde' : 'treiblade',
        widerlager: { b: cmmm(w, 'widerB'), h: cmmm(w, 'widerH'), l: mm(w, 'widerL') },
        bolzenD: Number(w.bolzen),
        bodenSigmaRd: z(w, 'sigma'),
        bockAbstandMax: mm(w, 'bockAbstand'),
        bockFest: tf ? Math.max(1, Math.round(z(w, 'festBoecke'))) : undefined,
        momentD,
      });
    if (!tf) return { ergebnis: ein() };
    return grenze(ein, 1, (mD, e) => {
      const hk = (e.werte?.sumHd ?? 0) / GAMMA_Q;
      const streben = Object.keys(e.werte ?? {}).filter((k) => /^Hd\d$/.test(k)).sort();
      return {
        text: `H ≤ ${kN(hk, 1, true)} je Bock`,
        kennwerte: [
          { name: 'aufnehmbare Horizontalkraft je Bock (Gebrauchslast)', wert: kN(hk, 1, true) },
          ...(streben.length > 1 ? streben.map((k) => ({ name: `davon Strebe ${k.slice(2)}`, wert: kN((e.werte?.[k] ?? 0) / GAMMA_Q, 1, true) })) : []),
          { name: 'aufnehmbares Kippmoment je m Wand (Gebrauchslast)', wert: lastT(mD / GAMMA_Q, 'kNm/m', 2, true) },
        ],
      };
    });
  }

  if (art === 'spreize') {
    const ein = (momentD?: number): Ergebnis =>
      berechneSpreize({
        wand,
        abstand: mm(w, 'abstand'),
        breite: mm(w, 'wandBreite'),
        hoehe: mm(w, 'hoehe'),
        bauform: s(w, 'bauform') as 'spreize' | 'verstaerkt' | 'sprengwerk',
        gestossen: !!w.gestossen,
        versatz: mm(w, 'versatz'),
        winkel: z(w, 'winkel'),
        achsabstand: mm(w, 'achsabstand'),
        ...h,
        spreiz: { b: cmmm(w, 'spreizB'), h: cmmm(w, 'spreizH') },
        strebe: { b: cmmm(w, 'strebeB'), h: cmmm(w, 'strebeH') },
        streich: { b: cmmm(w, 'streichB'), t: cmmm(w, 'streichT') },
        bolzenD: Number(w.bolzen),
        verschwertet: w.verschwertet === true,
        anzahlFest: tf ? Math.max(1, Math.round(z(w, 'festAnzahl'))) : undefined,
        momentD,
      });
    if (!tf) return { ergebnis: ein() };
    return grenze(ein, 1, (mD, e) => {
      const hk = (e.werte?.Hges ?? 0) / GAMMA_Q;
      return {
        text: `H ≤ ${kN(hk, 1, true)} je Spreize`,
        kennwerte: [
          { name: 'aufnehmbare Horizontalkraft je Spreize (Gebrauchslast)', wert: kN(hk, 1, true) },
          { name: 'aufnehmbares Kippmoment je m Wand (Gebrauchslast)', wert: lastT(mD / GAMMA_Q, 'kNm/m', 2, true) },
        ],
      };
    });
  }

  const ein = (last: Flaechenlast): Ergebnis =>
    berechneSchraeg({
      methode: s(w, 'methode') as 'lotrecht' | 'rechtwinklig',
      neigung: z(w, 'neigung'),
      hoeheUnten: mm(w, 'hoeheUnten'),
      laenge: mm(w, 'laenge'),
      breite: mm(w, 'breite'),
      reihenabstand: mm(w, 'reihenabstand'),
      last,
      ...h,
      stempel: { b: cmmm(w, 'stempelB'), h: cmmm(w, 'stempelH') },
      streich: { b: cmmm(w, 'streichB'), h: cmmm(w, 'streichH') },
      schwelle: { b: cmmm(w, 'schwelleB'), h: cmmm(w, 'schwelleH') },
      keilmass: z(w, 'keilmass'),
      bolzenD: Number(w.bolzen),
      nachbeben,
      ...(w.methode === 'lotrecht' && w.stempelSystem === 'titan' ? { titan: { spindel: s(w, 'titanSpindel') as TitanSpindel, scheibe: s(w, 'titanScheibe') as TitanScheibe } } : {}),
      fest: tf ? Math.max(2, fest) : undefined,
    });
  if (!tf) {
    const last = lastAus(w);
    return { ergebnis: ein(last), last };
  }
  return grenze((q) => ein(nurQ(q)), 1, (q) => ({
    text: `q ≤ ${lastT(q, 'kN/m²', 2, true)} Plattenfläche`,
    kennwerte: [{ name: 'aufnehmbare Last je m² Plattenfläche (Gebrauchslast)', wert: lastT(q, 'kN/m²', 2, true) }],
  }), (q) => nurQ(q));
}

/** Grenzlastsuche und Aufbereitung des Ergebnisses bei der größten aufnehmbaren Last */
function grenze(
  f: (x: number) => Ergebnis,
  start: number,
  beschreibung: (x: number, e: Ergebnis) => { text: string; kennwerte: Kennwert[] },
  lastBei?: (x: number) => Flaechenlast,
): Rechnung {
  const g = groessteLast(f, start);
  if (!g) {
    const ergebnis = f(start * 1e-6);
    ergebnis.titel = `${ergebnis.titel} – nicht nachweisbar`;
    ergebnis.hinweise.unshift({ stufe: 'fehler', text: 'Mit diesem Aufbau ist auch eine sehr kleine Last nicht nachweisbar. Die Meldungen unten nennen die Ursache (z. B. Handbuch-Mindestmaße, Geometrie).' });
    return { ergebnis, tragfaehigkeit: { ok: false, text: 'nicht nachweisbar', kennwerte: [] } };
  }
  const b = beschreibung(g.wert, g.ergebnis);
  const e = g.ergebnis;
  e.titel = `${e.titel} – Tragfähigkeit ${b.text}`;
  e.kennwerte.unshift(...b.kennwerte);
  e.hinweise.unshift({ stufe: 'info', text: 'Tragfähigkeit bei unbekannter Last: Alle Nachweise und Pläne gelten für die angegebene größte Last (Ausnutzung des maßgebenden Nachweises 100 %). Die Last ist vollständig als veränderliche Last angesetzt (γ_Q = 1,5), Eigengewicht der Abstützung wie bei der Bemessung.' });
  return { ergebnis: e, last: lastBei?.(g.wert), tragfaehigkeit: { ok: true, text: b.text, kennwerte: b.kennwerte } };
}

export const GAMMA = { G: GAMMA_G, Q: GAMMA_Q };
