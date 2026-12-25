// Montageplan-PDF mit Gewichten, Vormontage, Schnittplan und Ausführungsstand (Issues #5, #6).
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { ARTEN, standardwerte, type ArtId } from '../src/formular';
import type { Ausfuehrung, Einheit } from '../src/fuehrung';
import { bereinigen, eckdaten, pdfErzeugen, type Plan } from '../src/pdf';
import { PDF_DATEN_ABSTUETZUNG, datenAuslesen } from '../src/pdfdaten';
import { rechne } from '../src/rechnen';
import { STANDARD_EINSTELLUNGEN } from '../src/schnitt';
import { ausfuehrungDaten, zusatzBerechnen } from '../src/zusatz';

const gruppen: Einheit[] = [{ id: 'g1', name: 'B-Gruppe 1', staerke: '0/1/8/9' }];

function plan(art: ArtId): Plan {
  const r = rechne(art, standardwerte(art));
  const e = r.ergebnis;
  const a: Ausfuehrung = {
    schritte: { [e.montage[0]!]: { status: 'erledigt', gruppe: 'g1', bem: 'fertig' } },
    material: e.material[0] ? { [e.material[0].pos]: { bereit: true, gruppe: 'g1' } } : {},
    abloesung: 'Keile nach 2 h nachziehen',
  };
  return {
    einsatzstelle: 'Hauptstraße 1',
    art: ARTEN.find((x) => x.id === art)!.titel,
    ...r,
    erstellt: new Date('2026-12-25T10:00:00'),
    skizzen: [],
    zusatz: zusatzBerechnen(e, 'C24', 2, [{ id: 'l1', b: 10, h: 10, laenge: 4, anzahl: 2, bemerkung: '' }], STANDARD_EINSTELLUNGEN),
    ausfuehrung: ausfuehrungDaten(e, a, gruppen, 'Planstand 1', []),
  };
}

describe('Montageplan-PDF mit Zusatzauswertungen', () => {
  it.each(ARTEN.map((a) => a.id))('%s: Ausführungsstand in den Eckdaten, alle Zeichen darstellbar', async (art) => {
    const p = plan(art);
    const d = JSON.parse((await datenAuslesen(await pdfErzeugen(p), PDF_DATEN_ABSTUETZUNG))!) as { ausfuehrung?: { erledigt: number; gesamt: number } };
    expect(JSON.stringify(d)).toBe(eckdaten(p));
    expect(d.ausfuehrung).toMatchObject({ erledigt: 1, gesamt: p.ergebnis.montage.length });

    const doc = await PDFDocument.create();
    const zeichen = new Set((await doc.embedFont(StandardFonts.Helvetica)).getCharacterSet());
    const z = p.zusatz!;
    const text = JSON.stringify([z.gewichtSpalten, z.vormontage, z.schnitt, z.schnittText, z.karten.map((k) => [k.bezeichnung, k.querschnitt, k.angaben, k.rohlaenge, k.bohrText, k.hinweis])]);
    if (art !== 'pkw') expect(z.karten.length).toBeGreaterThan(0); // PKW: nur Systemteile, keine Zuschnittkarten
    const verloren = [...new Set([...text])].filter((c) => c !== '?' && bereinigen(c, zeichen) === '?');
    expect(verloren).toEqual([]);
  });
});
