// Montageplan-PDF für das Einsatztagebuch: alle Abstützarten, Eckdaten, darstellbare Zeichen.
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { gesamtOk } from '../src/bemessung/typen';
import { HAFTUNG, NACHWEIS_ERKLAERUNG, VERSCHNITT, fmtWert } from '../src/darstellung';
import { ARTEN, FORMULARE, standardwerte, type ArtId, type Wert } from '../src/formular';
import { bereinigen, eckdaten, pdfErzeugen, type Plan } from '../src/pdf';
import { PDF_DATEN_ABSTUETZUNG, datenAuslesen } from '../src/pdfdaten';
import { rechne } from '../src/rechnen';

const plan = (art: ArtId, w: Record<string, Wert> = {}): Plan => ({
  einsatzstelle: 'Hauptstraße 1',
  art: ARTEN.find((a) => a.id === art)!.titel,
  ...rechne(art, { ...standardwerte(art), ...w }),
  erstellt: new Date('2026-12-15T18:30:00'),
  skizzen: [],
});

describe('Montageplan als PDF', () => {
  it.each(ARTEN.map((a) => a.id))('%s: PDF trägt die Eckdaten', async (art) => {
    const p = plan(art);
    const json = await datenAuslesen(await pdfErzeugen(p), PDF_DATEN_ABSTUETZUNG);
    expect(json).toBe(eckdaten(p));
    expect(JSON.parse(json!)).toMatchObject({ format: 'tz-abstuetzung', ok: gesamtOk(p.ergebnis), titel: p.ergebnis.titel, einsatzstelle: 'Hauptstraße 1' });
  });

  it('kennzeichnet eine nicht nachgewiesene Abstützung', () => {
    const d = JSON.parse(eckdaten(plan('kreuz', { hoehe: 900 }))) as { ok: boolean; fehler: string[] };
    expect(d.ok).toBe(false);
    expect(d.fehler.length).toBeGreaterThan(0);
  });

  it('verliert kein Zeichen (kein „?“ für Formelzeichen) – mit jeder Auswahlmöglichkeit', async () => {
    const doc = await PDFDocument.create();
    const zeichen = new Set((await doc.embedFont(StandardFonts.Helvetica)).getCharacterSet());
    const texte = [HAFTUNG, NACHWEIS_ERKLAERUNG, VERSCHNITT];
    for (const { id } of ARTEN) {
      const varianten: Record<string, Wert>[] = [{}];
      for (const f of FORMULARE[id].flatMap((g) => g.felder)) {
        if (f.typ === 'auswahl') for (const [v] of f.optionen ?? []) varianten.push({ [f.id]: v });
        if (f.typ === 'check') varianten.push({ [f.id]: true }, { [f.id]: false });
      }
      for (const w of varianten) {
        const { ergebnis: e, last } = plan(id, w);
        texte.push(JSON.stringify([e.titel, e.kennwerte, e.hinweise, e.material, e.zuschnitt, e.bohrungen, e.montage, last?.aufschluesselung, e.zeichnungen.map((z) => z.titel)]));
        texte.push(...e.nachweise.map((n) => [n.titel, n.quelle, n.detail ?? '', fmtWert(n, n.ed), fmtWert(n, n.rd)].join(' ')));
      }
    }
    const verloren = new Set(texte.flatMap((t) => [...t]).filter((z) => z !== '?' && bereinigen(z, zeichen) === '?'));
    expect([...verloren]).toEqual([]);
  });
});
