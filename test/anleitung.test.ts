// Wächter für die Pflegeregel (CLAUDE.md, Issue #1): Jeder Knopf, jede Abstützart, jede Eingabegruppe und jedes
// Eingabefeld der App muss in der Anleitung vorkommen. Wird etwas umbenannt oder neu eingeführt, schlägt der Test fehl,
// bis anleitung.html angepasst ist.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARTEN, FORMULARE } from '../src/formular';
import { SCHRITTE } from '../src/assistent';

const lies = (d: string): string => readFileSync(resolve(import.meta.dirname, '..', d), 'utf8');
const nurText = (html: string): string =>
  html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

describe('Anleitung', () => {
  const anleitung = nurText(lies('anleitung.html'));

  it('nennt jeden Knopf der App', () => {
    const quellen = lies('index.html') + lies('src/main.ts');
    const knoepfe = [...quellen.matchAll(/<button[^>]*class="knopf[^"]*"[^>]*>([\s\S]*?)<\/button>/g)]
      .map((m) => nurText((m[1] ?? '').replace(/<span class="nur-schmal">[\s\S]*?<\/span>/g, '')).replace(/^[^\p{L}]+/u, '').trim())
      .filter((t) => t.length > 2);
    expect(knoepfe.length).toBeGreaterThan(2);
    expect(knoepfe.filter((k) => !anleitung.includes(k))).toEqual([]);
  });

  it('beschreibt Kurzmaske, geführte Eingabe und Zuschnittkarten (Issues #8, #9)', () => {
    for (const t of ['Weitere Angaben', 'eigene Maße', '(geändert)', 'Geführte Eingabe', 'Zuschnittkarten', 'zugeschnitten und gebohrt', 'Rohholz (Schnittplan)']) expect(anleitung).toContain(t);
    for (const a of ARTEN) for (const s of SCHRITTE[a.id]) expect(anleitung).toContain(s.titel);
  });

  it('beschreibt jede Abstützart', () => {
    expect(ARTEN.flatMap((a) => [a.kurz, a.titel]).filter((t) => !anleitung.includes(t))).toEqual([]);
  });

  it('nennt jede Eingabegruppe und jedes Eingabefeld', () => {
    const fehlend: string[] = [];
    for (const a of ARTEN) {
      for (const g of FORMULARE[a.id]) {
        if (!anleitung.includes(g.titel.replace(/ \(.*\)$/, ''))) fehlend.push(`Gruppe: ${g.titel}`);
        for (const f of g.felder) {
          // „Strebe – Breite“ → „Strebe“; Klammerzusätze und „(0 = …)“ dürfen fehlen
          const kern = f.label.replace(/ – (Breite|Höhe|Dicke)$/, '').replace(/ \(0 = [^)]*\)$/, '').replace(/ \((Bemessungswert|tragend|DIN EN [^)]*)\)$/, '').replace(/ \d$/, '');
          if (!anleitung.includes(kern)) fehlend.push(`${a.kurz}: ${f.label}`);
        }
      }
    }
    expect(fehlend).toEqual([]);
  });
});
