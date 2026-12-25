// Holzlager und Schnittplan (Issue #5).
// Die benötigten Zuschnitte (Materialliste, Holzpositionen mit Länge) werden je Querschnitt auf die Hölzer im Lager
// verteilt; reicht das Lager nicht, auf die eingestellten Bestelllängen. Verfahren: „Best Fit Decreasing“ –
// längste Zuschnitte zuerst, jeweils in das Holz mit dem kleinsten passenden Rest, sonst ein neues, möglichst kurzes Holz.
// Je Schnitt wird die Schnittfuge abgezogen. Das Verfahren ist eine bewährte Näherung, nicht das mathematische Optimum.
import type { Position } from './bemessung/typen';
import { holzQuerschnitt } from './gewicht';

export interface Lagerholz {
  id: string;
  /** Querschnitt in cm (b/h, Reihenfolge egal) */
  b: number;
  h: number;
  /** Länge in m */
  laenge: number;
  anzahl: number;
  bemerkung: string;
}

export interface Lagereinstellungen {
  /** Schnittfuge je Schnitt in mm */
  fuge: number;
  /** Bestelllängen in m (z. B. Lieferprogramm des Händlers); leer = keine Bestellung vorschlagen */
  bestelllaengen: number[];
  /** zumutbare Traglast je Einsatzkraft in kg (Einstellwert) */
  tragelast: number;
}

export const STANDARD_EINSTELLUNGEN: Lagereinstellungen = { fuge: 4, bestelllaengen: [], tragelast: 25 };

/** einheitliche Schreibweise eines Querschnitts, kleinere Kante zuerst: „12/14 cm“ */
export function qsSchluessel(bCm: number, hCm: number): string {
  const f = (x: number): string => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  return `${f(Math.min(bCm, hCm))}/${f(Math.max(bCm, hCm))} cm`;
}

export interface Zuschnitt {
  pos: string;
  laenge: number; // mm
}
export interface Stange {
  quelle: 'lager' | 'bestellung';
  /** Länge des Rohholzes in mm */
  rohlaenge: number;
  schnitte: Zuschnitt[];
  rest: number;
  lagerId?: string;
}
export interface Schnittplan {
  querschnitt: string;
  stangen: Stange[];
  /** länger als jedes verfügbare Holz → Stoß oder Sonderlänge nötig */
  zuLang: Zuschnitt[];
  bedarf: number; // mm Summe der Zuschnitte
  verschnitt: number; // mm Summe der Reste der verwendeten Hölzer
}

export function schnittplaene(material: Position[], lager: Lagerholz[], ein: Lagereinstellungen): Schnittplan[] {
  const gruppen = new Map<string, Zuschnitt[]>();
  for (const p of material) {
    const q = holzQuerschnitt(p.querschnitt);
    if (!q || p.laenge <= 0 || p.anzahl <= 0) continue;
    const k = qsSchluessel(q[0] / 10, q[1] / 10);
    const liste = gruppen.get(k) ?? [];
    for (let i = 0; i < p.anzahl; i++) liste.push({ pos: p.pos, laenge: Math.ceil(p.laenge) });
    gruppen.set(k, liste);
  }
  const fuge = Math.max(0, ein.fuge);
  const plaene: Schnittplan[] = [];
  for (const [k, teile] of gruppen) {
    // verfügbares Lager dieses Querschnitts (Kopie der Stückzahlen)
    const vorrat = lager
      .filter((l) => qsSchluessel(l.b, l.h) === k && l.anzahl > 0 && l.laenge > 0)
      .map((l) => ({ id: l.id, laenge: Math.round(l.laenge * 1000), rest: Math.floor(l.anzahl) }))
      .sort((a, b) => a.laenge - b.laenge);
    const bestell = [...new Set(ein.bestelllaengen.filter((x) => x > 0).map((x) => Math.round(x * 1000)))].sort((a, b) => a - b);
    const stangen: Stange[] = [];
    const zuLang: Zuschnitt[] = [];
    for (const t of [...teile].sort((a, b) => b.laenge - a.laenge)) {
      const bedarf = t.laenge + fuge;
      // bestehendes Holz mit kleinstem passenden Rest (letzter Zuschnitt darf ohne Fuge passen)
      let wahl: Stange | null = null;
      for (const s of stangen) if ((s.rest >= bedarf || s.rest >= t.laenge) && (!wahl || s.rest < wahl.rest)) wahl = s;
      if (!wahl) {
        const l = vorrat.find((v) => v.rest > 0 && v.laenge >= t.laenge);
        if (l) {
          l.rest--;
          wahl = { quelle: 'lager', rohlaenge: l.laenge, schnitte: [], rest: l.laenge, lagerId: l.id };
        } else {
          const b = bestell.find((x) => x >= t.laenge);
          if (b !== undefined) wahl = { quelle: 'bestellung', rohlaenge: b, schnitte: [], rest: b };
        }
        if (wahl) stangen.push(wahl);
      }
      if (!wahl) {
        zuLang.push(t);
        continue;
      }
      wahl.schnitte.push(t);
      wahl.rest = Math.max(0, wahl.rest - bedarf);
    }
    plaene.push({
      querschnitt: k,
      stangen,
      zuLang,
      bedarf: teile.reduce((s, t) => s + t.laenge, 0),
      verschnitt: stangen.reduce((s, x) => s + x.rest, 0),
    });
  }
  return plaene.sort((a, b) => a.querschnitt.localeCompare(b.querschnitt, 'de', { numeric: true }));
}

/** Zusammenfassung: verwendete Lagerhölzer und Bestellung je Länge */
export function schnittZusammenfassung(p: Schnittplan): { lager: Map<number, number>; bestellung: Map<number, number> } {
  const lager = new Map<number, number>();
  const bestellung = new Map<number, number>();
  for (const s of p.stangen) {
    const m = s.quelle === 'lager' ? lager : bestellung;
    m.set(s.rohlaenge, (m.get(s.rohlaenge) ?? 0) + 1);
  }
  return { lager, bestellung };
}
