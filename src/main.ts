import './style.css';
import './thema';
import { ARTEN, FORMULARE, standardwerte, type ArtId, type Feld, type Wert } from './formular';
import { rechne } from './rechnen';
import { ausnutzung, gesamtOk, zahl, type Ergebnis, type Position } from './bemessung/typen';
import { HAFTUNG, NACHWEIS_ERKLAERUNG, VERSCHNITT, fmtWert, holzbedarf } from './darstellung';
import { ETB_ADRESSE, ETB_FENSTER, EtbBruecke, anEtbUebergeben } from './etb';
import { etbGeraet } from './geraete';
import type { Flaechenlast } from './bemessung/lasten';

// ---------- Zustand ----------
const SPEICHER = 'tz-abstuetzen-v1';
interface Zustand {
  art: ArtId;
  einsatz: string;
  werte: Record<ArtId, Record<string, Wert>>;
}

function laden(): Zustand {
  const z: Zustand = { art: 'decke', einsatz: '', werte: { decke: standardwerte('decke'), kreuz: standardwerte('kreuz'), wand: standardwerte('wand'), spreize: standardwerte('spreize'), schraeg: standardwerte('schraeg') } };
  try {
    const roh = localStorage.getItem(SPEICHER);
    if (roh) {
      const g = JSON.parse(roh) as Partial<Zustand>;
      if (g.art && ARTEN.some((a) => a.id === g.art)) z.art = g.art;
      if (typeof g.einsatz === 'string') z.einsatz = g.einsatz;
      for (const a of ARTEN) Object.assign(z.werte[a.id], g.werte?.[a.id] ?? {});
    }
  } catch {
    /* Speicher nicht verfügbar */
  }
  return z;
}
const zustand = laden();
function sichern(): void {
  try {
    localStorage.setItem(SPEICHER, JSON.stringify(zustand));
  } catch {
    /* ignorieren */
  }
}

function $<T extends Element = HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error('Element fehlt: ' + sel);
  return el;
}
const esc = (s: string | number): string => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- Formular ----------
function feldHtml(f: Feld, w: Record<string, Wert>): string {
  const sichtbar = !f.wenn || f.wenn(w);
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
    `<section class="karte"><label class="feld"><span>Einsatzstelle / Objekt (erscheint auf dem Montageplan)</span><input type="text" id="einsatz" value="${esc(zustand.einsatz)}" autocomplete="off"></label></section>` +
    FORMULARE[art]
      .map((g) => `<section class="karte"><h2>${esc(g.titel)}</h2>${g.hinweis ? `<p class="hinweis">${esc(g.hinweis)}</p>` : ''}<div class="felder">${g.felder.map((f) => feldHtml(f, w)).join('')}</div></section>`)
      .join('') +
    `<section class="karte"><button class="knopf" id="btn-standard">Eingaben dieser Abstützart zurücksetzen</button></section>`;
  document.querySelectorAll('.art-wahl button').forEach((b) => b.classList.toggle('aktiv', (b as HTMLElement).dataset.art === art));
}

function sichtbarkeitAktualisieren(): void {
  const art = zustand.art;
  const w = zustand.werte[art];
  const alle = FORMULARE[art].flatMap((g) => g.felder);
  document.querySelectorAll<HTMLElement>('#formular [data-id]').forEach((el) => {
    const f = alle.find((x) => x.id === el.dataset.id);
    const lab = el.closest('label');
    if (f && lab) lab.hidden = !!f.wenn && !f.wenn(w);
  });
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
  const zeilen = holz.map((h) => `<tr><td>${esc(h.querschnitt)}</td><td class="r">${zahl(h.lfm, 1)} m</td><td class="r">${zahl(h.vol, 3)} m³</td></tr>`);
  return `<h4>Holzbedarf je Querschnitt (ohne Verschnitt)</h4><table class="tab"><thead><tr><th>Querschnitt</th><th class="r">laufende Meter</th><th class="r">Volumen</th></tr></thead><tbody>${zeilen.join('')}<tr class="summe"><td>Summe</td><td></td><td class="r">${zahl(gesamt, 3)} m³</td></tr></tbody></table><p class="hinweis">${VERSCHNITT}</p>`;
}

function lastHtml(l: Flaechenlast): string {
  return `<section class="karte"><h3>Lastermittlung</h3><table class="tab"><tbody>${l.aufschluesselung.map((a) => `<tr><td>${esc(a.name)}</td><td class="r">${zahl(a.wert)} kN/m²</td></tr>`).join('')}
    <tr class="summe"><td>g_k (ständig) / q_k (veränderlich)</td><td class="r">${zahl(l.gk)} / ${zahl(l.qk)} kN/m²</td></tr>
    <tr><td>Gebrauchslast g_k + q_k</td><td class="r">${zahl(l.ek)} kN/m²</td></tr>
    <tr><td>Bemessungslast 1,35 g_k + 1,5 q_k</td><td class="r">${zahl(l.ed)} kN/m²</td></tr></tbody></table></section>`;
}

function ergebnisHtml(e: Ergebnis, last?: Flaechenlast): string {
  const ok = gesamtOk(e);
  const etaMax = Math.max(0, ...e.nachweise.filter((n) => n.art !== 'Geometrie').map(ausnutzung));
  const fehler = e.hinweise.filter((h) => h.stufe === 'fehler');
  const warn = e.hinweise.filter((h) => h.stufe === 'warnung');
  const info = e.hinweise.filter((h) => h.stufe === 'info');
  const art = ARTEN.find((a) => a.id === zustand.art)!;
  const datum = new Date().toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  return `
  <header class="druckkopf"><div><strong>Montageplan Abstützung</strong> – ${esc(art.titel)}</div><div>${esc(zustand.einsatz || 'Einsatzstelle: ____________________')}</div><div>${esc(datum)}</div></header>
  <section class="status ${ok ? 'ok' : 'nok'}">
    <strong>${ok ? '✔ Alle Nachweise erfüllt' : '✖ Nicht nachgewiesen – so nicht bauen'}</strong>
    <span>${esc(e.titel)} · höchste Ausnutzung ${Number.isFinite(etaMax) ? Math.round(etaMax * 100) : '∞'} %</span>
  </section>
  ${fehler.length ? `<section class="meldungen fehler">${fehler.map((h) => `<p>✖ ${esc(h.text)}</p>`).join('')}</section>` : ''}
  ${warn.length ? `<section class="meldungen warnung">${warn.map((h) => `<p>⚠ ${esc(h.text)}</p>`).join('')}</section>` : ''}
  ${e.kennwerte.length ? `<section class="karte"><h3>Ergebnis</h3><dl class="kennwerte">${e.kennwerte.map((k) => `<dt>${esc(k.name)}</dt><dd>${esc(k.wert)}</dd>`).join('')}</dl></section>` : ''}
  ${e.zeichnungen.map((z) => `<figure class="karte skizze"><figcaption>${esc(z.titel)}</figcaption>${z.svg}</figure>`).join('')}
  ${e.zuschnitt.length ? `<section class="karte"><h3>Zuschnitt, Maße und Winkel</h3><ul class="liste-text">${e.zuschnitt.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
  ${e.bohrungen.length ? `<section class="karte"><h3>Bohrungen</h3><div class="tab-rahmen"><table class="tab"><thead><tr><th>Bauteil</th><th>Lage</th><th class="r">Ø mm</th><th>Tiefe</th><th class="r">Anzahl</th><th>Verbindungsmittel</th></tr></thead><tbody>${e.bohrungen.map((b) => `<tr><td>${esc(b.bauteil)}</td><td>${esc(b.lage)}</td><td class="r">${b.durchmesser}</td><td>${esc(b.tiefe)}</td><td class="r">${b.anzahl}</td><td>${esc(b.verbindungsmittel)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
  ${e.material.length ? `<section class="karte"><h3>Materialliste</h3><div class="tab-rahmen"><table class="tab"><thead><tr><th>Pos.</th><th>Bauteil</th><th>Querschnitt</th><th class="r">Länge</th><th class="r">Stück</th><th>Bemerkung</th></tr></thead><tbody>${e.material.map((p) => `<tr><td>${esc(p.pos)}</td><td>${esc(p.bezeichnung)}</td><td>${esc(p.querschnitt)}</td><td class="r">${p.laenge > 0 ? zahl(p.laenge / 1000, 3) + ' m' : '–'}</td><td class="r">${p.anzahl > 0 ? p.anzahl : 'n. B.'}</td><td>${esc(p.bemerkung ?? '')}</td></tr>`).join('')}</tbody></table></div>${materialSumme(e.material)}</section>` : ''}
  ${e.montage.length ? `<section class="karte"><h3>Montageablauf</h3><ol class="liste-text">${e.montage.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></section>` : ''}
  ${e.nachweise.length ? `<section class="karte"><h3>Nachweise</h3><p class="hinweis">${NACHWEIS_ERKLAERUNG}</p><div class="tab-rahmen"><table class="tab nachweise"><thead><tr><th>Nachweis</th><th>Art</th><th class="r">vorhanden</th><th class="r">zulässig</th><th>Ausnutzung</th></tr></thead><tbody>${e.nachweise.map((n) => `<tr class="${ausnutzung(n) > 1 ? 'zu-hoch' : ''}"><td>${esc(n.titel)}<small>${esc(n.quelle)}${n.detail ? ' · ' + esc(n.detail) : ''}</small></td><td>${n.art}</td><td class="r">${fmtWert(n, n.ed)}</td><td class="r">${fmtWert(n, n.rd)}</td><td class="eta-zelle">${balken(ausnutzung(n))}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
  ${last ? lastHtml(last) : ''}
  ${info.length ? `<section class="karte"><h3>Hinweise</h3><ul class="liste-text">${info.map((h) => `<li>${esc(h.text)}</li>`).join('')}</ul></section>` : ''}
  <section class="karte haftung"><p><strong>Hilfsmittel für die Einsatzplanung.</strong> ${HAFTUNG}</p></section>`;
}

function zusatzpruefung(e: Ergebnis): void {
  const w = zustand.werte[zustand.art];
  if ((zustand.art === 'decke' || zustand.art === 'kreuz' || zustand.art === 'schraeg') && w.deckenart === 'holz' && Number(w.eigenlast) <= 0 && !(zustand.art === 'kreuz' && w.lastart === 'direkt')) {
    e.hinweise.unshift({ stufe: 'fehler', text: 'Eigenlast der Decke fehlt – bitte unter „Lastermittlung“ eingeben.' });
  }
}

/** zuletzt berechnetes Ergebnis; null, wenn die Berechnung nicht möglich war */
let letztes: { ergebnis: Ergebnis; last?: Flaechenlast } | null = null;

function berechnen(): void {
  letztes = null;
  try {
    const { ergebnis, last } = rechne(zustand.art, zustand.werte[zustand.art]);
    zusatzpruefung(ergebnis);
    $('#ergebnis').innerHTML = ergebnisHtml(ergebnis, last);
    letztes = { ergebnis, last };
  } catch (err) {
    $('#ergebnis').innerHTML = `<section class="status nok"><strong>Berechnung nicht möglich</strong><span>${esc(err instanceof Error ? err.message : String(err))}</span></section>`;
  }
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

/** PDF des Stands von jetzt; die PDF-Erzeugung wird erst bei Bedarf geladen. */
async function montageplan(): Promise<Uint8Array> {
  // letzte Eingabe übernehmen, falls die Neuberechnung noch aussteht
  clearTimeout(timer);
  sichern();
  berechnen();
  if (!letztes) throw new Error('Die Berechnung ist mit diesen Eingaben nicht möglich – es gibt keinen Montageplan zum Übergeben.');
  const { ergebnis, last } = letztes;
  const art = ARTEN.find((a) => a.id === zustand.art)!.titel;
  const einsatzstelle = zustand.einsatz.trim();
  const { pdfErzeugen, skizzeAlsPng } = await import('./pdf');
  const skizzen = [];
  for (const z of ergebnis.zeichnungen) skizzen.push({ titel: z.titel, png: await skizzeAlsPng(z.svg) });
  return pdfErzeugen({ einsatzstelle, art, ergebnis, last, erstellt: new Date(), skizzen });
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
  form.addEventListener('input', aenderung);
  form.addEventListener('change', aenderung);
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
