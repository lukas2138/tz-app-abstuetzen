// Zuschnittkarten je Bauteil (Issue #9) – gemeinsam für Bildschirm und PDF.
// Inhalt: dieselben Werte wie Zuschnitt und Bohrungen der Bemessung (Ergebnis.teile), dazu Rohlänge aus dem Schnittplan.
// Holzpositionen ohne eigenen Eintrag erhalten eine einfache Karte (Länge, Querschnitt, Anzahl, Bemerkung).

import { cm, type Ergebnis, type Teilkarte } from './bemessung/typen';
import { FARBE, Skizze } from './bemessung/zeichnung';
import { holzQuerschnitt } from './gewicht';
import type { Schnittplan } from './schnitt';

export interface Karte extends Teilkarte {
  bezeichnung: string;
  querschnitt: string;
  anzahl: number;
  /** Herkunft der Rohhölzer laut Schnittplan */
  rohlaenge: string;
  svg: string;
}

const m = (mm: number, st = 2): string => `${(mm / 1000).toLocaleString('de-DE', { minimumFractionDigits: st, maximumFractionDigits: st })} m`;

/** Herkunft der Rohhölzer einer Position, z. B. „4 × aus 6,00 m (Lager)“ */
export function rohlaenge(pos: string, plaene: Schnittplan[]): string {
  const z = new Map<string, number>();
  let fehlt = 0;
  for (const p of plaene) {
    for (const s of p.stangen) {
      const n = s.schnitte.filter((x) => x.pos === pos).length;
      if (!n) continue;
      const k = `aus ${m(s.rohlaenge)} (${s.quelle === 'lager' ? 'Lager' : 'Bestellung'})`;
      z.set(k, (z.get(k) ?? 0) + n);
    }
    fehlt += p.zuLang.filter((x) => x.pos === pos).length;
  }
  const teile = [...z].map(([k, n]) => `${n} × ${k}`);
  if (fehlt) teile.push(`${fehlt} × fehlt (kein ausreichend langes Holz)`);
  return teile.join(', ');
}

/** Bohrungen mit gleichem Abstand bis 15 cm zu Gruppen zusammenfassen (für die Beschriftung der Skizze) */
export function bohrgruppen(xs: number[]): { x: number; n: number; a: number }[] {
  const s = [...xs].sort((a, b) => a - b);
  const g: { x: number; n: number; a: number }[] = [];
  for (const x of s) {
    const l = g[g.length - 1];
    if (l) {
      const ende = l.x + (l.n - 1) * l.a;
      const a = x - ende;
      if (a > 0 && a <= 150 && (l.n === 1 || Math.abs(a - l.a) < 1)) {
        l.a = l.n === 1 ? a : l.a;
        l.n++;
        continue;
      }
    }
    g.push({ x, n: 1, a: 0 });
  }
  return g;
}

/** maßstäbliche Skizze einer Zuschnittkarte */
export function kartenSkizze(t: Teilkarte): string {
  const L = t.laenge;
  // kurze Teile werden fast quadratisch gezeichnet – dort größere Schrift, damit sie lesbar bleibt
  const schrift = L < 1000 ? 1.5 : L < 2500 ? 1.0 : 0.7;
  const s = new Skizze(schrift);
  const hh = t.hoehe / 2;
  const off = Math.max(L * 0.05, t.hoehe * 0.45, 60);
  s.poly(t.umriss ?? [[0, -hh], [L, -hh], [L, hh], [0, hh]], FARBE.holz);
  s.linie(-off * 0.4, 0, L + off * 0.4, 0, FARBE.mass, 0.6, '10 8');
  for (const x of t.anrisse ?? []) s.linie(x, -hh - off * 0.3, x, hh + off * 0.3, FARBE.warn, 1, '6 4');
  for (const b of t.bohrungen ?? []) s.kreis(b.x, 0, Math.max(b.d / 2, Math.min(hh * 0.35, L * 0.012)), FARBE.bolzen);
  // Beschriftung der Bohrungen bzw. Anrisse: Maß ab linkem Ende, Gruppen als „+ n × a“
  const marken = t.bohrungen?.length ? bohrgruppen(t.bohrungen.map((b) => b.x)) : (t.anrisse ?? []).map((x) => ({ x, n: 1, a: 0 }));
  // Schriftgröße wie in Skizze.svg(): 2,2 % der größeren Kante × Schriftfaktor × 0,8 – für den Platzbedarf der Texte
  const fs = 0.022 * (L + 2 * off) * 1.1 * schrift * 0.8;
  const breite = (t: string): number => t.length * 0.58 * fs;
  for (const g of marken) {
    const txt = `${m(g.x)}${g.n > 1 ? ` + ${g.n - 1} × ${cm(g.a)}` : ''}`;
    s.punkt(g.x, hh + off * 0.6 + breite(txt));
    s.linie(g.x, hh, g.x, hh + off * 0.5, FARBE.mass, 0.6);
    s.text(g.x, hh + off * 0.6, `${m(g.x)}${g.n > 1 ? ` + ${g.n - 1} × ${cm(g.a)}` : ''}`, { farbe: FARBE.mass, drehung: 90, anker: 'start', groesse: 0.8 });
  }
  let unten = -hh;
  for (const k of t.kanten ?? []) {
    if (k.y > 0 && marken.length) continue; // oben ist für die Bohrungen reserviert
    s.mass(k.x1, k.y, k.x2, k.y, k.y > 0 ? off * 0.8 : -off * 0.8, k.text);
    if (k.y < 0) unten = -hh - off * 0.8;
  }
  s.mass(0, unten, L, unten, -off * (unten < -hh ? 1.0 : 0.9), t.laengeText ?? `Länge ${m(L)}`);
  for (const w of t.winkel ?? []) s.text(w.x + (w.anker === 'end' ? -1 : 1) * off * 0.25, w.y + (w.y >= 0 ? off * 0.2 : -off * 0.5), w.text, { farbe: FARBE.warn, fett: true, anker: w.anker ?? 'start' });
  if (t.links) s.text(-off * 0.5, 0, t.links, { anker: 'end', fett: true, groesse: 0.8 }).punkt(-off * 0.5 - breite(t.links), 0);
  if (t.rechts) s.text(L + off * 0.5, 0, t.rechts, { anker: 'start', fett: true, groesse: 0.8 }).punkt(L + off * 0.5 + breite(t.rechts), 0);
  return s.svg(0.03);
}

/** Zuschnittkarten aller Holzpositionen der Materialliste (Reihenfolge wie dort) */
export function zuschnittkarten(e: Ergebnis, plaene: Schnittplan[]): Karte[] {
  const aus: Karte[] = [];
  const gesehen = new Set<string>();
  for (const p of e.material) {
    const q = holzQuerschnitt(p.querschnitt);
    if (p.laenge <= 0 || !q || p.anzahl <= 0 || gesehen.has(p.pos)) continue;
    gesehen.add(p.pos);
    const t: Teilkarte = e.teile?.find((x) => x.pos === p.pos) ?? { pos: p.pos, laenge: p.laenge, hoehe: q[1], angaben: [{ name: 'Länge', wert: m(p.laenge, p.laenge % 10 ? 3 : 2) }] };
    const angaben = [...t.angaben];
    if (p.bemerkung && !e.teile?.some((x) => x.pos === p.pos)) angaben.push({ name: 'Bemerkung', wert: p.bemerkung });
    aus.push({ ...t, angaben, bezeichnung: p.bezeichnung, querschnitt: p.querschnitt, anzahl: p.anzahl, rohlaenge: rohlaenge(p.pos, plaene), svg: kartenSkizze(t) });
  }
  return aus;
}
