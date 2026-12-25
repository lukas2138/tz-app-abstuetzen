// Bausteine für detaillierte Skizzen (Issue #16): Mauerwerk, Beton, Erdreich, Bolzen mit Mutter und Scheibe,
// Keilpaare, Lochband, Schrauben, Beschriftung mit Hinweislinie.
// Eigene Zeichnungen in Anlehnung an die Darstellungsart im Praxishandbuch Gebäudeschäden (Blockhaus), S. 40–60.
// Alle Maße in mm, y nach oben (wie Skizze). Darstellungsmaße von Muttern, Scheiben und Lochband sind schematisch.

import { FARBE, Skizze } from './zeichnung';

export const DF = {
  ziegel: '#c4583f',
  fuge: '#f1e3d3',
  beton: '#cfd2d8',
  betonKorn: '#8d939d',
  erde: '#8a5a2b',
  keil1: '#c8742c',
  keil2: '#e8a65a',
  stahl: '#374151',
  band: '#9ca3af',
  text: '#111827',
};

/** gedrehtes Rechteck: Mittelpunkt, Länge entlang der Richtung (ux, uy), Breite quer dazu */
export function rotRect(s: Skizze, cx: number, cy: number, laenge: number, breite: number, ux: number, uy: number, fill: string, stroke: string = DF.stahl): void {
  const l = Math.hypot(ux, uy) || 1;
  const ax = (ux / l) * (laenge / 2), ay = (uy / l) * (laenge / 2);
  const bx = (-uy / l) * (breite / 2), by = (ux / l) * (breite / 2);
  s.poly([[cx - ax - bx, cy - ay - by], [cx + ax - bx, cy + ay - by], [cx + ax + bx, cy + ay + by], [cx - ax + bx, cy - ay + by]], fill, stroke, 0.7);
}

/** Mauerwerk im Schnitt bzw. in der Ansicht: Ziegel mit Fugen (Läuferverband, schematisch) */
export function mauerwerk(s: Skizze, x: number, y: number, b: number, h: number, ansicht = false): void {
  s.rect(x, y, b, h, DF.ziegel, '#7f2d1d');
  const sh = 83; // Schichthöhe (Ziegel 71 mm + Fuge)
  const sl = ansicht ? 250 : Math.max(b, 1);
  for (let k = 1; y + k * sh < y + h; k++) s.linie(x, y + k * sh, x + b, y + k * sh, DF.fuge, 0.8);
  if (ansicht || b > 200) {
    for (let k = 0; y + k * sh < y + h; k++) {
      const off = (k % 2) * (sl / 2);
      for (let xx = x + off + sl / 2; xx < x + b; xx += sl) s.linie(xx, y + k * sh, xx, Math.min(y + (k + 1) * sh, y + h), DF.fuge, 0.8);
    }
  }
}

/** Beton (Platte, Decke, Boden) als Fläche mit Zuschlagkörnern; Punkte in mm */
export function beton(s: Skizze, pkte: [number, number][]): void {
  s.poly(pkte, DF.beton, '#6b7280', 1);
  const xs = pkte.map((p) => p[0]), ys = pkte.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const innen = (px: number, py: number): boolean => {
    let ok = false;
    for (let i = 0, j = pkte.length - 1; i < pkte.length; j = i++) {
      const [xi, yi] = pkte[i]!, [xj, yj] = pkte[j]!;
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) ok = !ok;
    }
    return ok;
  };
  const schritt = Math.max(60, Math.min(x1 - x0, y1 - y0) / 4, Math.max(x1 - x0, y1 - y0) / 60);
  let k = 0;
  for (let yy = y0 + schritt / 2; yy < y1; yy += schritt) {
    for (let xx = x0 + ((k++ % 2) * schritt) / 2 + schritt / 3; xx < x1; xx += schritt) {
      if (innen(xx, yy)) s.kreis(xx, yy, schritt * 0.08, DF.betonKorn);
    }
  }
}

export function betonRect(s: Skizze, x: number, y: number, b: number, h: number): void {
  beton(s, [[x, y], [x + b, y], [x + b, y + h], [x, y + h]]);
}

/** gewachsener Boden: Linie mit Schraffur nach unten */
export function erdreich(s: Skizze, x1: number, x2: number, y: number): void {
  s.linie(x1, y, x2, y, DF.erde, 2);
  const schritt = Math.max((x2 - x1) / 40, 60);
  for (let x = x1; x < x2; x += schritt) s.linie(x, y, x - schritt * 0.7, y - schritt * 0.7, DF.erde, 0.6);
}

/** Bolzen (Gewindestange) von p1 nach p2 mit Scheibe und Mutter an beiden Enden (Längsansicht) */
export function bolzen(s: Skizze, x1: number, y1: number, x2: number, y2: number, d: number, ueberstand = 2 * d): void {
  const l = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / l, uy = (y2 - y1) / l;
  rotRect(s, (x1 + x2) / 2, (y1 + y2) / 2, l + 2 * ueberstand, d, ux, uy, '#4b5563', DF.stahl);
  for (const [px, py, r] of [[x1, y1, -1], [x2, y2, 1]] as const) {
    const sx = px + r * ux * 0.15 * d, sy = py + r * uy * 0.15 * d;
    rotRect(s, sx, sy, 0.3 * d, 3 * d, ux, uy, '#9ca3af', DF.stahl); // Scheibe
    const mx = px + r * ux * (0.3 * d + 0.4 * d), my = py + r * uy * (0.3 * d + 0.4 * d);
    rotRect(s, mx, my, 0.8 * d, 1.7 * d, ux, uy, '#1f2937', DF.stahl); // Mutter
  }
}

/** Bolzen in Achsrichtung gesehen: Mutter (Sechskant) mit Scheibe */
export function bolzenKopf(s: Skizze, x: number, y: number, d: number): void {
  s.kreis(x, y, 1.5 * d, '#d1d5db', DF.stahl);
  const r = 0.95 * d;
  const pk: [number, number][] = [];
  for (let i = 0; i < 6; i++) pk.push([x + r * Math.cos((i * Math.PI) / 3), y + r * Math.sin((i * Math.PI) / 3)]);
  s.poly(pk, '#1f2937', DF.stahl, 0.5);
}

/** Keilpaar: zwei gegeneinander geschobene Keile, zusammen b × h (b in Richtung ux, uy) */
export function keilpaar(s: Skizze, x: number, y: number, b: number, h: number): void {
  s.poly([[x, y], [x + b, y], [x + b, y + h * 0.15], [x, y + h]], DF.keil1, '#7c3a12', 0.7);
  s.poly([[x, y + h], [x + b, y + h * 0.15], [x + b, y + h]], DF.keil2, '#7c3a12', 0.7);
}

/** Keilpaar in beliebiger Lage: Mittelpunkt, Länge entlang (ux, uy), Dicke quer */
export function keilpaarRot(s: Skizze, cx: number, cy: number, laenge: number, dicke: number, ux: number, uy: number): void {
  const l = Math.hypot(ux, uy) || 1;
  const ax = ux / l, ay = uy / l, nx = -ay, ny = ax;
  const p = (u: number, v: number): [number, number] => [cx + ax * u + nx * v, cy + ay * u + ny * v];
  const L = laenge / 2, D = dicke / 2;
  s.poly([p(-L, -D), p(L, -D), p(L, -D + dicke * 0.15), p(-L, D)], DF.keil1, '#7c3a12', 0.7);
  s.poly([p(-L, D), p(L, -D + dicke * 0.15), p(L, D)], DF.keil2, '#7c3a12', 0.7);
}

/** Lochband (gelochtes Stahlband) als Streifen mit Löchern */
export function lochband(s: Skizze, x1: number, y1: number, x2: number, y2: number, breite = 40): void {
  const l = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / l, uy = (y2 - y1) / l;
  rotRect(s, (x1 + x2) / 2, (y1 + y2) / 2, l, breite, ux, uy, DF.band, '#4b5563');
  for (let t = breite / 2; t < l - breite / 3; t += breite * 0.9) s.kreis(x1 + ux * t, y1 + uy * t, breite * 0.18, '#f9fafb');
}

/** Schrauben-/Nagelköpfe als kleine Kreuze */
export function schrauben(s: Skizze, pkte: [number, number][], r = 12): void {
  for (const [x, y] of pkte) {
    s.kreis(x, y, r, '#e5e7eb', DF.stahl);
    s.linie(x - r * 0.6, y, x + r * 0.6, y, DF.stahl, 0.6);
    s.linie(x, y - r * 0.6, x, y + r * 0.6, DF.stahl, 0.6);
  }
}

/** Beschriftung mit Hinweislinie und kleinem Pfeilpunkt am Bauteil */
export function beschriftung(s: Skizze, x: number, y: number, text: string, lx: number, ly: number): void {
  s.linie(x, y, lx, ly, DF.text, 0.6);
  s.kreis(x, y, 10, DF.text);
  s.text(lx + (lx >= x ? 25 : -25), ly - 20, text, { anker: lx >= x ? 'start' : 'end', groesse: 0.7, farbe: DF.text });
}

/** Holzbauteil (Rechteck) mit Kante */
export function holz(s: Skizze, x: number, y: number, b: number, h: number, dunkel = false): void {
  s.rect(x, y, b, h, dunkel ? FARBE.holz2 : FARBE.holz, FARBE.holzRand);
}

/** Holzbauteil als gedrehter Balken von p1 nach p2 */
export function balken(s: Skizze, x1: number, y1: number, x2: number, y2: number, t: number, dunkel = false): void {
  s.balken(x1, y1, x2, y2, t, dunkel ? FARBE.holz2 : FARBE.holz);
}
