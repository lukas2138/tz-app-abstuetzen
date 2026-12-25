// Sicherung von Fenster- und Türöffnungen mit einem Holzrahmen und Verkeilung (Issue #17).
// Grundlage: Praxishandbuch Gebäudeschäden (Blockhaus) S. 48–49. Das Handbuch nennt keine Lasten – die Sicherung ist
// konstruktiv; geprüft werden nur Maße. Ist eine Last auf dem Sturz erkennbar, als Deckenabstützung (Einzelstütze/Schwelljoch) rechnen.

import { cm, m, type Ergebnis, type Hinweis, type Nachweis, type Position } from './typen';
import { FARBE, Skizze } from './zeichnung';
import { beschriftung, holz, keilpaar, lochband, mauerwerk, schrauben } from './details';

export type Sturz = 'bogen' | 'stahlwinkel' | 'beton' | 'ohne';

export interface OeffnungEingabe {
  /** lichte Breite und Höhe der Öffnung (mm) */
  breite: number;
  hoehe: number;
  /** Laibungstiefe = Wanddicke (mm) */
  tiefe: number;
  sturz: Sturz;
  /** Rahmenholz: b = Breite in der Laibungstiefe, h = Dicke in der Ansicht (mm) */
  holz: { b: number; h: number };
  keilmass: number;
  /** Rahmen hintereinander in der Laibung */
  rahmen: number;
  art: 'fenster' | 'tuer';
}

export function berechneOeffnung(e: OeffnungEingabe): Ergebnis {
  const hinweise: Hinweis[] = [];
  const t = e.holz.h;
  const lHolm = e.breite; // Holm oben und Schwelle unten über die volle lichte Breite
  const lPfosten = e.hoehe - 2 * t - e.keilmass; // Pfosten zwischen den Holmen, Abzug für das Keilpaar
  const nachweise: Nachweis[] = [
    { titel: 'Pfosten haben Länge (lichte Höhe − Holme − Keilmaß)', ed: 300, rd: lPfosten, einheit: 'mm', art: 'Geometrie', quelle: 'Maße der Öffnung' },
    { titel: 'Rahmen passen in die Laibung', ed: e.rahmen * e.holz.b, rd: e.tiefe, einheit: 'mm', art: 'Geometrie', quelle: 'Laibungstiefe' },
  ];
  hinweise.push({ stufe: 'warnung', text: 'Konstruktive Sicherung ohne Lastnachweis – das Praxishandbuch nennt für Fenster- und Türsicherungen keine Lasten. Ist eine Last auf dem Sturz erkennbar (Risse, Durchbiegung), die Öffnung als Deckenabstützung mit Einzelstütze oder Schwelljoch rechnen.' });
  hinweise.push({ stufe: 'info', text: 'Rahmen aus Holm oben, Schwelle unten und zwei Pfosten; Verkeilung diagonal gegenüber (oben an einem Pfosten, unten am anderen), Keile immer paarweise übereinander. Ecken mit Lochband und Schrauben sichern (Handbuch S. 43/49).' });
  if (e.art === 'tuer') hinweise.push({ stufe: 'info', text: 'Moderne Türen sitzen in einer rundum ca. 30 mm größeren Öffnung, die Zarge ist nur eingeschäumt: Zarge ausbauen oder hinterfüttern, damit die Sicherung am Mauerwerk anliegt. Muss die Tür benutzbar bleiben: Zierbekleidung auf der Seite gegenüber den Bändern abnehmen, den Spalt mit Holz ausfüttern und unter dem Futter abstützen (Handbuch S. 48).' });
  if (e.sturz === 'bogen') hinweise.push({ stufe: 'info', text: 'Gemauerter Stich- oder Rundbogen: die Steine sitzen in einer Zwangslage und sind meist stabil. Bei Bedarf den Sturz mit Holzlagen unter dem Bogen ausfüttern und auf dem Rahmen abstützen (Handbuch S. 49).' });
  if (e.sturz === 'stahlwinkel') hinweise.push({ stufe: 'warnung', text: 'Steine auf einem Stahlwinkel (ca. 120 × 120 mm): der Winkel kann sich durchbiegen oder verdrehen und die Steine abrutschen. Winkel unterstützen und die Steinlagen gegen Herabrutschen sichern (Handbuch S. 49). Vertikale Risse in einzelnen Steinen deuten auf hohe Druckkräfte hin.' });
  if (e.sturz === 'ohne') hinweise.push({ stufe: 'info', text: 'Kein tragender Sturz (Trockenbau, raumhohe Türelemente, Rollladenkasten): bei Rissen im Wand-/Deckenbereich die Stützen unmittelbar unter der Decke ansetzen (Handbuch S. 48). Trockenbauwände tragen nicht.' });
  hinweise.push({ stufe: 'info', text: 'Wärmedämm-Verbundsystem (rauer, gestrichener Putz): Risse in der Außenschale sind statisch meist unbedenklich, Laibungen aus Dämmstoff brauchen keine Abstützung – Innenwände auf Schäden prüfen (Handbuch S. 49).' });
  const qs = `${(e.holz.b / 10).toFixed(0)}/${(e.holz.h / 10).toFixed(0)} cm`;
  const mat: Position[] = [
    { pos: 'HO', bezeichnung: 'Holm oben (unter dem Sturz)', querschnitt: qs, laenge: Math.round(lHolm), anzahl: e.rahmen },
    { pos: 'SW', bezeichnung: 'Schwelle unten (auf der Brüstung bzw. dem Boden)', querschnitt: qs, laenge: Math.round(lHolm), anzahl: e.rahmen },
    { pos: 'PF', bezeichnung: 'Pfosten', querschnitt: qs, laenge: Math.round(lPfosten), anzahl: 2 * e.rahmen },
    { pos: 'Ke', bezeichnung: 'Keilpaar (diagonal gegenüber, oben und unten)', querschnitt: '–', laenge: 0, anzahl: 2 * e.rahmen * Math.max(1, Math.ceil(e.holz.b / 50)), bemerkung: 'Keilbreite 50 mm – nebeneinander bis zur Holzbreite' },
    { pos: 'L', bezeichnung: 'Lochband mit Schrauben an den Rahmenecken', querschnitt: '–', laenge: 0, anzahl: 4 * e.rahmen },
  ];
  return {
    titel: e.art === 'tuer' ? 'Sicherung einer Türöffnung' : 'Sicherung einer Fensteröffnung',
    kennwerte: [
      { name: 'Öffnung (lichte Breite × Höhe)', wert: `${m(e.breite)} × ${m(e.hoehe)}` },
      { name: 'Rahmen', wert: `${e.rahmen} × ${qs} in ${cm(e.tiefe)} Laibung` },
      { name: 'Holm und Schwelle / Pfosten', wert: `${m(lHolm, 3)} / ${m(lPfosten, 3)}` },
    ],
    nachweise,
    hinweise,
    material: mat,
    zuschnitt: [
      `Holm oben und Schwelle unten je ${m(lHolm, 3)} (lichte Breite), Pfosten ${m(lPfosten, 3)} (lichte Höhe ${m(e.hoehe)} − 2 × ${cm(t)} − Keilmaß ${cm(e.keilmass)}); alle Enden rechtwinklig.`,
    ],
    bohrungen: [],
    montage: [
      'Gefahrenbereich absperren; lose Teile (Putz, Steine) vorher entfernen.',
      ...(e.art === 'tuer' ? ['Zarge ausbauen oder hinterfüttern, damit der Rahmen am Mauerwerk anliegt.'] : ['Fensterflügel ausbauen oder sichern; der Rahmen setzt am Mauerwerk an, nicht am Fensterrahmen.']),
      'Schwelle unten einlegen, Holm oben unter den Sturz halten.',
      'Pfosten links und rechts einstellen; Keilpaare oben an einem und unten am anderen Pfosten gleichmäßig antreiben.',
      'Ecken mit Lochband und Schrauben sichern; Keile regelmäßig kontrollieren.',
    ],
    werte: { rahmen: e.rahmen },
    zeichnungen: [
      { titel: 'Seitenansicht – Schnitt durch die Laibung', svg: zeichneSchnitt(e) },
      { titel: 'Vorderansicht – Öffnung mit Rahmen und Verkeilung', svg: zeichneVorne(e, lPfosten) },
      { titel: 'Draufsicht – waagerechter Schnitt', svg: zeichneOben(e) },
    ],
  };
}

function zeichneVorne(e: OeffnungEingabe, lP: number): string {
  const s = new Skizze(1.0);
  const B = e.breite, H = e.hoehe, t = e.holz.h;
  const rand = 600;
  const top = H + 900;
  // Mauerwerk um die Öffnung
  mauerwerk(s, -rand, 0, rand, top, true);
  mauerwerk(s, B, 0, rand, top, true);
  mauerwerk(s, 0, H + (e.sturz === 'ohne' ? 0 : 0), B, top - H, true);
  if (e.sturz === 'bogen') {
    for (let k = 0; k <= 12; k++) {
      const w = Math.PI * (k / 12);
      const cx = B / 2 + (B / 2 + 60) * Math.cos(Math.PI - w), cy = H + 60 + (B / 3) * Math.sin(w);
      s.balken(cx, cy, cx + 160 * Math.cos(Math.PI - w), cy + 160 * Math.sin(w), 70, '#a8432c');
    }
  } else if (e.sturz === 'stahlwinkel') {
    s.rect(-60, H, B + 120, 12, '#374151', '#111827');
    s.rect(-60, H, 12, 120, '#374151', '#111827');
  } else if (e.sturz === 'beton') s.rect(-200, H, B + 400, 240, '#cfd2d8', '#6b7280');
  else s.rect(0, H, B, 30, '#e5e7eb', '#9ca3af');
  s.rect(0, 0, B, H, '#f8fafc', '#94a3b8');
  // Rahmen
  holz(s, 0, H - t, B, t, true);
  holz(s, 0, 0, B, t, true);
  holz(s, 0, t, t, lP);
  holz(s, B - t, t + e.keilmass, t, lP);
  keilpaar(s, 0, t + lP, t, Math.max(e.keilmass, 30));
  keilpaar(s, B - t, t, t, Math.max(e.keilmass, 30));
  for (const [x1, y1, x2, y2] of [[t * 0.5, H - t - 200, t * 0.5, H - t * 0.3], [B - t * 0.5, H - t - 200, B - t * 0.5, H - t * 0.3], [t * 0.5, t * 0.3, t * 0.5, t + 200], [B - t * 0.5, t * 0.3, B - t * 0.5, t + 200]] as const) lochband(s, x1, y1, x2, y2, 30);
  schrauben(s, [[t / 2, H - t / 2], [B - t / 2, H - t / 2], [t / 2, t / 2], [B - t / 2, t / 2]]);
  beschriftung(s, B / 2, H - t / 2, 'Holm oben', B + rand + 900, H + 200);
  beschriftung(s, t / 2, H / 2, 'Pfosten', -rand - 300, H / 2);
  beschriftung(s, t / 2, t + lP + 10, 'Verkeilung oben', -rand - 300, H - 300);
  beschriftung(s, B - t / 2, t + 10, 'Verkeilung unten (diagonal gegenüber)', B + rand + 900, 300);
  beschriftung(s, B / 2, t / 2, 'Schwelle', B + rand + 900, -150);
  s.mass(B, -100, 0, -100, 450, `lichte Breite ${m(B)}`);
  s.mass(B + rand, H, B + rand, 0, 300, `lichte Höhe ${m(H)}`);
  return s.svg(0.06);
}

function zeichneSchnitt(e: OeffnungEingabe): string {
  const s = new Skizze(1.0);
  const T = e.tiefe, H = e.hoehe, t = e.holz.h;
  mauerwerk(s, 0, H, T, 700);
  mauerwerk(s, 0, -300, T, 300);
  const x0 = (T - e.rahmen * e.holz.b) / 2;
  for (let k = 0; k < e.rahmen; k++) {
    const x = x0 + k * e.holz.b;
    holz(s, x, H - t, e.holz.b, t, true);
    holz(s, x, 0, e.holz.b, t, true);
    holz(s, x, t, e.holz.b, H - 2 * t - e.keilmass);
    if (k === 0) keilpaar(s, x, H - t - e.keilmass, e.holz.b, e.keilmass);
  }
  beschriftung(s, x0 + e.holz.b / 2, H - t - e.keilmass / 2, 'Keilpaar', T + 500, H - 300);
  beschriftung(s, x0 + e.holz.b / 2, H / 2, 'Pfosten im Schnitt', T + 500, H / 2);
  beschriftung(s, T / 2, H + 350, e.sturz === 'stahlwinkel' ? 'Sturz auf Stahlwinkel' : e.sturz === 'bogen' ? 'Sturz (Bogen)' : e.sturz === 'beton' ? 'Sturz (Beton)' : 'kein tragender Sturz', T + 500, H + 500);
  s.mass(0, H + 700, T, H + 700, 250, `Laibung ${cm(T)}`);
  s.mass(-200, 0, -200, H, 250, m(H));
  return s.svg(0.06);
}

function zeichneOben(e: OeffnungEingabe): string {
  const s = new Skizze(1.0);
  const B = e.breite, T = e.tiefe, t = e.holz.h;
  mauerwerk(s, -600, 0, 600, T);
  mauerwerk(s, B, 0, 600, T);
  const y0 = (T - e.rahmen * e.holz.b) / 2;
  for (let k = 0; k < e.rahmen; k++) {
    const y = y0 + k * e.holz.b;
    holz(s, 0, y, t, e.holz.b);
    holz(s, B - t, y, t, e.holz.b);
    s.rect(t, y, B - 2 * t, e.holz.b, 'rgba(217,168,102,.35)', FARBE.holzRand);
  }
  beschriftung(s, t / 2, T / 2, 'Pfosten', -900, T + 300);
  s.mass(B, -100, 0, -100, 450, `lichte Breite ${m(B)}`);
  s.mass(B + 600, T, B + 600, 0, 300, `Laibung ${cm(T)}`);
  return s.svg(0.06);
}
