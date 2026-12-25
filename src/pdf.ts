// Montageplan als PDF (A4 hoch) für die Übergabe an das Einsatztagebuch – Inhalt wie am Bildschirm.
// Die Eckdaten werden als Datei „tz-abstuetzung.json“ eingebettet (siehe pdfdaten.ts); das ETB liest sie daraus.
// Ist die Abstützung nicht nachgewiesen, steht das auf jeder Seite.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { ausnutzung, gesamtOk, zahl, type Ergebnis } from './bemessung/typen';
import type { Flaechenlast } from './bemessung/lasten';
import { HAFTUNG, NACHWEIS_ERKLAERUNG, VERSCHNITT, fmtWert, holzbedarf, lastZeilen } from './darstellung';
import { PDF_DATEN_ABSTUETZUNG, datenEinbetten } from './pdfdaten';
import { ausfuehrungEckdaten, standText, type AusfuehrungDaten, type Tabelle, type Zusatz } from './zusatz';

export interface Skizzenbild {
  titel: string;
  png: Uint8Array;
}
export interface Plan {
  einsatzstelle: string;
  art: string;
  ergebnis: Ergebnis;
  last?: Flaechenlast;
  erstellt: Date;
  skizzen: Skizzenbild[];
  /** Gewichte, Vormontage, Schnittplan (Issue #5) */
  zusatz?: Zusatz;
  /** Ausführungsstand (Issue #6) */
  ausfuehrung?: AusfuehrungDaten;
  /** Skizzen der Zuschnittkarten als PNG je Pos. (Issue #9) */
  kartenBilder?: Record<string, Uint8Array>;
  /** Pos. der Bauteile, die als zugeschnitten und gebohrt abgehakt sind */
  zugeschnitten?: string[];
}

const B = 595.28;
const H = 841.89;
const RAND = 40;
const BREITE = B - 2 * RAND;
const UNTEN = 46;
const SCHWARZ = rgb(0.07, 0.09, 0.15);
const GRAU = rgb(0.36, 0.39, 0.45);
const LINIE = rgb(0.75, 0.77, 0.82);
const ROT = rgb(0.8, 0, 0);
const GRUEN = rgb(0.08, 0.5, 0.24);

/** Zeichen, die die PDF-Standardschrift nicht kennt – ausgeschrieben, damit Formelzeichen lesbar bleiben */
const ERSATZ: Record<string, string> = {
  'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'λ': 'lambda', 'σ': 'sigma', 'τ': 'tau', 'φ': 'phi', 'Σ': 'Summe ', '≤': '<=', '≥': '>=', '−': '-', '≙': '=', '→': '->', '\t': ' ', '∞': 'unendlich',
};
export function bereinigen(text: string, zeichen: Set<number>): string {
  let aus = '';
  for (const z of text.normalize('NFC')) {
    const cp = z.codePointAt(0) ?? 63;
    aus += zeichen.has(cp) ? z : (ERSATZ[z] ?? (cp < 32 ? ' ' : '?'));
  }
  return aus;
}

/** Eckdaten für das Einsatztagebuch */
export function eckdaten(p: Plan): string {
  const e = p.ergebnis;
  const eta = Math.max(0, ...e.nachweise.filter((n) => n.art !== 'Geometrie').map(ausnutzung));
  const texte = (stufe: string): string[] => e.hinweise.filter((h) => h.stufe === stufe).map((h) => h.text);
  return JSON.stringify({
    format: 'tz-abstuetzung',
    version: 1,
    erstellt: p.erstellt.toISOString(),
    einsatzstelle: p.einsatzstelle,
    art: p.art,
    titel: e.titel,
    ok: gesamtOk(e),
    ausnutzung: Number.isFinite(eta) ? Math.round(eta * 100) : null,
    kennwerte: e.kennwerte,
    fehler: texte('fehler'),
    warnungen: texte('warnung'),
    ...(p.ausfuehrung?.stand.erfasst ? { ausfuehrung: ausfuehrungEckdaten(p.ausfuehrung) } : {}),
  });
}

interface Spalte {
  titel: string;
  /** Anteil an der Breite */
  b: number;
  rechts?: boolean;
}

class Blatt {
  page!: PDFPage;
  y = 0;
  constructor(
    readonly doc: PDFDocument,
    readonly n: PDFFont,
    readonly f: PDFFont,
    readonly zeichen: Set<number>,
    readonly kopf: string,
    readonly warnung: string
  ) {
    this.neu();
  }
  neu(): void {
    this.page = this.doc.addPage([B, H]);
    this.y = H - RAND;
    this.zeile(this.kopf, RAND, 8, false, GRAU);
    if (this.warnung) {
      const w = this.messen(this.warnung, 8, true);
      this.page.drawText(bereinigen(this.warnung, this.zeichen), { x: B - RAND - w, y: this.y, size: 8, font: this.f, color: ROT });
    }
    this.y -= 6;
    this.page.drawLine({ start: { x: RAND, y: this.y }, end: { x: B - RAND, y: this.y }, thickness: 0.8, color: SCHWARZ });
    this.y -= 18;
  }
  platz(h: number): void {
    if (this.y - h < UNTEN) this.neu();
  }
  messen(t: string, g: number, fett = false): number {
    return (fett ? this.f : this.n).widthOfTextAtSize(bereinigen(t, this.zeichen), g);
  }
  zeile(t: string, x: number, g: number, fett = false, farbe = SCHWARZ): void {
    this.page.drawText(bereinigen(t, this.zeichen), { x, y: this.y, size: g, font: fett ? this.f : this.n, color: farbe });
  }
  umbruch(text: string, breite: number, g: number, fett = false): string[] {
    const zeilen: string[] = [];
    let zeile = '';
    for (let wort of text.split(/\s+/).filter(Boolean)) {
      const k = zeile ? `${zeile} ${wort}` : wort;
      if (this.messen(k, g, fett) <= breite) {
        zeile = k;
        continue;
      }
      if (zeile) zeilen.push(zeile);
      while (this.messen(wort, g, fett) > breite && wort.length > 1) {
        let i = wort.length - 1;
        while (i > 1 && this.messen(wort.slice(0, i), g, fett) > breite) i--;
        zeilen.push(wort.slice(0, i));
        wort = wort.slice(i);
      }
      zeile = wort;
    }
    if (zeile) zeilen.push(zeile);
    return zeilen;
  }
  text(t: string, o: { g?: number; fett?: boolean; farbe?: ReturnType<typeof rgb>; ein?: number; marke?: string } = {}): void {
    const g = o.g ?? 9;
    const ein = o.ein ?? 0;
    this.umbruch(t, BREITE - ein, g, o.fett).forEach((z, i) => {
      this.platz(g);
      if (!i && o.marke) this.zeile(o.marke, RAND + (o.marke === '•' ? 2 : 14 - this.messen(o.marke, g)), g, o.fett, o.farbe);
      this.zeile(z, RAND + ein, g, o.fett, o.farbe);
      this.y -= g * 1.35;
    });
  }
  /** Überschrift; `mit` = Platz, der darunter noch frei sein muss */
  titel(t: string, mit = 40): void {
    this.y -= 8;
    this.platz(14 + mit);
    this.zeile(t, RAND, 11.5, true);
    this.y -= 16;
  }
  liste(texte: string[], nummern = false): void {
    texte.forEach((t, i) => {
      this.text(t, { ein: nummern ? 18 : 12, marke: nummern ? `${i + 1}.` : '•' });
      this.y -= 2;
    });
  }
  tabelle(spalten: Spalte[], zeilen: string[][], rot: boolean[] = []): void {
    const g = 8;
    const x: number[] = [];
    let l = RAND;
    for (const s of spalten) {
      x.push(l);
      l += s.b * BREITE;
    }
    const reihe = (z: string[], fett: boolean, farbe = SCHWARZ): void => {
      const zellen = spalten.map((s, i) => this.umbruch(z[i] ?? '', s.b * BREITE - 6, g, fett));
      const hoehe = Math.max(1, ...zellen.map((c) => c.length)) * g * 1.25 + 5;
      const vorher = this.page;
      this.platz(hoehe);
      // Kopfzeile auf der neuen Seite wiederholen
      if (this.page !== vorher && !fett) reihe(spalten.map((s) => s.titel), true, GRAU);
      const oben = this.y;
      zellen.forEach((c, i) =>
        c.forEach((t, k) => {
          this.y = oben - k * g * 1.25;
          const s = spalten[i]!;
          this.zeile(t, s.rechts ? x[i]! + s.b * BREITE - 6 - this.messen(t, g, fett) : x[i]!, g, fett, farbe);
        })
      );
      this.y = oben - hoehe + g * 0.85;
      this.page.drawLine({ start: { x: RAND, y: this.y }, end: { x: B - RAND, y: this.y }, thickness: 0.4, color: LINIE });
      this.y -= g + 2;
    };
    reihe(spalten.map((s) => s.titel), true, GRAU);
    zeilen.forEach((z, i) => reihe(z, false, rot[i] ? ROT : SCHWARZ));
  }
}

export async function pdfErzeugen(p: Plan): Promise<Uint8Array> {
  const e = p.ergebnis;
  const ok = gesamtOk(e);
  const doc = await PDFDocument.create();
  doc.setTitle(`Montageplan Abstützung – ${p.art}`);
  doc.setCreator('TZ-App Abstützungen');
  doc.setCreationDate(p.erstellt);
  const n = await doc.embedFont(StandardFonts.Helvetica);
  const f = await doc.embedFont(StandardFonts.HelveticaBold);
  const datum = p.erstellt.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  const z = new Blatt(doc, n, f, new Set(n.getCharacterSet()), `Montageplan Abstützung – ${p.art} · ${datum}`, ok ? '' : 'NICHT NACHGEWIESEN – SO NICHT BAUEN');

  z.y -= 8;
  z.text('Montageplan Abstützung', { g: 17, fett: true });
  z.y -= 4;
  z.text(`Einsatzstelle: ${p.einsatzstelle || 'nicht angegeben'}`, { g: 10 });
  const eta = Math.max(0, ...e.nachweise.filter((x) => x.art !== 'Geometrie').map(ausnutzung));
  z.y -= 4;
  const konstruktiv = e.nachweise.length > 0 && e.nachweise.every((x) => x.art === 'Geometrie');
  z.text(ok ? (konstruktiv ? 'Maße passen – konstruktive Sicherung ohne Lastnachweis' : 'Alle Nachweise erfüllt') : 'NICHT NACHGEWIESEN – SO NICHT BAUEN', { g: 13, fett: true, farbe: ok ? GRUEN : ROT });
  z.text(konstruktiv ? e.titel : `${e.titel} · höchste Ausnutzung ${Number.isFinite(eta) ? Math.round(eta * 100) : '∞'} %`, { g: 10 });

  const hinweise = (stufe: string): string[] => e.hinweise.filter((h) => h.stufe === stufe).map((h) => h.text);
  const fehler = hinweise('fehler');
  const warnung = hinweise('warnung');
  z.y -= 4;
  for (const t of fehler) z.text(`Fehler: ${t}`, { fett: true, farbe: ROT });
  for (const t of warnung) z.text(`Warnung: ${t}`, { fett: true });

  if (e.kennwerte.length) {
    z.titel('Ergebnis');
    z.tabelle([{ titel: 'Kennwert', b: 0.4 }, { titel: 'Wert', b: 0.6 }], e.kennwerte.map((k) => [k.name, k.wert]));
  }
  for (const s of p.skizzen) {
    const bild = await doc.embedPng(s.png);
    const m = Math.min(BREITE / bild.width, 430 / bild.height);
    z.titel(s.titel, bild.height * m + 8);
    z.y += 10;
    z.page.drawImage(bild, { x: RAND + (BREITE - bild.width * m) / 2, y: z.y - bild.height * m, width: bild.width * m, height: bild.height * m });
    z.y -= bild.height * m + 14;
  }
  if (e.zuschnitt.length) {
    z.titel('Zuschnitt, Maße und Winkel');
    z.liste(e.zuschnitt);
  }
  if (e.bohrungen.length) {
    z.titel('Bohrungen');
    z.tabelle(
      [{ titel: 'Bauteil', b: 0.2 }, { titel: 'Lage', b: 0.28 }, { titel: 'Ø mm', b: 0.08, rechts: true }, { titel: 'Tiefe', b: 0.12 }, { titel: 'Anzahl', b: 0.08, rechts: true }, { titel: 'Verbindungsmittel', b: 0.24 }],
      e.bohrungen.map((b) => [b.bauteil, b.lage, String(b.durchmesser), b.tiefe, String(b.anzahl), b.verbindungsmittel])
    );
  }
  if (e.material.length) {
    z.titel('Materialliste');
    const gw = p.zusatz?.gewichtSpalten;
    z.tabelle(
      gw
        ? [{ titel: 'Pos.', b: 0.06 }, { titel: 'Bauteil', b: 0.25 }, { titel: 'Querschnitt', b: 0.12 }, { titel: 'Länge', b: 0.1, rechts: true }, { titel: 'Stück', b: 0.07, rechts: true }, { titel: 'je Stück', b: 0.09, rechts: true }, { titel: 'gesamt', b: 0.09, rechts: true }, { titel: 'Bemerkung', b: 0.22 }]
        : [{ titel: 'Pos.', b: 0.07 }, { titel: 'Bauteil', b: 0.27 }, { titel: 'Querschnitt', b: 0.16 }, { titel: 'Länge', b: 0.12, rechts: true }, { titel: 'Stück', b: 0.09, rechts: true }, { titel: 'Bemerkung', b: 0.29 }],
      e.material.map((m, i) => [m.pos, m.bezeichnung, m.querschnitt, m.laenge > 0 ? `${zahl(m.laenge / 1000, 3)} m` : '–', m.anzahl > 0 ? String(m.anzahl) : 'n. B.', ...(gw ? gw[i] ?? ['–', '–'] : []), m.bemerkung ?? ''])
    );
    if (p.zusatz) z.text(`Gewicht gesamt: Holz ${zahl(p.zusatz.gewichte.holz, 0)} kg, Stahlteile ${zahl(p.zusatz.gewichte.stahl, 0)} kg, zusammen ${zahl(p.zusatz.gewichte.summe, 0)} kg.`, { g: 9, fett: true });
    const holz = holzbedarf(e.material);
    if (holz.length) {
      z.titel('Holzbedarf je Querschnitt (ohne Verschnitt)');
      z.tabelle(
        [{ titel: 'Querschnitt', b: 0.4 }, { titel: 'laufende Meter', b: 0.3, rechts: true }, { titel: 'Volumen', b: 0.3, rechts: true }],
        [...holz.map((h) => [h.querschnitt, `${zahl(h.lfm, 1)} m`, `${zahl(h.vol, 3)} m³`]), ['Summe', '', `${zahl(holz.reduce((s, h) => s + h.vol, 0), 3)} m³`]]
      );
      z.text(VERSCHNITT, { g: 8, farbe: GRAU });
    }
  }
  const tab = (t: Tabelle): void => {
    z.titel(t.titel);
    z.tabelle(t.spalten, t.zeilen);
    if (t.hinweis) z.text(t.hinweis, { g: 8, farbe: GRAU });
  };
  if (p.zusatz?.vormontage) tab(p.zusatz.vormontage);
  if (p.zusatz?.egs) tab(p.zusatz.egs);
  if (p.zusatz?.schnitt.length) {
    for (const t of p.zusatz.schnitt) tab(t);
    for (const t of p.zusatz.schnittText) z.text(t, { g: 8, farbe: GRAU });
  }
  const karten = p.zusatz?.karten ?? [];
  if (karten.length) {
    // Zuschnittkarten (Issue #9) beginnen auf einer neuen Seite, damit sie sich einzeln an den Sägeplatz legen lassen
    z.neu();
    z.titel('Zuschnittkarten');
    z.text('Je Bauteil Skizze, Maße, Winkel, Sägeeinstellung und Bohrbild. Bohrungen schwarz, Anrisse rot gestrichelt; Maße ab dem links genannten Ende.', { g: 8, farbe: GRAU });
    const fertig = new Set(p.zugeschnitten ?? []);
    for (const k of karten) {
      const png = p.kartenBilder?.[k.pos];
      const bild = png ? await doc.embedPng(png) : null;
      const sk = bild ? Math.min(BREITE / bild.width, 120 / bild.height) : 0;
      const zeilen = k.angaben.length + (k.rohlaenge ? 1 : 0);
      z.y -= 6;
      z.platz(Math.min(30 + (bild ? bild.height * sk : 0) + zeilen * 16, 400));
      z.page.drawLine({ start: { x: RAND, y: z.y + 10 }, end: { x: B - RAND, y: z.y + 10 }, thickness: 0.6, color: LINIE });
      z.text(`${k.pos} · ${k.bezeichnung} – ${k.querschnitt}, ${k.anzahl} Stück${fertig.has(k.pos) ? ' – zugeschnitten und gebohrt' : ''}`, { g: 10, fett: true, farbe: fertig.has(k.pos) ? GRUEN : SCHWARZ });
      if (bild) {
        z.page.drawImage(bild, { x: RAND + (BREITE - bild.width * sk) / 2, y: z.y - bild.height * sk, width: bild.width * sk, height: bild.height * sk });
        z.y -= bild.height * sk + 10;
      }
      z.tabelle([{ titel: 'Angabe', b: 0.4 }, { titel: 'Wert', b: 0.6 }], [...k.angaben.map((x) => [x.name, x.wert]), ...(k.rohlaenge ? [['Rohholz (Schnittplan)', k.rohlaenge]] : [])]);
      if (k.bohrText) z.text(k.bohrText, { g: 8.5 });
      if (k.hinweis) z.text(k.hinweis, { g: 8, farbe: GRAU });
    }
  }
  if (e.montage.length) {
    z.titel('Montageablauf');
    z.liste(e.montage, true);
  }
  const af = p.ausfuehrung;
  if (af?.stand.erfasst) {
    z.titel('Ausführungsstand');
    z.text(standText(af.stand), { fett: true });
    if (af.planstand) z.text(`Planstand: ${af.planstand}`);
    if (af.gruppen.length) z.text(`Gruppen: ${af.gruppen.map((g) => (g.staerke ? `${g.name} (${g.staerke})` : g.name)).join(', ')}`);
    if (af.abloesung.trim()) z.text(`Hinweise für die Ablösung: ${af.abloesung.trim()}`, { fett: true });
    tab(af.schritte);
    tab(af.material);
    if (af.aenderungen.length) {
      z.titel('Änderungen gegenüber dem Planstand');
      z.tabelle([{ titel: 'Eingabe', b: 0.4 }, { titel: 'Planstand', b: 0.3 }, { titel: 'jetzt', b: 0.3 }], af.aenderungen.map((a) => [a.feld, a.alt, a.neu]));
    }
  }
  if (e.nachweise.length) {
    z.titel('Nachweise', 70);
    z.text(NACHWEIS_ERKLAERUNG, { g: 8, farbe: GRAU });
    z.y -= 4;
    z.tabelle(
      [{ titel: 'Nachweis', b: 0.45 }, { titel: 'Art', b: 0.09 }, { titel: 'vorhanden', b: 0.17, rechts: true }, { titel: 'zulässig', b: 0.17, rechts: true }, { titel: 'Ausnutzung', b: 0.12, rechts: true }],
      e.nachweise.map((x) => {
        const a = ausnutzung(x);
        return [`${x.titel} (${x.quelle}${x.detail ? ` · ${x.detail}` : ''})`, x.art, fmtWert(x, x.ed), fmtWert(x, x.rd), `${Number.isFinite(a) ? Math.round(a * 100) : '∞'} %`];
      }),
      e.nachweise.map((x) => ausnutzung(x) > 1)
    );
  }
  if (p.last) {
    const l = p.last;
    z.titel('Lastermittlung');
    z.tabelle(
      [{ titel: 'Last', b: 0.5 }, { titel: 'Wert', b: 0.5, rechts: true }],
      lastZeilen(l)
    );
  }
  const info = hinweise('info');
  if (info.length) {
    z.titel('Hinweise');
    z.liste(info);
  }
  z.titel('Hilfsmittel für die Einsatzplanung');
  z.text(HAFTUNG);

  const seiten = doc.getPages();
  seiten.forEach((s, i) => s.drawText(`Seite ${i + 1} von ${seiten.length}`, { x: RAND, y: 26, size: 8, font: n, color: GRAU }));
  await datenEinbetten(doc, eckdaten(p), p.erstellt, PDF_DATEN_ABSTUETZUNG);
  return doc.save();
}

/** Zeichnet eine Montageskizze (SVG) als PNG auf weißem Grund. Nur im Browser. */
export async function skizzeAlsPng(svg: string, kante = 1800): Promise<Uint8Array> {
  const vb = /viewBox="([^"]+)"/.exec(svg)?.[1]?.split(/\s+/).map(Number);
  const b = vb?.[2] ?? 0;
  const h = vb?.[3] ?? 0;
  if (!(b > 0 && h > 0)) throw new Error('Die Montageskizze lässt sich nicht in die PDF übernehmen.');
  const m = kante / Math.max(b, h);
  const breite = Math.round(b * m);
  const hoehe = Math.round(h * m);
  const bild = new Image();
  // Linienstärken sind in Bildpunkten angegeben – erst groß zeichnen lassen, sonst werden sie haarfein
  const f = kante / 700;
  bild.src = URL.createObjectURL(new Blob([svg.replace('<svg ', `<svg width="${Math.round(breite / f)}" height="${Math.round(hoehe / f)}" `)], { type: 'image/svg+xml' }));
  try {
    await bild.decode();
    const c = document.createElement('canvas');
    c.width = breite;
    c.height = hoehe;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Die Montageskizze lässt sich nicht in die PDF übernehmen.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, breite, hoehe);
    ctx.drawImage(bild, 0, 0, breite, hoehe);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('Die Montageskizze lässt sich nicht in die PDF übernehmen.');
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(bild.src);
  }
}
