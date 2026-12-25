// Tabellen für Gewichte, Vormontage, Schnittplan und Ausführungsstand – dieselben Zeilen für Bildschirm und PDF
// (Issues #5 und #6).
import { zahl, type Ergebnis } from './bemessung/typen';
import type { HolzId, Nkl } from './bemessung/material';
import { baugruppenGewichte, gewichte, schwerstesTeil, type Gewichte } from './gewicht';
import { zuschnittkarten, type Karte } from './zuschnittkarten';
import { egsAbgleich, type EgsLagerteil } from './csvlager';
import { schnittplaene, schnittZusammenfassung, type Lagereinstellungen, type Lagerholz } from './schnitt';
import { STATUS_TEXT, ausfuehrungsstand, type Aenderung, type Ausfuehrung, type AusfuehrungEckdaten, type Einheit, type Stand } from './fuehrung';

export interface Tabelle {
  titel: string;
  spalten: { titel: string; b: number; rechts?: boolean }[];
  zeilen: string[][];
  hinweis?: string;
}

const kg = (x: number | null | undefined): string => (x == null ? '–' : `${zahl(x, x < 10 ? 1 : 0)} kg`);
const m = (mm: number): string => `${zahl(mm / 10, 1).replace(/,0$/, '')} cm`;

export interface Zusatz {
  gewichte: Gewichte;
  /** Gewicht je Materialposition: Einzel / gesamt */
  gewichtSpalten: [string, string][];
  vormontage: Tabelle | null;
  schnitt: Tabelle[];
  schnittText: string[];
  /** Zuschnittkarten je Bauteil (Issue #9) */
  karten: Karte[];
  /** EGS-Teile: Bedarf gegen Bestand im EGS-Lager (Issue #19); null ohne EGS-Teile oder bei leerem Lager */
  egs: Tabelle | null;
}

export function zusatzBerechnen(e: Ergebnis, holz: HolzId, nkl: Nkl, lager: Lagerholz[], ein: Lagereinstellungen, egsLager: EgsLagerteil[] = []): Zusatz {
  const g = gewichte(e, holz, nkl);
  const gewichtSpalten = g.positionen.map((p) => [kg(p.einzel), kg(p.gesamt)] as [string, string]);
  const bg = baugruppenGewichte(e, g, ein.tragelast);
  const schwer = schwerstesTeil(e, g);
  const zeilen = bg.map((b) => [
    b.name,
    String(b.anzahl),
    `${kg(b.gewicht)}${b.unvollstaendig ? ' + Kleinteile' : ''}`,
    b.traeger ? String(b.traeger) : '–',
    b.schlingeDirekt ? `${b.schlingeDirekt.farbe} (${zahl(b.schlingeDirekt.tragfaehigkeit, 0)} kg)` : 'über 10 t',
    b.schlingeSchnuer ? `${b.schlingeSchnuer.farbe} (${zahl(b.schlingeSchnuer.tragfaehigkeit * 0.8, 0)} kg)` : 'über 8 t',
  ]);
  const vormontage: Tabelle | null = zeilen.length || schwer
    ? {
        titel: 'Vormontage und Anschlagmittel',
        spalten: [
          { titel: 'Baugruppe', b: 0.32 },
          { titel: 'Anzahl', b: 0.08, rechts: true },
          { titel: 'Gewicht je Stück', b: 0.16, rechts: true },
          { titel: `Träger (je ${zahl(ein.tragelast, 0)} kg)`, b: 0.12, rechts: true },
          { titel: 'Rundschlinge direkt', b: 0.16 },
          { titel: 'Rundschlinge Schnürgang', b: 0.16 },
        ],
        zeilen,
        hinweis: `${schwer ? `Schwerstes Einzelteil: ${schwer.bezeichnung} mit ${kg(schwer.gewicht)}. ` : ''}Gewichte mit ${zahl(g.dichte, 0)} kg/m³ für Holz${nkl === 3 ? ' (nasses Holz, Handbuch 10 kN/m³)' : ' (mittlere Rohdichte nach DIN EN 338/EN 14080)'} und 7850 kg/m³ für Stahl; ohne Muttern, Keile, Lochband, Schrauben und Systemteile${g.nichtErfasst.length ? ` (${g.nichtErfasst.join(', ')})` : ''}. Rundschlinge nach DIN EN 1492-2 (Kennfarbe = Tragfähigkeit bei direktem Anschlagen, Schnürgang × 0,8). Die Traglast je Einsatzkraft ist ein Einstellwert, kein Normwert.`,
      }
    : null;
  const plaene = schnittplaene(e.material, lager, ein);
  const schnitt: Tabelle[] = plaene.map((p) => ({
    titel: `Schnittplan ${p.querschnitt}`,
    spalten: [
      { titel: 'Hölzer', b: 0.1, rechts: true },
      { titel: 'Herkunft', b: 0.14 },
      { titel: 'Rohlänge', b: 0.12, rechts: true },
      { titel: 'Zuschnitte je Holz (Pos. Länge)', b: 0.5 },
      { titel: 'Rest je Holz', b: 0.14, rechts: true },
    ],
    zeilen: [
      // gleiche Schnittbilder zusammenfassen
      ...(() => {
        const gruppen = new Map<string, { n: number; z: string[] }>();
        for (const s of p.stangen) {
          const z = [s.quelle === 'lager' ? 'Lager' : 'Bestellung', m(s.rohlaenge), s.schnitte.map((x) => `${x.pos} ${m(x.laenge)}`).join(' · '), m(s.rest)];
          const k = z.join('|');
          const g = gruppen.get(k);
          if (g) g.n++;
          else gruppen.set(k, { n: 1, z });
        }
        return [...gruppen.values()].map((g) => [`${g.n} ×`, ...g.z]);
      })(),
      ...p.zuLang.map((t) => ['–', 'fehlt', '–', `${t.pos} ${m(t.laenge)} – kein passendes Holz (Lager/Bestelllänge zu kurz)`, '–']),
    ],
    hinweis: (() => {
      const z = schnittZusammenfassung(p);
      const liste = (mp: Map<number, number>): string => [...mp.entries()].sort((a, b) => a[0] - b[0]).map(([l, n]) => `${n} × ${m(l)}`).join(', ');
      const roh = p.stangen.reduce((s, x) => s + x.rohlaenge, 0);
      return [
        `Bedarf ${zahl(p.bedarf / 10, 0)} cm`,
        z.lager.size ? `aus dem Lager: ${liste(z.lager)}` : '',
        z.bestellung.size ? `zu bestellen: ${liste(z.bestellung)}` : '',
        p.zuLang.length ? `${p.zuLang.length} Zuschnitt(e) ohne passendes Holz` : '',
        roh > 0 ? `Verschnitt ${zahl(p.verschnitt / 10, 0)} cm (${Math.round((p.verschnitt / roh) * 100)} %)` : '',
      ].filter(Boolean).join(' · ');
    })(),
  }));
  const schnittText = [
    `Schnittfuge ${zahl(ein.fuge, 0)} mm je Schnitt. ${lager.length ? 'Zuerst Hölzer aus dem Holzlager, dann ' : 'Holzlager leer – '}${ein.bestelllaengen.length ? `Bestelllängen ${ein.bestelllaengen.map((x) => zahl(x * 100, 0)).join(' / ')} cm` : 'keine Bestelllängen eingestellt'}.`,
  ];
  const ab = egsAbgleich(e.material, egsLager);
  const egs: Tabelle | null = ab
    ? {
        titel: 'EGS-Lager: Bedarf und Bestand',
        spalten: [
          { titel: 'Pos.', b: 0.12 },
          { titel: 'Teil', b: 0.46 },
          { titel: 'Bedarf', b: 0.14, rechts: true },
          { titel: 'Bestand', b: 0.14, rechts: true },
          { titel: 'fehlt', b: 0.14, rechts: true },
        ],
        zeilen: ab.zeilen.map((z) => [z.pos, z.teil, String(z.bedarf), String(z.bestand), z.fehlt ? String(z.fehlt) : '–']),
        hinweis: ab.fehltSumme
          ? `${ab.fehltSumme === 1 ? 'Es fehlt 1 Teil' : `Es fehlen ${ab.fehltSumme} Teile`} – nachfordern oder aus einem anderen Lager beschaffen. Gleiche Teile verschiedener Positionen sind zusammengefasst.`
          : 'Alle EGS-Teile sind im EGS-Lager vorhanden. Gleiche Teile verschiedener Positionen sind zusammengefasst.',
      }
    : null;
  return { gewichte: g, gewichtSpalten, vormontage, schnitt, schnittText, karten: zuschnittkarten(e, plaene), egs };
}

// ---------- Ausführungsstand ----------
export interface AusfuehrungDaten {
  stand: Stand;
  gruppen: Einheit[];
  schritte: Tabelle;
  material: Tabelle;
  abloesung: string;
  planstand: string;
  aenderungen: Aenderung[];
}

export function ausfuehrungDaten(e: Ergebnis, a: Ausfuehrung, gruppen: Einheit[], planstand: string, aend: Aenderung[]): AusfuehrungDaten {
  const stand = ausfuehrungsstand(e.montage, e.material, a, gruppen);
  const gname = (id: string): string => gruppen.find((g) => g.id === id)?.name ?? '';
  return {
    stand,
    gruppen,
    schritte: {
      titel: 'Montageschritte',
      spalten: [{ titel: 'Nr.', b: 0.06 }, { titel: 'Schritt', b: 0.5 }, { titel: 'Gruppe', b: 0.14 }, { titel: 'Status', b: 0.12 }, { titel: 'Bemerkung', b: 0.18 }],
      zeilen: e.montage.map((t, i) => {
        const s = a.schritte[t];
        return [String(i + 1), t, s?.gruppe ? gname(s.gruppe) : '', STATUS_TEXT[s?.status ?? 'offen'], s?.bem ?? ''];
      }),
    },
    material: {
      titel: 'Materialbereitstellung',
      spalten: [{ titel: 'Pos.', b: 0.08 }, { titel: 'Bauteil', b: 0.5 }, { titel: 'Stück', b: 0.1, rechts: true }, { titel: 'bereit', b: 0.12 }, { titel: 'Gruppe', b: 0.2 }],
      zeilen: e.material.map((p) => [p.pos, p.bezeichnung, p.anzahl > 0 ? String(p.anzahl) : 'n. B.', a.material[p.pos]?.bereit ? 'ja' : 'nein', a.material[p.pos]?.gruppe ? gname(a.material[p.pos]!.gruppe) : '']),
    },
    abloesung: a.abloesung,
    planstand,
    aenderungen: aend,
  };
}

export function ausfuehrungEckdaten(d: AusfuehrungDaten): AusfuehrungEckdaten {
  return {
    erledigt: d.stand.erledigt,
    gesamt: d.stand.gesamt,
    inArbeit: d.stand.inArbeit,
    offen: d.stand.offen,
    materialFehlt: d.stand.materialFehlt,
    gruppen: d.gruppen.map((g) => (g.staerke ? `${g.name} (${g.staerke})` : g.name)),
    abloesung: d.abloesung.trim(),
    planstand: d.planstand,
  };
}

export const standText = (s: Stand): string => `${s.erledigt} von ${s.gesamt} Montageschritten erledigt${s.inArbeit ? `, ${s.inArbeit} in Arbeit` : ''}`;
