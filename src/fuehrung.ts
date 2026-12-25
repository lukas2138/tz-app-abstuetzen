// Varianten, Planstände und Ausführungsstand (Issues #4 und #6). Reine Datenlogik – Bildschirm und PDF nutzen sie gemeinsam.
import { ausnutzung, gesamtOk, zahl, type Position } from './bemessung/typen';
import type { HolzId, Nkl } from './bemessung/material';
import { FORMULARE, type ArtId, type Wert } from './formular';
import { holzbedarf } from './darstellung';
import { gewichte } from './gewicht';
import type { Rechnung } from './rechnen';

// ---------- Varianten und Planstände ----------
export interface Variante {
  id: string;
  name: string;
  art: ArtId;
  /** ISO-Zeitpunkt */
  erstellt: string;
  werte: Record<string, Wert>;
  einsatz: string;
  /** festgeschriebener Planstand (nicht nur Variante) */
  planstand: boolean;
}

/** Wert eines Feldes, wie er im Formular steht */
export function feldText(art: ArtId, id: string, v: Wert | undefined): string {
  const f = FORMULARE[art].flatMap((g) => g.felder).find((x) => x.id === id);
  if (v === undefined) return '–';
  if (!f) return String(v);
  if (f.typ === 'check') return v === true ? 'ja' : 'nein';
  if (f.typ === 'auswahl') return f.optionen?.find(([k]) => k === String(v))?.[1] ?? String(v);
  const n = Number(v);
  return `${Number.isFinite(n) ? n.toLocaleString('de-DE', { maximumFractionDigits: 3 }) : String(v)}${f.einheit ? ' ' + f.einheit : ''}`;
}

export interface Aenderung {
  feld: string;
  alt: string;
  neu: string;
}

/** geänderte, in mindestens einem der beiden Stände sichtbare Eingaben */
export function aenderungen(art: ArtId, alt: Record<string, Wert>, neu: Record<string, Wert>): Aenderung[] {
  const aus: Aenderung[] = [];
  for (const g of FORMULARE[art]) {
    const gruppeSichtbar = (w: Record<string, Wert>): boolean => !g.wenn || g.wenn(w);
    for (const f of g.felder) {
      const sichtbar = (w: Record<string, Wert>): boolean => gruppeSichtbar(w) && (!f.wenn || f.wenn(w));
      if (!sichtbar(alt) && !sichtbar(neu)) continue;
      if (String(alt[f.id]) === String(neu[f.id])) continue;
      if (aus.some((a) => a.feld === f.label)) continue;
      aus.push({ feld: f.label, alt: feldText(art, f.id, alt[f.id]), neu: feldText(art, f.id, neu[f.id]) });
    }
  }
  return aus;
}

/** Vergleichswerte einer Rechnung (Zeilen des Variantenvergleichs) */
export function kennzahlen(r: Rechnung, w: Record<string, Wert>): Map<string, string> {
  const e = r.ergebnis;
  const z = new Map<string, string>();
  const eta = Math.max(0, ...e.nachweise.filter((n) => n.art !== 'Geometrie').map(ausnutzung));
  z.set('Ergebnis', r.tragfaehigkeit ? (r.tragfaehigkeit.ok ? `Tragfähigkeit ${r.tragfaehigkeit.text}` : '✖ nicht nachweisbar') : gesamtOk(e) ? '✔ nachgewiesen' : '✖ nicht nachgewiesen');
  z.set('höchste Ausnutzung', Number.isFinite(eta) ? `${Math.round(eta * 100)} %` : '∞');
  const holz = holzbedarf(e.material);
  z.set('Holzbedarf', holz.length ? `${zahl(holz.reduce((s, h) => s + h.vol, 0), 3)} m³` : '–');
  const g = gewichte(e, String(w.holz) as HolzId, Number(w.nkl) as Nkl);
  z.set('Gewicht Holz + Stahl', g.summe > 0 ? `${zahl(g.summe, 0)} kg` : '–');
  const stueck = (f: (p: Position) => boolean): number => e.material.filter(f).reduce((s, p) => s + Math.max(0, p.anzahl), 0);
  z.set('Hölzer (Stück)', String(stueck((p) => /\/.* cm$/.test(p.querschnitt) && p.laenge > 0)));
  z.set('Bolzen/Gewindestangen (Stück)', String(stueck((p) => /^M\d+$/.test(p.querschnitt))));
  for (const k of e.kennwerte) if (!z.has(k.name)) z.set(k.name, k.wert);
  return z;
}

// ---------- Einsatzführung / Ausführung ----------
export type Status = 'offen' | 'arbeit' | 'erledigt';
export const STATUS_TEXT: Record<Status, string> = { offen: 'offen', arbeit: 'in Arbeit', erledigt: 'erledigt' };

export interface Einheit {
  id: string;
  name: string;
  /** Stärke im taktischen Format, z. B. „0/1/8/9“ */
  staerke: string;
}

export interface Ausfuehrung {
  /** je Montageschritt (Schlüssel = Text des Schritts) */
  schritte: Record<string, { status: Status; gruppe: string; bem: string }>;
  /** je Materialposition (Schlüssel = Pos.) */
  material: Record<string, { bereit: boolean; gruppe: string }>;
  /** Hinweise für die Ablösung */
  abloesung: string;
  /** Zuschnittkarten: Bauteil zugeschnitten und gebohrt (Schlüssel = Pos., Issue #9) */
  zuschnitt?: Record<string, boolean>;
}

export const leereAusfuehrung = (): Ausfuehrung => ({ schritte: {}, material: {}, abloesung: '', zuschnitt: {} });

export interface Stand {
  gesamt: number;
  erledigt: number;
  inArbeit: number;
  /** offene und laufende Schritte mit Gruppe */
  offen: string[];
  /** noch nicht bereitgestelltes Material */
  materialFehlt: string[];
  /** wurde überhaupt etwas erfasst? */
  erfasst: boolean;
}

export function ausfuehrungsstand(montage: string[], material: Position[], a: Ausfuehrung, gruppen: Einheit[]): Stand {
  const gname = (id: string): string => gruppen.find((g) => g.id === id)?.name ?? '';
  let erledigt = 0;
  let inArbeit = 0;
  const offen: string[] = [];
  montage.forEach((t, i) => {
    const s = a.schritte[t];
    const st = s?.status ?? 'offen';
    if (st === 'erledigt') erledigt++;
    else {
      if (st === 'arbeit') inArbeit++;
      const g = s?.gruppe ? gname(s.gruppe) : '';
      offen.push(`${i + 1}. ${t}${st === 'arbeit' ? ' (in Arbeit)' : ''}${g ? ` – ${g}` : ''}${s?.bem ? ` – ${s.bem}` : ''}`);
    }
  });
  const materialFehlt = material.filter((p) => !a.material[p.pos]?.bereit).map((p) => `${p.pos} ${p.bezeichnung}${p.anzahl > 0 ? ` (${p.anzahl} Stk.)` : ''}`);
  const erfasst =
    montage.some((t) => a.schritte[t] && (a.schritte[t]!.status !== 'offen' || a.schritte[t]!.gruppe || a.schritte[t]!.bem)) ||
    Object.values(a.material).some((m) => m.bereit || m.gruppe) ||
    !!a.abloesung.trim() ||
    Object.values(a.zuschnitt ?? {}).some(Boolean) ||
    gruppen.length > 0;
  return { gesamt: montage.length, erledigt, inArbeit, offen, materialFehlt, erfasst };
}

/** Eckdaten für das Einsatztagebuch (optional im JSON „tz-abstuetzung“) */
export interface AusfuehrungEckdaten {
  erledigt: number;
  gesamt: number;
  inArbeit: number;
  offen: string[];
  materialFehlt: string[];
  gruppen: string[];
  abloesung: string;
  planstand: string;
}
