import './style.css';
import './thema';
import { ARTEN, FORMULARE, FRUEHER_M, QUERSCHNITTE, WEITERE, qsOptionen, standardwerte, type ArtId, type Feld, type QsAuswahl, type Wert } from './formular';
import { SCHRITTE } from './assistent';
import { rechne, type Rechnung } from './rechnen';
import type { HolzId, Nkl } from './bemessung/material';
import { STATUS_TEXT, feldText, aenderungen, kennzahlen, leereAusfuehrung, type Ausfuehrung, type Einheit, type Status, type Variante } from './fuehrung';
import { STANDARD_EINSTELLUNGEN, type Lagereinstellungen, type Lagerholz } from './schnitt';
import { BEISPIEL_EGSLAGER, BEISPIEL_HOLZLAGER, EGS_TEILE, egsLagerAusCsv, egsLagerZuCsv, holzlagerAusCsv, holzlagerZuCsv, type CsvErgebnis, type EgsLagerteil } from './csvlager';
import { ausfuehrungDaten, standText, zusatzBerechnen, type AusfuehrungDaten, type Tabelle, type Zusatz } from './zusatz';
import { ausnutzung, gesamtOk, m as laenge, zahl, type Ergebnis, type Position } from './bemessung/typen';
import { HAFTUNG, NACHWEIS_ERKLAERUNG, VERSCHNITT, fmtWert, holzbedarf, lastZeilen } from './darstellung';
import { ETB_ADRESSE, ETB_FENSTER, EtbBruecke, anEtbUebergeben } from './etb';
import { etbGeraet } from './geraete';
import { pdfErzeugen, skizzeAlsPng } from './pdf';
import type { Karte } from './zuschnittkarten';
import type { Flaechenlast } from './bemessung/lasten';

// ---------- Zustand ----------
const SPEICHER = 'tz-abstuetzen-v1';
interface Zustand {
  art: ArtId;
  einsatz: string;
  werte: Record<ArtId, Record<string, Wert>>;
  /** gespeicherte Varianten und Planstände (Issues #4, #6) */
  varianten: Variante[];
  /** Gruppen/Einheiten an der Einsatzstelle (Issue #6) */
  gruppen: Einheit[];
  /** Ausführungsstand je Abstützart (Issue #6) */
  ausfuehrung: Record<ArtId, Ausfuehrung>;
}

const ARTEN_IDS = ['decke', 'kreuz', 'wand', 'spreize', 'schraeg', 'pkw', 'oeffnung'] as const;

function laden(): Zustand {
  const z: Zustand = {
    art: 'decke',
    einsatz: '',
    werte: Object.fromEntries(ARTEN_IDS.map((a) => [a, standardwerte(a)])) as Record<ArtId, Record<string, Wert>>,
    varianten: [],
    gruppen: [],
    ausfuehrung: Object.fromEntries(ARTEN_IDS.map((a) => [a, leereAusfuehrung()])) as Record<ArtId, Ausfuehrung>,
  };
  try {
    const roh = localStorage.getItem(SPEICHER);
    if (roh) {
      const g = JSON.parse(roh) as Partial<Zustand>;
      if (g.art && ARTEN.some((a) => a.id === g.art)) z.art = g.art;
      if (typeof g.einsatz === 'string') z.einsatz = g.einsatz;
      // bis Issue #21 waren Längen und Höhen in m gespeichert – einmalig auf cm umrechnen
      const alt = (g as { masse?: string }).masse !== 'cm';
      const inCm = (w: Record<string, Wert> | undefined): Record<string, Wert> => {
        const r = { ...(w ?? {}) };
        if (alt) for (const k of FRUEHER_M) if (typeof r[k] === 'number') r[k] = Math.round((r[k] as number) * 1000) / 10;
        return r;
      };
      for (const a of ARTEN) Object.assign(z.werte[a.id], inCm(g.werte?.[a.id]));
      if (Array.isArray(g.varianten)) z.varianten = g.varianten.filter((v) => v && ARTEN_IDS.includes(v.art) && typeof v.werte === 'object').map((v) => ({ ...v, werte: inCm(v.werte) }));
      if (Array.isArray(g.gruppen)) z.gruppen = g.gruppen.filter((x) => x && typeof x.id === 'string').map((x) => ({ id: x.id, name: String(x.name ?? ''), staerke: String(x.staerke ?? '') }));
      for (const a of ARTEN_IDS) {
        const af = g.ausfuehrung?.[a];
        if (af) z.ausfuehrung[a] = { schritte: af.schritte ?? {}, material: af.material ?? {}, abloesung: String(af.abloesung ?? ''), zuschnitt: af.zuschnitt && typeof af.zuschnitt === 'object' ? af.zuschnitt : {} };
      }
    }
  } catch {
    /* Speicher nicht verfügbar */
  }
  return z;
}
const zustand = laden();
function sichern(): void {
  try {
    localStorage.setItem(SPEICHER, JSON.stringify({ ...zustand, masse: 'cm' }));
  } catch {
    /* ignorieren */
  }
}

// ---------- Holzlager (Issue #5), gilt für alle Abstützarten ----------
const LAGER = 'tz-abstuetzen-lager-v1';
interface LagerZustand {
  hoelzer: Lagerholz[];
  ein: Lagereinstellungen;
}
function lagerLaden(): LagerZustand {
  const l: LagerZustand = { hoelzer: [], ein: { ...STANDARD_EINSTELLUNGEN } };
  try {
    const g = JSON.parse(localStorage.getItem(LAGER) ?? 'null') as Partial<LagerZustand> | null;
    if (g && Array.isArray(g.hoelzer)) l.hoelzer = g.hoelzer.map((h) => ({ id: String(h.id), b: Number(h.b) || 0, h: Number(h.h) || 0, laenge: Number(h.laenge) || 0, anzahl: Number(h.anzahl) || 0, bemerkung: String(h.bemerkung ?? '') }));
    if (g?.ein) l.ein = { fuge: Number(g.ein.fuge) >= 0 ? Number(g.ein.fuge) : 4, bestelllaengen: Array.isArray(g.ein.bestelllaengen) ? g.ein.bestelllaengen.map(Number).filter((x) => x > 0) : [], tragelast: Number(g.ein.tragelast) > 0 ? Number(g.ein.tragelast) : 25 };
  } catch {
    /* ignorieren */
  }
  return l;
}
const lager = lagerLaden();

// ---------- EGS-Lager (Issue #19), gilt für alle Abstützarten ----------
const EGSLAGER = 'tz-abstuetzen-egslager-v1';
function egsLagerLaden(): EgsLagerteil[] {
  try {
    const g = JSON.parse(localStorage.getItem(EGSLAGER) ?? 'null') as EgsLagerteil[] | null;
    if (Array.isArray(g)) return g.filter((x) => x && typeof x.teil === 'string').map((x) => ({ id: String(x.id ?? neueId()), teil: x.teil, anzahl: Math.max(0, Math.round(Number(x.anzahl) || 0)), bemerkung: String(x.bemerkung ?? '') }));
  } catch { /* leer */ }
  return [];
}
let egsLager: EgsLagerteil[] = egsLagerLaden();
function egsLagerSichern(): void {
  try {
    localStorage.setItem(EGSLAGER, JSON.stringify(egsLager));
  } catch { /* Speicher voll oder gesperrt */ }
}

/** Textdatei zum Herunterladen anbieten (CSV mit BOM, damit Excel die Umlaute erkennt) */
function textSpeichern(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** CSV-Knöpfe eines Lagerdialogs verdrahten (Präfix lg bzw. egs) */
function csvKnoepfe<T>(pre: string, dateiname: string, beispiel: string, lesen: (t: string) => CsvErgebnis<T>, schreiben: () => string, uebernehmen: (e: T[], ersetzen: boolean) => void): void {
  const datei = $<HTMLInputElement>(`#${pre}-datei`);
  const meldung = $(`#${pre}-meldung`);
  $(`#${pre}-csv-ein`).addEventListener('click', () => datei.click());
  $(`#${pre}-csv-aus`).addEventListener('click', () => textSpeichern(`${dateiname}.csv`, schreiben()));
  $(`#${pre}-csv-bsp`).addEventListener('click', () => textSpeichern(`${dateiname}-beispiel.csv`, beispiel));
  datei.addEventListener('change', async () => {
    const f = datei.files?.[0];
    datei.value = '';
    if (!f) return;
    if (f.size > 1_000_000) { meldung.textContent = 'Die Datei ist größer als 1 MB – keine Lagerliste.'; return; }
    const r = lesen(await f.text());
    const ersetzen = $<HTMLInputElement>(`#${pre}-ersetzen`).checked;
    if (r.eintraege.length) uebernehmen(r.eintraege, ersetzen);
    meldung.textContent = `${r.eintraege.length} ${r.eintraege.length === 1 ? 'Eintrag' : 'Einträge'} aus „${f.name}“ ${r.eintraege.length ? (ersetzen ? 'übernommen (Lager ersetzt)' : 'angehängt') : 'übernommen'}.${r.meldungen.length ? ' ' + r.meldungen.join(' ') : ''}`;
  });
}
function lagerSichern(): void {
  try {
    localStorage.setItem(LAGER, JSON.stringify(lager));
  } catch {
    /* ignorieren */
  }
}
const neueId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function $<T extends Element = HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error('Element fehlt: ' + sel);
  return el;
}
const esc = (s: string | number): string => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- Formular ----------
// Kurzmaske (Issue #8): Querschnitte als Auswahl, Felder mit Standardwert unter „Weitere Angaben“
/** Querschnitt-Auswahlen, für die „eigene Maße …“ gewählt ist (`art:key`), nur für diese Sitzung */
const eigeneQs = new Set<string>();
let weitereOffen = false;
const qsAktiv = (q: QsAuswahl, w: Record<string, Wert>): boolean => !q.wenn || q.wenn(w);
/** Breite/Höhe-Feld wird durch eine aktive Querschnitt-Auswahl ersetzt */
const verdeckt = (art: ArtId, id: string, w: Record<string, Wert>): boolean => QUERSCHNITTE[art].some((q) => (q.b === id || q.h === id) && qsAktiv(q, w) && !eigeneQs.has(`${art}:${q.key}`));
const feldSichtbar = (art: ArtId, f: Feld, w: Record<string, Wert>): boolean => (!f.wenn || f.wenn(w)) && !verdeckt(art, f.id, w);
const cmText = (x: number): string => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });

function qsHtml(art: ArtId, q: QsAuswahl, w: Record<string, Wert>, attr = 'data-qs'): string {
  const eigen = eigeneQs.has(`${art}:${q.key}`);
  const akt = `${w[q.b]}/${w[q.h]}`;
  const opt = qsOptionen(art, q, w, lager.hoelzer.map((h) => [h.b, h.h]))
    .map((x) => `<option value="${x.b}/${x.h}"${!eigen && `${x.b}/${x.h}` === akt ? ' selected' : ''}>${cmText(x.b)}/${cmText(x.h)} cm${x.lager ? ' (Lager)' : ''}</option>`)
    .join('');
  return `<label class="feld"${qsAktiv(q, w) ? '' : ' hidden'} data-qs-label="${q.key}"><span>${esc(q.label)}</span><select ${attr}="${q.key}">${opt}<option value="eigen"${eigen ? ' selected' : ''}>eigene Maße …</option></select></label>`;
}

/** Querschnitt aus der Auswahl übernehmen; true = Werte geändert */
function qsWaehlen(art: ArtId, key: string, wert: string): void {
  const q = QUERSCHNITTE[art].find((x) => x.key === key);
  if (!q) return;
  if (wert === 'eigen') {
    eigeneQs.add(`${art}:${key}`);
    return;
  }
  eigeneQs.delete(`${art}:${key}`);
  const [b, h] = wert.split('/').map(Number);
  if (b && h) {
    zustand.werte[art][q.b] = b;
    zustand.werte[art][q.h] = h;
  }
}

function weitereZusammenfassung(art: ArtId, w: Record<string, Wert>): { n: number; html: string } {
  const std = standardwerte(art);
  const felder = FORMULARE[art].flatMap((g) => (g.wenn && !g.wenn(w) ? [] : g.felder)).filter((f) => WEITERE[art].includes(f.id) && (!f.wenn || f.wenn(w)));
  const teile = felder.map((f) => {
    const t = `${f.label.replace(/ \((?!0 =).*\)$/, '')}: ${feldText(art, f.id, w[f.id])}`;
    return w[f.id] !== std[f.id] ? `<strong>${esc(t)} (geändert)</strong>` : esc(t);
  });
  return { n: felder.length, html: teile.join(' · ') };
}

function feldHtml(f: Feld, w: Record<string, Wert>, sichtbar = !f.wenn || f.wenn(w)): string {
  const hilfe = f.hilfe ? `<small>${esc(f.hilfe)}</small>` : '';
  if (f.typ === 'check') {
    return `<label class="feld feld-check"${sichtbar ? '' : ' hidden'}><span><input type="checkbox" data-id="${f.id}"${w[f.id] === true ? ' checked' : ''}> ${esc(f.label)}</span>${hilfe}</label>`;
  }
  if (f.typ === 'auswahl') {
    const opt = (f.optionen ?? []).map(([v, t]) => `<option value="${esc(v)}"${String(w[f.id]) === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
    return `<label class="feld"${sichtbar ? '' : ' hidden'}><span>${esc(f.label)}</span><select data-id="${f.id}">${opt}</select>${hilfe}</label>`;
  }
  return `<label class="feld"${sichtbar ? '' : ' hidden'}><span>${esc(f.label)}${f.einheit ? ` <em>[${esc(f.einheit)}]</em>` : ''}</span>
    <input type="number" inputmode="decimal" data-id="${f.id}" value="${esc(String(w[f.id]))}"${f.min !== undefined ? ` min="${f.min}"` : ''}${f.max !== undefined ? ` max="${f.max}"` : ''}${f.schritt !== undefined ? ` step="${f.schritt}"` : ''}>${hilfe}</label>`;
}

function zeigeFormular(): void {
  const art = zustand.art;
  const w = zustand.werte[art];
  $('#formular').innerHTML =
    `<section class="karte"><label class="feld"><span>Einsatzstelle / Objekt (erscheint auf dem Montageplan)</span><input type="text" id="einsatz" value="${esc(zustand.einsatz)}" autocomplete="off"></label>
      <div class="aktionen"><button class="knopf" id="btn-assistent" type="button">🧭 Geführte Eingabe</button><span class="hinweis">Schritt für Schritt mit Fragen statt Feldlisten</span></div></section>` +
    FORMULARE[art]
      .map((g, i) => {
        const felder = g.felder.filter((f) => !WEITERE[art].includes(f.id));
        if (!felder.length) return '';
        const inhalt = felder.map((f) => {
          const q = QUERSCHNITTE[art].find((x) => x.b === f.id);
          return (q ? qsHtml(art, q, w) : '') + feldHtml(f, w, feldSichtbar(art, f, w));
        });
        return `<section class="karte" data-gruppe="${i}"${g.wenn && !g.wenn(w) ? ' hidden' : ''}><h2>${esc(g.titel)}</h2>${g.hinweis ? `<p class="hinweis">${esc(g.hinweis)}</p>` : ''}<div class="felder">${inhalt.join('')}</div></section>`;
      })
      .join('') +
    weitereHtml(art, w) +
    `<section class="karte" id="varianten">${variantenHtml()}</section>` +
    `<section class="karte"><button class="knopf" id="btn-standard">Eingaben dieser Abstützart zurücksetzen</button></section>`;
  document.querySelectorAll('.art-wahl button').forEach((b) => b.classList.toggle('aktiv', (b as HTMLElement).dataset.art === art));
}

function weitereHtml(art: ArtId, w: Record<string, Wert>): string {
  const z = weitereZusammenfassung(art, w);
  if (!WEITERE[art].length) return '';
  const gruppen = FORMULARE[art]
    .map((g, i) => {
      const felder = g.felder.filter((f) => WEITERE[art].includes(f.id));
      return felder.length ? `<div data-wgruppe="${i}"${g.wenn && !g.wenn(w) ? ' hidden' : ''}><h3>${esc(g.titel)}</h3><div class="felder">${felder.map((f) => feldHtml(f, w, feldSichtbar(art, f, w))).join('')}</div></div>` : '';
    })
    .join('');
  return `<details class="karte weitere" id="weitere"${weitereOffen ? ' open' : ''}><summary><strong>Weitere Angaben (<span id="weitere-n">${z.n}</span>)</strong> – Standardwerte, bei Bedarf ändern<small id="weitere-werte">${z.html}</small></summary>${gruppen}</details>`;
}

function sichtbarkeitAktualisieren(root: ParentNode = document.querySelector('#formular') ?? document): void {
  const art = zustand.art;
  const w = zustand.werte[art];
  const alle = FORMULARE[art].flatMap((g) => g.felder);
  root.querySelectorAll<HTMLElement>('[data-id]').forEach((el) => {
    const f = alle.find((x) => x.id === el.dataset.id);
    const lab = el.closest('label');
    if (f && lab) lab.hidden = !feldSichtbar(art, f, w);
    // Werte aus einer Querschnitt-Auswahl in die (verdeckten) Felder übernehmen
    if (f && el instanceof HTMLInputElement && el.type === 'number' && document.activeElement !== el) el.value = String(w[f.id]);
  });
  root.querySelectorAll<HTMLElement>('[data-qs-label]').forEach((el) => {
    const q = QUERSCHNITTE[art].find((x) => x.key === el.dataset.qsLabel);
    if (q) el.hidden = !qsAktiv(q, w);
  });
  root.querySelectorAll<HTMLElement>('[data-gruppe], [data-wgruppe]').forEach((el) => {
    const g = FORMULARE[art][Number(el.dataset.gruppe ?? el.dataset.wgruppe)];
    if (g) el.hidden = !!g.wenn && !g.wenn(w);
  });
  const z = weitereZusammenfassung(art, w);
  const n = document.querySelector('#weitere-n');
  const t = document.querySelector('#weitere-werte');
  if (n) n.textContent = String(z.n);
  if (t) t.innerHTML = z.html;
}

// ---------- Varianten und Planstände (Issues #4, #6) ----------
const zeitText = (iso: string): string => new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
const variantenDerArt = (): Variante[] => zustand.varianten.filter((v) => v.art === zustand.art);
const letzterPlanstand = (): Variante | undefined => variantenDerArt().filter((v) => v.planstand).sort((a, b) => b.erstellt.localeCompare(a.erstellt))[0];

function variantenHtml(): string {
  const liste = variantenDerArt();
  return `<h2>Varianten und Planstände</h2>
    <p class="hinweis">Aktuelle Eingaben unter einem Namen speichern und rechts im Variantenvergleich gegenüberstellen. Planstände entstehen unter „Ausführung“.</p>
    <div class="variante-neu"><label class="feld"><span>Name der Variante</span><input type="text" id="var-name" maxlength="40" placeholder="z. B. 14/14 statt 12/12" autocomplete="off"></label>
    <button class="knopf" id="btn-variante" type="button">＋ Als Variante speichern</button></div>
    ${liste.length ? `<ul class="varianten">${liste.map((v) => `<li><span>${v.planstand ? '📌 ' : ''}${esc(v.name)}<small>${esc(zeitText(v.erstellt))}</small></span><button class="knopf klein" type="button" data-laden="${esc(v.id)}">Laden</button><button class="knopf-flach" type="button" data-loeschen="${esc(v.id)}" aria-label="${esc(v.name)} löschen" title="Löschen">✕</button></li>`).join('')}</ul>` : ''}`;
}

function variantenNeuZeichnen(): void {
  const el = document.querySelector('#varianten');
  if (el) el.innerHTML = variantenHtml();
}

function varianteSpeichern(name: string, planstand: boolean): Variante {
  const v: Variante = { id: neueId(), name, art: zustand.art, erstellt: new Date().toISOString(), werte: { ...zustand.werte[zustand.art] }, einsatz: zustand.einsatz, planstand };
  zustand.varianten.push(v);
  sichern();
  variantenNeuZeichnen();
  return v;
}

function vergleichHtml(aktuell: Rechnung): string {
  const liste = variantenDerArt();
  if (!liste.length) return '';
  const spalten: { name: string; z: Map<string, string> }[] = [{ name: 'aktuelle Eingabe', z: kennzahlen(aktuell, zustand.werte[zustand.art]) }];
  for (const v of liste) {
    const w = { ...standardwerte(v.art), ...v.werte };
    try {
      spalten.push({ name: `${v.planstand ? '📌 ' : ''}${v.name}`, z: kennzahlen(rechne(v.art, w), w) });
    } catch {
      spalten.push({ name: v.name, z: new Map([['Ergebnis', 'Berechnung nicht möglich']]) });
    }
  }
  const zeilen: string[] = [];
  for (const s of spalten) for (const k of s.z.keys()) if (!zeilen.includes(k)) zeilen.push(k);
  return `<h3>Variantenvergleich</h3><p class="hinweis">Abweichende Werte sind hervorgehoben. „Laden“ links übernimmt eine Variante in die Eingabe.</p>
    <div class="tab-rahmen"><table class="tab vergleich-tab"><thead><tr><th></th>${spalten.map((s) => `<th>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>
    ${zeilen.map((k) => {
      const werte = spalten.map((s) => s.z.get(k) ?? '–');
      const abw = new Set(werte).size > 1;
      return `<tr class="${abw ? 'abweichend' : ''}"><td>${esc(k)}</td>${werte.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div>`;
}

// ---------- Ergebnis ----------
function balken(eta: number): string {
  const p = Math.min(100, eta * 100);
  const kl = eta > 1 ? 'rot' : eta > 0.9 ? 'gelb' : 'gruen';
  return `<span class="eta ${kl}"><span style="width:${p.toFixed(0)}%"></span></span><b>${Number.isFinite(eta) ? Math.round(eta * 100) : '∞'} %</b>`;
}

function materialSumme(mat: Position[]): string {
  const holz = holzbedarf(mat);
  if (!holz.length) return '';
  const gesamt = holz.reduce((s, h) => s + h.vol, 0);
  const zeilen = holz.map((h) => `<tr><td>${esc(h.querschnitt)}</td><td class="r">${laenge(h.lfm * 1000)}</td><td class="r">${zahl(h.vol, 3)} m³</td></tr>`);
  return `<h4>Holzbedarf je Querschnitt (ohne Verschnitt)</h4><table class="tab"><thead><tr><th>Querschnitt</th><th class="r">Gesamtlänge</th><th class="r">Volumen</th></tr></thead><tbody>${zeilen.join('')}<tr class="summe"><td>Summe</td><td></td><td class="r">${zahl(gesamt, 3)} m³</td></tr></tbody></table><p class="hinweis">${VERSCHNITT}</p>`;
}

function lastHtml(l: Flaechenlast): string {
  const n = l.aufschluesselung.length;
  return `<section class="karte"><h3>Lastermittlung</h3><table class="tab"><tbody>${lastZeilen(l).map(([a, b], i) => `<tr${i === n ? ' class="summe"' : ''}><td>${esc(a)}</td><td class="r">${esc(b)}</td></tr>`).join('')}</tbody></table></section>`;
}

function tabelleHtml(t: Tabelle, extra = ''): string {
  return `<h4>${esc(t.titel)}</h4><div class="tab-rahmen"><table class="tab"><thead><tr>${t.spalten.map((s) => `<th${s.rechts ? ' class="r"' : ''}>${esc(s.titel)}</th>`).join('')}</tr></thead><tbody>${t.zeilen.map((z) => `<tr>${z.map((c, i) => `<td${t.spalten[i]?.rechts ? ' class="r"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${t.hinweis ? `<p class="hinweis">${esc(t.hinweis)}</p>` : ''}${extra}`;
}

function ergebnisHtml(r: Rechnung, zus: Zusatz): string {
  const e = r.ergebnis;
  const last = r.last;
  const trag = r.tragfaehigkeit;
  const ok = gesamtOk(e);
  const etaMax = Math.max(0, ...e.nachweise.filter((n) => n.art !== 'Geometrie').map(ausnutzung));
  const fehler = e.hinweise.filter((h) => h.stufe === 'fehler');
  const warn = e.hinweise.filter((h) => h.stufe === 'warnung');
  const info = e.hinweise.filter((h) => h.stufe === 'info');
  const art = ARTEN.find((a) => a.id === zustand.art)!;
  const datum = new Date().toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  /** nur Maßprüfungen, kein Lastnachweis (Fenster- und Türsicherung) */
  const konstruktiv = e.nachweise.length > 0 && e.nachweise.every((x) => x.art === 'Geometrie');
  return `
  <header class="druckkopf"><div><strong>Montageplan Abstützung</strong> – ${esc(art.titel)}</div><div>${esc(zustand.einsatz || 'Einsatzstelle: ____________________')}</div><div>${esc(datum)}</div></header>
  <section class="status ${ok ? 'ok' : 'nok'}">
    <strong>${trag ? (trag.ok ? `✔ Tragfähigkeit ermittelt: ${esc(trag.text)}` : '✖ Nicht nachweisbar – so nicht bauen') : ok ? (konstruktiv ? '✔ Maße passen – konstruktive Sicherung ohne Lastnachweis' : '✔ Alle Nachweise erfüllt') : '✖ Nicht nachgewiesen – so nicht bauen'}</strong>
    <span>${esc(e.titel)}${konstruktiv ? '' : ` · höchste Ausnutzung ${Number.isFinite(etaMax) ? Math.round(etaMax * 100) : '∞'} %`}</span>
  </section>
  ${fehler.length ? `<section class="meldungen fehler">${fehler.map((h) => `<p>✖ ${esc(h.text)}</p>`).join('')}</section>` : ''}
  ${warn.length ? `<section class="meldungen warnung">${warn.map((h) => `<p>⚠ ${esc(h.text)}</p>`).join('')}</section>` : ''}
  ${e.kennwerte.length ? `<section class="karte"><h3>Ergebnis</h3><dl class="kennwerte">${e.kennwerte.map((k) => `<dt>${esc(k.name)}</dt><dd>${esc(k.wert)}</dd>`).join('')}</dl></section>` : ''}
  ${e.zeichnungen.map((z) => `<figure class="karte skizze"><figcaption>${esc(z.titel)}</figcaption>${z.svg}</figure>`).join('')}
  ${e.zuschnitt.length ? `<section class="karte"><h3>Zuschnitt, Maße und Winkel</h3><ul class="liste-text">${e.zuschnitt.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
  ${e.bohrungen.length ? `<section class="karte"><h3>Bohrungen</h3><div class="tab-rahmen"><table class="tab"><thead><tr><th>Bauteil</th><th>Lage</th><th class="r">Ø mm</th><th>Tiefe</th><th class="r">Anzahl</th><th>Verbindungsmittel</th></tr></thead><tbody>${e.bohrungen.map((b) => `<tr><td>${esc(b.bauteil)}</td><td>${esc(b.lage)}</td><td class="r">${b.durchmesser}</td><td>${esc(b.tiefe)}</td><td class="r">${b.anzahl}</td><td>${esc(b.verbindungsmittel)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
  ${e.material.length ? `<section class="karte"><h3>Materialliste</h3><div class="tab-rahmen"><table class="tab"><thead><tr><th>Pos.</th><th>Bauteil</th><th>Querschnitt</th><th class="r">Länge</th><th class="r">Stück</th><th class="r">Gewicht je Stück</th><th class="r">Gewicht gesamt</th><th>Bemerkung</th></tr></thead><tbody>${e.material.map((p, i) => `<tr><td>${esc(p.pos)}</td><td>${esc(p.bezeichnung)}</td><td>${esc(p.querschnitt)}</td><td class="r">${p.laenge > 0 ? laenge(p.laenge, 3) : '–'}</td><td class="r">${p.anzahl > 0 ? p.anzahl : 'n. B.'}</td><td class="r">${zus.gewichtSpalten[i]?.[0] ?? '–'}</td><td class="r">${zus.gewichtSpalten[i]?.[1] ?? '–'}</td><td>${esc(p.bemerkung ?? '')}</td></tr>`).join('')}</tbody></table></div>${materialSumme(e.material)}
    <p class="gewicht-summe">Gewicht gesamt: Holz ${zahl(zus.gewichte.holz, 0)} kg, Stahlteile ${zahl(zus.gewichte.stahl, 0)} kg, zusammen <strong>${zahl(zus.gewichte.summe, 0)} kg</strong></p></section>` : ''}
  ${zus.vormontage ? `<section class="karte">${tabelleHtml(zus.vormontage).replace('<h4>', '<h3>').replace('</h4>', '</h3>')}</section>` : ''}
  ${zus.egs ? `<section class="karte">${tabelleHtml(zus.egs).replace('<h4>', '<h3>').replace('</h4>', '</h3>')}<button class="knopf" type="button" data-aktion="egslager">▦ EGS-Lager bearbeiten</button></section>` : ''}
  ${zus.schnitt.length ? `<section class="karte"><h3>Schnittplan</h3>${zus.schnitt.map((t) => tabelleHtml(t)).join('')}${zus.schnittText.map((t) => `<p class="hinweis">${esc(t)}</p>`).join('')}<button class="knopf" type="button" data-aktion="lager">▦ Holzlager bearbeiten</button></section>` : ''}
  ${zus.karten.length ? kartenHtml(zus.karten) : ''}
  ${e.montage.length ? `<section class="karte"><h3>Montageablauf</h3><ol class="liste-text">${e.montage.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></section>` : ''}
  ${e.nachweise.length ? `<section class="karte"><h3>Nachweise</h3><p class="hinweis">${NACHWEIS_ERKLAERUNG}</p><div class="tab-rahmen"><table class="tab nachweise"><thead><tr><th>Nachweis</th><th>Art</th><th class="r">vorhanden</th><th class="r">zulässig</th><th>Ausnutzung</th></tr></thead><tbody>${e.nachweise.map((n) => `<tr class="${ausnutzung(n) > 1 ? 'zu-hoch' : ''}"><td>${esc(n.titel)}<small>${esc(n.quelle)}${n.detail ? ' · ' + esc(n.detail) : ''}</small></td><td>${n.art}</td><td class="r">${fmtWert(n, n.ed)}</td><td class="r">${fmtWert(n, n.rd)}</td><td class="eta-zelle">${balken(ausnutzung(n))}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
  ${last ? lastHtml(last) : ''}
  ${info.length ? `<section class="karte"><h3>Hinweise</h3><ul class="liste-text">${info.map((h) => `<li>${esc(h.text)}</li>`).join('')}</ul></section>` : ''}
  <section class="karte haftung"><p><strong>Hilfsmittel für die Einsatzplanung.</strong> ${HAFTUNG}</p></section>`;
}

/** Zuschnittkarten je Bauteil (Issue #9) */
function kartenHtml(karten: Karte[]): string {
  const fertig = zustand.ausfuehrung[zustand.art].zuschnitt ?? {};
  const n = karten.filter((k) => fertig[k.pos]).length;
  return `<section class="karte zuschnittkarten" id="zuschnittkarten"><h3>Zuschnittkarten</h3>
    <p class="hinweis">Je Bauteil Skizze, Maße, Winkel, Sägeeinstellung und Bohrbild – dieselben Werte wie „Zuschnitt, Maße und Winkel“ und „Bohrungen“. Bohrungen sind schwarz, Anrisse rot gestrichelt; Maße ab dem links genannten Ende.</p>
    <p class="zk-stand" id="zk-stand">${n} von ${karten.length} Bauteilen zugeschnitten und gebohrt</p>
    <button class="knopf" type="button" data-aktion="karten-drucken">⎙ Zuschnittkarten drucken</button>
    ${karten.map((k) => `<article class="zkarte${fertig[k.pos] ? ' fertig' : ''}">
      <header><strong>${esc(k.pos)} · ${esc(k.bezeichnung)}</strong><span>${esc(k.querschnitt)} · ${k.anzahl} Stück</span></header>
      <div class="zk-skizze">${k.svg}</div>
      <dl class="kennwerte">${k.angaben.map((a) => `<dt>${esc(a.name)}</dt><dd>${esc(a.wert)}</dd>`).join('')}${k.rohlaenge ? `<dt>Rohholz (Schnittplan)</dt><dd>${esc(k.rohlaenge)}</dd>` : ''}</dl>
      ${k.bohrText ? `<p class="zk-text">${esc(k.bohrText)}</p>` : ''}${k.hinweis ? `<p class="hinweis">${esc(k.hinweis)}</p>` : ''}
      <label class="zk-ok"><input type="checkbox" data-zk="${esc(k.pos)}"${fertig[k.pos] ? ' checked' : ''}> zugeschnitten und gebohrt</label>
    </article>`).join('')}</section>`;
}

function zusatzpruefung(e: Ergebnis): void {
  const w = zustand.werte[zustand.art];
  if ((zustand.art === 'decke' || zustand.art === 'kreuz' || zustand.art === 'schraeg') && w.deckenart === 'holz' && Number(w.eigenlast) <= 0 && !(zustand.art === 'kreuz' && w.lastart === 'direkt')) {
    e.hinweise.unshift({ stufe: 'fehler', text: 'Eigenlast der Decke fehlt – bitte unter „Lastermittlung“ eingeben.' });
  }
}

/** zuletzt berechnetes Ergebnis; null, wenn die Berechnung nicht möglich war */
let letztes: (Rechnung & { zusatz: Zusatz }) | null = null;

function zusatzFuer(e: Ergebnis): Zusatz {
  const w = zustand.werte[zustand.art];
  return zusatzBerechnen(e, String(w.holz ?? 'C24') as HolzId, Number(w.nkl ?? 2) as Nkl, lager.hoelzer, lager.ein, egsLager);
}

function berechnen(): void {
  letztes = null;
  try {
    const r = rechne(zustand.art, zustand.werte[zustand.art]);
    zusatzpruefung(r.ergebnis);
    const zusatz = zusatzFuer(r.ergebnis);
    $('#ergebnis').innerHTML = ergebnisHtml(r, zusatz);
    letztes = { ...r, zusatz };
    $('#vergleich').innerHTML = vergleichHtml(r);
    $('#vergleich').hidden = !variantenDerArt().length;
  } catch (err) {
    $('#ergebnis').innerHTML = `<section class="status nok"><strong>Berechnung nicht möglich</strong><span>${esc(err instanceof Error ? err.message : String(err))}</span></section>`;
    $('#vergleich').hidden = true;
  }
  ausfuehrungZeichnen();
}

// ---------- Einsatzführung / Ausführung (Issue #6) ----------
function aktuelleAusfuehrung(): AusfuehrungDaten | null {
  if (!letztes) return null;
  const ps = letzterPlanstand();
  return ausfuehrungDaten(
    letztes.ergebnis,
    zustand.ausfuehrung[zustand.art],
    zustand.gruppen,
    ps ? `${ps.name} (${zeitText(ps.erstellt)})` : '',
    ps ? aenderungen(zustand.art, { ...standardwerte(ps.art), ...ps.werte }, zustand.werte[zustand.art]) : []
  );
}

function standHtml(d: AusfuehrungDaten): string {
  const p = d.stand.gesamt ? Math.round((d.stand.erledigt / d.stand.gesamt) * 100) : 0;
  return `<div class="fortschritt"><span class="eta gruen"><span style="width:${p}%"></span></span><strong>${esc(standText(d.stand))}</strong></div>
    ${d.stand.materialFehlt.length ? `<p class="hinweis">Noch nicht bereitgestellt: ${d.stand.materialFehlt.length} Position(en).</p>` : d.stand.gesamt ? '<p class="hinweis">Alles Material bereitgestellt.</p>' : ''}`;
}

function ausfuehrungZeichnen(): void {
  const box = $('#ausfuehrung');
  const d = aktuelleAusfuehrung();
  if (!d || !letztes) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const e = letztes.ergebnis;
  const a = zustand.ausfuehrung[zustand.art];
  const gOpt = (wert: string): string => `<option value="">–</option>${zustand.gruppen.map((g) => `<option value="${esc(g.id)}"${g.id === wert ? ' selected' : ''}>${esc(g.name || 'ohne Namen')}</option>`).join('')}`;
  const ps = letzterPlanstand();
  box.innerHTML = `<h3>Ausführung</h3>
    <p class="hinweis">Für Einsatzleitung und Ablösung: Gruppen zuordnen, Fortschritt und Materialbereitstellung abhaken, Planstand festschreiben. Der Stand geht mit dem Montageplan ins Einsatztagebuch.</p>
    <div id="af-stand">${standHtml(d)}</div>
    <h4>Gruppen</h4>
    <div class="gruppen">${zustand.gruppen.map((g) => `<div class="gruppe-zeile"><input type="text" data-af="gname" data-id="${esc(g.id)}" value="${esc(g.name)}" placeholder="z. B. B-Gruppe 1" aria-label="Name der Gruppe" maxlength="40"><input type="text" data-af="gstaerke" data-id="${esc(g.id)}" value="${esc(g.staerke)}" placeholder="Stärke 0/1/8/9" aria-label="Stärke" maxlength="15"><button class="knopf-flach" type="button" data-af-loeschen="${esc(g.id)}" aria-label="Gruppe löschen" title="Löschen">✕</button></div>`).join('')}</div>
    <button class="knopf" type="button" data-aktion="gruppe">＋ Gruppe hinzufügen</button>
    <h4>Montageschritte</h4>
    <div class="tab-rahmen"><table class="tab af-tab"><thead><tr><th>Nr.</th><th>Schritt</th><th>Gruppe</th><th>Status</th><th>Bemerkung</th></tr></thead><tbody>
    ${e.montage.map((t, i) => {
      const s = a.schritte[t];
      return `<tr class="st-${s?.status ?? 'offen'}"><td>${i + 1}</td><td>${esc(t)}</td><td><select data-af="sgruppe" data-schritt="${i}">${gOpt(s?.gruppe ?? '')}</select></td><td><select data-af="sstatus" data-schritt="${i}">${(Object.keys(STATUS_TEXT) as Status[]).map((k) => `<option value="${k}"${(s?.status ?? 'offen') === k ? ' selected' : ''}>${STATUS_TEXT[k]}</option>`).join('')}</select></td><td><input type="text" data-af="sbem" data-schritt="${i}" value="${esc(s?.bem ?? '')}" maxlength="120" aria-label="Bemerkung"></td></tr>`;
    }).join('')}</tbody></table></div>
    <h4>Materialbereitstellung</h4>
    <div class="tab-rahmen"><table class="tab af-tab"><thead><tr><th>Pos.</th><th>Bauteil</th><th class="r">Stück</th><th>bereit</th><th>Gruppe</th></tr></thead><tbody>
    ${e.material.map((p) => `<tr><td>${esc(p.pos)}</td><td>${esc(p.bezeichnung)}</td><td class="r">${p.anzahl > 0 ? p.anzahl : 'n. B.'}</td><td><input type="checkbox" data-af="mbereit" data-pos="${esc(p.pos)}"${a.material[p.pos]?.bereit ? ' checked' : ''} aria-label="${esc(p.pos)} bereitgestellt"></td><td><select data-af="mgruppe" data-pos="${esc(p.pos)}">${gOpt(a.material[p.pos]?.gruppe ?? '')}</select></td></tr>`).join('')}</tbody></table></div>
    <label class="feld"><span>Hinweise für die Ablösung / offene Aufgaben</span><textarea data-af="abloesung" rows="3" maxlength="1500">${esc(a.abloesung)}</textarea></label>
    <h4>Planstand</h4>
    ${ps ? `<p>Letzter Planstand: <strong>📌 ${esc(ps.name)}</strong> vom ${esc(zeitText(ps.erstellt))}</p>${d.aenderungen.length ? `<div class="tab-rahmen"><table class="tab"><thead><tr><th>Eingabe</th><th>Planstand</th><th>jetzt</th></tr></thead><tbody>${d.aenderungen.map((x) => `<tr class="abweichend"><td>${esc(x.feld)}</td><td>${esc(x.alt)}</td><td>${esc(x.neu)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="hinweis">Keine Änderungen der Eingaben seit diesem Planstand.</p>'}` : '<p class="hinweis">Noch kein Planstand festgeschrieben.</p>'}
    <div class="aktionen"><button class="knopf" type="button" data-aktion="planstand">📌 Planstand festschreiben</button><button class="knopf gefahr" type="button" data-aktion="af-reset">Ausführungsstand zurücksetzen</button></div>`;
}

function ausfuehrungAenderung(ev: Event): void {
  const el = ev.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  const typ = el.dataset.af;
  if (!typ || !letztes) return;
  const a = zustand.ausfuehrung[zustand.art];
  const schritt = el.dataset.schritt !== undefined ? letztes.ergebnis.montage[Number(el.dataset.schritt)] : undefined;
  const pos = el.dataset.pos;
  const sch = (t: string): { status: Status; gruppe: string; bem: string } => (a.schritte[t] ??= { status: 'offen', gruppe: '', bem: '' });
  const mat = (p: string): { bereit: boolean; gruppe: string } => (a.material[p] ??= { bereit: false, gruppe: '' });
  const g = zustand.gruppen.find((x) => x.id === el.dataset.id);
  switch (typ) {
    case 'gname':
      if (g) g.name = el.value.trim();
      break;
    case 'gstaerke':
      if (g) g.staerke = el.value.trim();
      break;
    case 'sgruppe':
      if (schritt) sch(schritt).gruppe = el.value;
      break;
    case 'sstatus':
      if (schritt) {
        sch(schritt).status = el.value as Status;
        el.closest('tr')?.setAttribute('class', `st-${el.value}`);
      }
      break;
    case 'sbem':
      if (schritt) sch(schritt).bem = el.value.trim();
      break;
    case 'mbereit':
      if (pos) mat(pos).bereit = (el as HTMLInputElement).checked;
      break;
    case 'mgruppe':
      if (pos) mat(pos).gruppe = el.value;
      break;
    case 'abloesung':
      a.abloesung = el.value;
      break;
  }
  sichern();
  const d = aktuelleAusfuehrung();
  if (d) $('#af-stand').innerHTML = standHtml(d);
  // Gruppennamen erscheinen in den Auswahllisten
  if (typ === 'gname') ausfuehrungZeichnen();
}

function ausfuehrungKlick(ev: Event): void {
  const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-aktion], [data-af-loeschen]');
  if (!t) return;
  const loeschen = t.dataset.afLoeschen;
  if (loeschen) {
    zustand.gruppen = zustand.gruppen.filter((g) => g.id !== loeschen);
    for (const a of Object.values(zustand.ausfuehrung)) {
      for (const s of Object.values(a.schritte)) if (s.gruppe === loeschen) s.gruppe = '';
      for (const m of Object.values(a.material)) if (m.gruppe === loeschen) m.gruppe = '';
    }
  } else if (t.dataset.aktion === 'gruppe') {
    zustand.gruppen.push({ id: neueId(), name: `Gruppe ${zustand.gruppen.length + 1}`, staerke: '' });
  } else if (t.dataset.aktion === 'planstand') {
    const name = `Planstand ${variantenDerArt().filter((v) => v.planstand).length + 1}`;
    varianteSpeichern(name, true);
    melden(`📌 ${name} festgeschrieben.`);
    berechnen();
    return;
  } else if (t.dataset.aktion === 'af-reset') {
    if (!window.confirm('Fortschritt, Materialbereitstellung und Hinweise dieser Abstützart zurücksetzen? Gruppen und Planstände bleiben erhalten.')) return;
    zustand.ausfuehrung[zustand.art] = leereAusfuehrung();
    sichern();
    berechnen();
    return;
  } else if (t.dataset.aktion === 'karten-drucken') {
    document.body.classList.add('druck-karten');
    window.print();
    return;
  } else if (t.dataset.aktion === 'lager') {
    lagerOeffnen();
  } else if (t.dataset.aktion === 'egslager') {
    egsLagerOeffnen();
    return;
  } else return;
  sichern();
  ausfuehrungZeichnen();
}

// ---------- Geführte Eingabe (Issue #8, Variante B) ----------
let asSchritt = 0;

function asFeldHtml(f: Feld, w: Record<string, Wert>): string {
  const hilfe = f.hilfe ? `<small>${esc(f.hilfe)}</small>` : '';
  const wahl = f.typ === 'check' ? ([['true', 'ja'], ['false', 'nein']] as [string, string][]) : f.typ === 'auswahl' && (f.optionen?.length ?? 0) <= 4 ? f.optionen! : null;
  if (wahl) {
    return `<div class="feld as-wahl"><span>${esc(f.label)}</span><div class="as-knoepfe" role="group" aria-label="${esc(f.label)}">${wahl
      .map(([v, t]) => `<button type="button" class="as-opt" data-as-id="${f.id}" data-as-wert="${esc(v)}" aria-pressed="${String(w[f.id]) === v}">${esc(t)}</button>`)
      .join('')}</div>${hilfe}</div>`;
  }
  return feldHtml(f, w, true).replace('data-id=', 'data-as-id=');
}

function assistentZeichnen(): void {
  const art = zustand.art;
  const w = zustand.werte[art];
  const schritte = SCHRITTE[art];
  asSchritt = Math.min(Math.max(asSchritt, 0), schritte.length - 1);
  const s = schritte[asSchritt]!;
  const alle = FORMULARE[art].flatMap((g) => (g.wenn && !g.wenn(w) ? [] : g.felder));
  const teile = s.felder
    .map((id) => {
      if (id.startsWith('qs:')) {
        const q = QUERSCHNITTE[art].find((x) => `qs:${x.key}` === id);
        return q && qsAktiv(q, w) ? qsHtml(art, q, w, 'data-as-qs') : '';
      }
      const f = alle.find((x) => x.id === id);
      return f && feldSichtbar(art, f, w) ? asFeldHtml(f, w) : '';
    })
    .filter(Boolean);
  $('#as-schritte').innerHTML = schritte
    .map((x, i) => `<li><button type="button" class="as-chip${i === asSchritt ? ' aktiv' : ''}" data-as-schritt="${i}"${i === asSchritt ? ' aria-current="step"' : ''}>${i + 1}&nbsp;${esc(x.titel)}</button></li>`)
    .join('');
  $('#as-inhalt').innerHTML = `<p class="as-frage">${esc(s.frage)}</p>${teile.length ? `<div class="felder">${teile.join('')}</div>` : '<p class="hinweis">Mit der bisherigen Wahl ist in diesem Schritt nichts einzugeben.</p>'}`;
  $('#as-zurueck').hidden = asSchritt === 0;
  $('#as-weiter').hidden = asSchritt === schritte.length - 1;
}

function assistentInit(): void {
  const dlg = $<HTMLDialogElement>('#dlg-assistent');
  let zumErgebnis = false;
  const neu = (): void => {
    sichern();
    spaeter();
    assistentZeichnen();
  };
  $('#formular').addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement).closest('#btn-assistent')) {
      asSchritt = 0;
      zumErgebnis = false;
      assistentZeichnen();
      dlg.showModal();
    }
  });
  dlg.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const chip = t.closest<HTMLElement>('[data-as-schritt]');
    const opt = t.closest<HTMLElement>('.as-opt');
    const w = zustand.werte[zustand.art];
    if (chip) {
      asSchritt = Number(chip.dataset.asSchritt);
      assistentZeichnen();
    } else if (opt?.dataset.asId) {
      const f = FORMULARE[zustand.art].flatMap((g) => g.felder).find((x) => x.id === opt.dataset.asId);
      if (!f) return;
      w[f.id] = f.typ === 'check' ? opt.dataset.asWert === 'true' : String(opt.dataset.asWert);
      neu();
    } else if (t.id === 'as-zurueck') {
      asSchritt--;
      assistentZeichnen();
    } else if (t.id === 'as-weiter') {
      asSchritt++;
      assistentZeichnen();
    } else if (t.id === 'as-fertig') {
      zumErgebnis = true;
      dlg.close();
    }
  });
  const eingabe = (ev: Event, fertig: boolean): void => {
    const el = ev.target as HTMLInputElement | HTMLSelectElement;
    const w = zustand.werte[zustand.art];
    if (el.dataset.asQs) {
      qsWaehlen(zustand.art, el.dataset.asQs, el.value);
      neu();
      return;
    }
    const id = el.dataset.asId;
    if (!id) return;
    if (el instanceof HTMLInputElement && el.type === 'number') {
      if (!Number.isFinite(el.valueAsNumber)) return;
      w[id] = el.valueAsNumber;
    } else w[id] = el.value;
    if (fertig) neu();
    else spaeter();
  };
  dlg.addEventListener('input', (ev) => eingabe(ev, false));
  dlg.addEventListener('change', (ev) => eingabe(ev, true));
  dlg.addEventListener('close', () => {
    zeigeFormular();
    berechnen();
    if (zumErgebnis) $('#ergebnis').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// ---------- Holzlager-Dialog (Issue #5) ----------
function lagerZeichnen(): void {
  $('#lager-liste').innerHTML = lager.hoelzer.length
    ? `<div class="tab-rahmen"><table class="tab lager-tab"><thead><tr><th>Breite cm</th><th>Höhe cm</th><th>Länge cm</th><th>Anzahl</th><th>Bemerkung</th><th></th></tr></thead><tbody>${lager.hoelzer
        .map((h) => `<tr><td><input type="number" inputmode="decimal" min="1" step="1" data-lg="b" data-id="${esc(h.id)}" value="${h.b}" aria-label="Breite"></td><td><input type="number" inputmode="decimal" min="1" step="1" data-lg="h" data-id="${esc(h.id)}" value="${h.h}" aria-label="Höhe"></td><td><input type="number" inputmode="decimal" min="10" step="5" data-lg="laenge" data-id="${esc(h.id)}" value="${Math.round(h.laenge * 1000) / 10}" aria-label="Länge"></td><td><input type="number" inputmode="numeric" min="0" step="1" data-lg="anzahl" data-id="${esc(h.id)}" value="${h.anzahl}" aria-label="Anzahl"></td><td><input type="text" data-lg="bemerkung" data-id="${esc(h.id)}" value="${esc(h.bemerkung)}" maxlength="60" aria-label="Bemerkung"></td><td><button class="knopf-flach" type="button" data-lg-loeschen="${esc(h.id)}" aria-label="Löschen" title="Löschen">✕</button></td></tr>`)
        .join('')}</tbody></table></div>`
    : '<p class="hinweis">Noch keine Hölzer im Lager.</p>';
  ($('#lg-fuge') as HTMLInputElement).value = String(lager.ein.fuge);
  ($('#lg-bestell') as HTMLInputElement).value = lager.ein.bestelllaengen.map((x) => (Math.round(x * 1000) / 10).toLocaleString('de-DE')).join('; ');
  ($('#lg-trag') as HTMLInputElement).value = String(lager.ein.tragelast);
}

function lagerOeffnen(): void {
  lagerZeichnen();
  $<HTMLDialogElement>('#dlg-lager').showModal();
}

function lagerInit(): void {
  const dlg = $<HTMLDialogElement>('#dlg-lager');
  $('#btn-lager').addEventListener('click', lagerOeffnen);
  $('#lg-schliessen').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => berechnen());
  $('#lg-neu').addEventListener('click', () => {
    const letzt = lager.hoelzer[lager.hoelzer.length - 1];
    lager.hoelzer.push({ id: neueId(), b: letzt?.b ?? 12, h: letzt?.h ?? 12, laenge: letzt?.laenge ?? 4, anzahl: 1, bemerkung: '' });
    lagerSichern();
    lagerZeichnen();
  });
  dlg.addEventListener('change', (ev) => {
    const el = ev.target as HTMLInputElement;
    if (el.id === 'lg-fuge') lager.ein.fuge = Math.max(0, Number(el.value) || 0);
    else if (el.id === 'lg-trag') lager.ein.tragelast = Math.max(1, Number(el.value) || 25);
    else if (el.id === 'lg-bestell') lager.ein.bestelllaengen = el.value.split(/[;\s]+/).map((x) => Number(x.replace(',', '.')) / 100).filter((x) => x > 0); // Eingabe cm, intern m
    else {
      const h = lager.hoelzer.find((x) => x.id === el.dataset.id);
      const k = el.dataset.lg as keyof Lagerholz | undefined;
      if (!h || !k) return;
      if (k === 'bemerkung') h.bemerkung = el.value;
      else if (k === 'laenge') h.laenge = Math.max(0, Number(el.value) || 0) / 100; // Eingabe cm, intern m
      else if (k !== 'id') h[k] = Math.max(0, Number(el.value) || 0);
    }
    lagerSichern();
  });
  dlg.addEventListener('click', (ev) => {
    const id = (ev.target as HTMLElement).closest<HTMLElement>('[data-lg-loeschen]')?.dataset.lgLoeschen;
    if (!id) return;
    lager.hoelzer = lager.hoelzer.filter((h) => h.id !== id);
    lagerSichern();
    lagerZeichnen();
  });
  csvKnoepfe('lg', 'holzlager', BEISPIEL_HOLZLAGER, holzlagerAusCsv, () => holzlagerZuCsv(lager.hoelzer), (e, ersetzen) => {
    lager.hoelzer = ersetzen ? e : [...lager.hoelzer, ...e];
    lagerSichern();
    lagerZeichnen();
  });
}

// ---------- EGS-Lager-Dialog (Issue #19) ----------
function egsLagerZeichnen(): void {
  $('#egs-liste').innerHTML = egsLager.length
    ? `<div class="tab-rahmen"><table class="tab lager-tab"><thead><tr><th>Teil</th><th>Anzahl</th><th>Bemerkung</th><th></th></tr></thead><tbody>${egsLager
        .map((t) => `<tr><td><input type="text" list="egs-teile" data-egs="teil" data-id="${esc(t.id)}" value="${esc(t.teil)}" maxlength="80" aria-label="Teil"></td><td><input type="number" inputmode="numeric" min="0" step="1" data-egs="anzahl" data-id="${esc(t.id)}" value="${t.anzahl}" aria-label="Anzahl"></td><td><input type="text" data-egs="bemerkung" data-id="${esc(t.id)}" value="${esc(t.bemerkung)}" maxlength="60" aria-label="Bemerkung"></td><td><button class="knopf-flach" type="button" data-egs-loeschen="${esc(t.id)}" aria-label="Löschen" title="Löschen">✕</button></td></tr>`)
        .join('')}</tbody></table></div>`
    : '<p class="hinweis">Noch keine EGS-Teile im Lager.</p>';
}

function egsLagerOeffnen(): void {
  egsLagerZeichnen();
  $<HTMLDialogElement>('#dlg-egslager').showModal();
}

function egsLagerInit(): void {
  const dlg = $<HTMLDialogElement>('#dlg-egslager');
  $('#egs-teile').innerHTML = EGS_TEILE.map((t) => `<option value="${esc(t)}"></option>`).join('');
  $('#btn-egslager').addEventListener('click', egsLagerOeffnen);
  $('#egs-schliessen').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => berechnen());
  $('#egs-neu').addEventListener('click', () => {
    egsLager.push({ id: neueId(), teil: '', anzahl: 0, bemerkung: '' });
    egsLagerSichern();
    egsLagerZeichnen();
    dlg.querySelector<HTMLInputElement>('#egs-liste tr:last-child input')?.focus();
  });
  dlg.addEventListener('change', (ev) => {
    const el = ev.target as HTMLInputElement;
    const t = egsLager.find((x) => x.id === el.dataset.id);
    const k = el.dataset.egs;
    if (!t || !k) return;
    if (k === 'anzahl') t.anzahl = Math.max(0, Math.round(Number(el.value) || 0));
    else if (k === 'teil') t.teil = el.value.trim();
    else t.bemerkung = el.value;
    egsLagerSichern();
  });
  dlg.addEventListener('click', (ev) => {
    const id = (ev.target as HTMLElement).closest<HTMLElement>('[data-egs-loeschen]')?.dataset.egsLoeschen;
    if (!id) return;
    egsLager = egsLager.filter((x) => x.id !== id);
    egsLagerSichern();
    egsLagerZeichnen();
  });
  csvKnoepfe('egs', 'egs-lager', BEISPIEL_EGSLAGER, egsLagerAusCsv, () => egsLagerZuCsv(egsLager.filter((x) => x.teil)), (e, ersetzen) => {
    egsLager = ersetzen ? e : [...egsLager, ...e];
    egsLagerSichern();
    egsLagerZeichnen();
  });
}

let timer: ReturnType<typeof setTimeout> | undefined;
function spaeter(): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    sichern();
    berechnen();
  }, 150);
}

// ---------- Übergabe an das Einsatztagebuch (Issue #2) ----------
let toastZeit = 0;
function melden(text: string, dauer = 3500): void {
  const m = $('#toast');
  m.textContent = text;
  m.classList.add('sichtbar');
  clearTimeout(toastZeit);
  toastZeit = window.setTimeout(() => m.classList.remove('sichtbar'), dauer);
}

/** PDF des Stands von jetzt */
async function montageplan(): Promise<Uint8Array> {
  // letzte Eingabe übernehmen, falls die Neuberechnung noch aussteht
  clearTimeout(timer);
  sichern();
  berechnen();
  if (!letztes) throw new Error('Die Berechnung ist mit diesen Eingaben nicht möglich – es gibt keinen Montageplan zum Übergeben.');
  const { ergebnis, last, zusatz } = letztes;
  const art = ARTEN.find((a) => a.id === zustand.art)!.titel;
  const einsatzstelle = zustand.einsatz.trim();
  const skizzen = [];
  for (const z of ergebnis.zeichnungen) skizzen.push({ titel: z.titel, png: await skizzeAlsPng(z.svg) });
  const kartenBilder: Record<string, Uint8Array> = {};
  for (const k of zusatz.karten) kartenBilder[k.pos] = await skizzeAlsPng(k.svg, 1400);
  const fertig = zustand.ausfuehrung[zustand.art].zuschnitt ?? {};
  return pdfErzeugen({ einsatzstelle, art, ergebnis, last, erstellt: new Date(), skizzen, zusatz, kartenBilder, zugeschnitten: zusatz.karten.filter((k) => fertig[k.pos]).map((k) => k.pos), ausfuehrung: aktuelleAusfuehrung() ?? undefined });
}

function etbInit(): void {
  const knopf = $<HTMLButtonElement>('#btn-etb');
  const bruecke = new EtbBruecke(() => {
    const einsatz = bruecke.tabs[0]?.einsatz;
    knopf.title = bruecke.vorhanden
      ? `Einsatztagebuch ist bereits geöffnet${einsatz ? ` („${einsatz}“)` : ''} – der Montageplan geht in diesen Tab.`
      : 'Öffnet das Einsatztagebuch in einem neuen Tab.';
  });
  const mitKnopf = async (f: () => Promise<void>): Promise<void> => {
    if (knopf.disabled) return;
    knopf.disabled = true;
    try {
      await f();
    } catch (e) {
      melden(e instanceof Error ? e.message : String(e), 8000);
    } finally {
      knopf.disabled = false;
    }
  };
  const ergebnisMelden = (r: { ok: boolean; text: string }, zusatz = ''): void => melden(`${r.ok ? '✓' : '⚠'} ${r.text}${r.ok ? zusatz : ''}`, 10000);

  async function uebergeben(aufDiesemGeraet = false): Promise<void> {
    if (anderesGeraet.gekoppelt && !aufDiesemGeraet) return anderesGeraet.uebergeben(montageplan);
    if (bruecke.vorhanden) {
      melden('Montageplan wird an das geöffnete Einsatztagebuch übergeben …');
      const r = await bruecke.senden(await montageplan());
      if (r) ergebnisMelden(r, ' Das Einsatztagebuch ist bereits in einem Tab geöffnet – bitte dorthin wechseln.');
      else melden('Das Einsatztagebuch ist nicht mehr geöffnet. Bitte noch einmal „→ An ETB übergeben“ tippen – es öffnet sich dann neu.', 8000);
      return;
    }
    // Fenster direkt im Klick öffnen, sonst blockiert der Browser das Pop-up
    const w = window.open(`${ETB_ADRESSE}#abstuetzung-empfang`, ETB_FENSTER);
    if (!w) throw new Error('Das Einsatztagebuch konnte nicht geöffnet werden (Pop-up blockiert?). Bitte Pop-ups für diese Seite erlauben.');
    melden('Einsatztagebuch wird geöffnet …');
    ergebnisMelden(await anEtbUebergeben(w, montageplan().then((bytes) => ({ name: 'Montageplan.pdf', bytes }))));
  }
  const anderesGeraet = etbGeraet({ app: 'abstuetzung', melden, lokal: () => void mitKnopf(() => uebergeben(true)) });
  knopf.addEventListener('click', () => void mitKnopf(() => uebergeben()));
}

// ---------- Ereignisse ----------
function init(): void {
  $('#arten').innerHTML = ARTEN.map((a) => `<button data-art="${a.id}" title="${esc(a.text)}"><strong>${esc(a.kurz)}</strong><small>${esc(a.text)}</small></button>`).join('');
  $('#arten').addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('button[data-art]');
    if (!b) return;
    zustand.art = b.dataset.art as ArtId;
    sichern();
    zeigeFormular();
    berechnen();
  });
  const form = $('#formular');
  const aenderung = (ev: Event): void => {
    const el = ev.target as HTMLInputElement | HTMLSelectElement;
    if (el.id === 'einsatz') {
      zustand.einsatz = el.value;
      spaeter();
      return;
    }
    if (el.dataset.qs) {
      qsWaehlen(zustand.art, el.dataset.qs, el.value);
      sichtbarkeitAktualisieren();
      spaeter();
      return;
    }
    const id = el.dataset.id;
    if (!id) return;
    const w = zustand.werte[zustand.art];
    if (el instanceof HTMLInputElement && el.type === 'checkbox') w[id] = el.checked;
    else if (el instanceof HTMLInputElement && el.type === 'number') {
      const v = el.valueAsNumber;
      if (!Number.isFinite(v)) return;
      w[id] = v;
    } else w[id] = el.value;
    sichtbarkeitAktualisieren();
    spaeter();
  };
  form.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const laden = t.closest<HTMLElement>('[data-laden]')?.dataset.laden;
    const weg = t.closest<HTMLElement>('[data-loeschen]')?.dataset.loeschen;
    if (t.id === 'btn-variante') {
      const feld = $<HTMLInputElement>('#var-name');
      const name = feld.value.trim() || `Variante ${variantenDerArt().filter((v) => !v.planstand).length + 1}`;
      varianteSpeichern(name, false);
      melden(`Variante „${name}“ gespeichert.`);
      berechnen();
    } else if (laden) {
      const v = zustand.varianten.find((x) => x.id === laden);
      if (!v) return;
      zustand.werte[v.art] = { ...standardwerte(v.art), ...v.werte };
      sichern();
      zeigeFormular();
      berechnen();
      melden(`„${v.name}“ geladen.`);
    } else if (weg) {
      const v = zustand.varianten.find((x) => x.id === weg);
      if (!v || !window.confirm(`„${v.name}“ löschen?`)) return;
      zustand.varianten = zustand.varianten.filter((x) => x.id !== weg);
      sichern();
      variantenNeuZeichnen();
      berechnen();
    }
  });
  form.addEventListener('toggle', (ev) => {
    if ((ev.target as HTMLElement).id === 'weitere') weitereOffen = (ev.target as HTMLDetailsElement).open;
  }, true);
  form.addEventListener('input', (ev) => {
    if ((ev.target as HTMLElement).id !== 'var-name') aenderung(ev);
  });
  form.addEventListener('change', (ev) => {
    const el = ev.target as HTMLElement;
    if (el.id === 'var-name') return;
    aenderung(ev);
    if (el.dataset.id === 'modus') zeigeFormular();
  });
  const af = $('#ausfuehrung');
  af.addEventListener('change', ausfuehrungAenderung);
  af.addEventListener('click', ausfuehrungKlick);
  $('#ergebnis').addEventListener('click', ausfuehrungKlick);
  $('#ergebnis').addEventListener('change', (ev) => {
    const el = ev.target as HTMLInputElement;
    const pos = el.dataset.zk;
    if (!pos || !letztes) return;
    const a = zustand.ausfuehrung[zustand.art];
    (a.zuschnitt ??= {})[pos] = el.checked;
    sichern();
    el.closest('.zkarte')?.classList.toggle('fertig', el.checked);
    const n = letztes.zusatz.karten.filter((k) => a.zuschnitt?.[k.pos]).length;
    $('#zk-stand').textContent = `${n} von ${letztes.zusatz.karten.length} Bauteilen zugeschnitten und gebohrt`;
    const d = aktuelleAusfuehrung();
    if (d && document.querySelector('#af-stand')) $('#af-stand').innerHTML = standHtml(d);
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('druck-karten'));
  lagerInit();
  egsLagerInit();
  assistentInit();
  form.addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement).id === 'btn-standard') {
      zustand.werte[zustand.art] = standardwerte(zustand.art);
      sichern();
      zeigeFormular();
      berechnen();
    }
  });
  $('#btn-drucken').addEventListener('click', () => window.print());
  zeigeFormular();
  berechnen();
  etbInit();
  if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}

init();
