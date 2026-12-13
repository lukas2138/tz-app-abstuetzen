// Verbindet Formularwerte mit dem Rechenkern.
import { rechteck, rund } from './bemessung/ec5';
import { berechneKreuzstapel } from './bemessung/kreuzstapel';
import { deckenlast, type CpId, type Flaechenlast } from './bemessung/lasten';
import { berechneLotrecht, type LotrechtSystem } from './bemessung/lotrecht';
import { GAMMA_G, GAMMA_Q, type HolzId, type Kled, type Nkl, type NutzlastId } from './bemessung/material';
import { berechneSchraeg } from './bemessung/schraeg';
import { berechneSpreize } from './bemessung/spreize';
import { berechneStrebe } from './bemessung/strebe';
import type { Ergebnis } from './bemessung/typen';
import type { ArtId, Wert } from './formular';

const z = (w: Record<string, Wert>, k: string): number => {
  const v = Number(w[k]);
  return Number.isFinite(v) ? v : 0;
};
const s = (w: Record<string, Wert>, k: string): string => String(w[k]);
const mm = (w: Record<string, Wert>, k: string): number => z(w, k) * 1000; // m → mm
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

export function rechne(art: ArtId, w: Record<string, Wert>): { ergebnis: Ergebnis; last?: Flaechenlast } {
  const h = holzAngaben(w);
  const nachbeben = w.nachbeben === true;
  if (art === 'decke') {
    const last = lastAus(w);
    const rundholz = w.system === 'holz' && w.stempelForm === 'rund';
    const ergebnis = berechneLotrecht({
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
    });
    return { ergebnis, last };
  }
  if (art === 'kreuz') {
    const last = lastAus(w);
    const flaeche = w.lastart === 'flaeche';
    const gk = flaeche ? last.gk * z(w, 'einzug') : z(w, 'gk');
    const qk = flaeche ? last.qk * z(w, 'einzug') : z(w, 'qk');
    const ergebnis = berechneKreuzstapel({
      gk, qk, ...h,
      b: cmmm(w, 'kB'), h: cmmm(w, 'kH'),
      holzLaenge: mm(w, 'holzLaenge'),
      hoehe: mm(w, 'hoehe'),
      untergrund: s(w, 'untergrund') as 'beton' | 'boden',
      bodenSigmaRd: z(w, 'sigma'),
      nFest: Number(w.nFest),
    });
    if (flaeche) ergebnis.kennwerte.unshift({ name: 'Einzugsfläche × Flächenlast', wert: `${z(w, 'einzug')} m² × (${last.gk.toFixed(2)} + ${last.qk.toFixed(2)}) kN/m²` });
    return { ergebnis, last: flaeche ? last : undefined };
  }
  const wand = {
    hoehe: mm(w, 'wandHoehe'),
    dicke: cmmm(w, 'wandDicke'),
    wichte: z(w, 'wichte'),
    auslenkung: cmmm(w, 'auslenkung'),
    mindestProzent: nachbeben ? 10 : 2,
    windzone: Number(w.windzone) as 1 | 2 | 3 | 4,
    gebaeudehoeheM: z(w, 'gebaeudehoehe'),
    cp: s(w, 'cp') as CpId,
  };
  if (art === 'wand') {
    return {
      ergebnis: berechneStrebe({
        wand,
        breite: mm(w, 'wandBreite'),
        anschluss: [mm(w, 'h1'), mm(w, 'h2'), mm(w, 'h3')],
        winkel: z(w, 'winkel'),
        ...h,
        strebe: { b: cmmm(w, 'strebeB'), h: cmmm(w, 'strebeH') },
        streich: { b: cmmm(w, 'streichB'), t: cmmm(w, 'streichT') },
        treib: { b: cmmm(w, 'treibB'), h: cmmm(w, 'treibH') },
        bolzenD: Number(w.bolzen),
        bodenSigmaRd: z(w, 'sigma'),
        bockAbstandMax: mm(w, 'bockAbstand'),
      }),
    };
  }
  if (art === 'spreize') {
    return {
      ergebnis: berechneSpreize({
        wand,
        abstand: mm(w, 'abstand'),
        breite: mm(w, 'wandBreite'),
        hoehe: mm(w, 'hoehe'),
        bauform: s(w, 'bauform') as 'spreize' | 'sprengwerk',
        versatz: mm(w, 'versatz'),
        winkel: z(w, 'winkel'),
        achsabstand: mm(w, 'achsabstand'),
        ...h,
        spreiz: { b: cmmm(w, 'spreizB'), h: cmmm(w, 'spreizH') },
        strebe: { b: cmmm(w, 'strebeB'), h: cmmm(w, 'strebeH') },
        streich: { b: cmmm(w, 'streichB'), t: cmmm(w, 'streichT') },
        bolzenD: Number(w.bolzen),
        verschwertet: w.verschwertet === true,
      }),
    };
  }
  const last = lastAus(w);
  return {
    ergebnis: berechneSchraeg({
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
    }),
    last,
  };
}

export const GAMMA = { G: GAMMA_G, Q: GAMMA_Q };
