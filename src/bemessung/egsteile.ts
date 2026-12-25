// Gezeichnete EGS-Systemteile für die Skizzen (Issue #13).
// Eigene Zeichnungen, keine Grafiken von Plettac oder THW übernommen.
// Belegte Maße (Plettac-Broschüre „Einsatz-Gerüstsystem plettac EGS“ 08/2022, S. 14–16; EGS-Handbuch 2005):
//   Rohr ø 48,3 mm, Lochscheiben im Abstand von 50 cm, Anfangsstück 33 cm, Fußplattenadapter 31 cm,
//   Fußplattenkonsole 45 cm, Kopfplatte 20 cm, Gewindefußplatten 40 und 60 cm, Stahlboden 32 bzw. 24 cm breit.
// Schematisch (nicht belegt): Durchmesser und Dicke der Lochscheibe, Form der Kopfstücke und Keile, Größe der Fußplatten,
// Lage der Lochscheibe am Anfangsstück, Länge des Rohrverbinders. Die Skizzen tragen deshalb den Vermerk „Teile schematisch“.

import { FARBE, Skizze } from './zeichnung';

export const EGS_MASS = {
  rohr: 48.3,
  raster: 500,
  anfangsstueck: 330,
  adapter: 310,
  konsole: 450,
  kopfplatte: 200,
  /** schematisch */
  scheibe: 124,
  platte: 150,
  spindel: 38,
  gewinderohr: 500,
};

const C = { rohr: '#cdd2d9', rand: '#4b5563', kopf: '#7d8792', keil: '#39424d', spindel: '#aab2bb', scheibe: '#9aa3ad', hell: '#e4e7eb' };

/** Zeichenwerkzeug für EGS-Teile auf einer Skizze (mm, y nach oben) */
export class EgsZeichner {
  constructor(readonly s: Skizze) {}

  rohr(x1: number, y1: number, x2: number, y2: number, d: number = EGS_MASS.rohr, fill: string = C.rohr): this {
    const l = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = (-(y2 - y1) / l) * (d / 2);
    const ny = ((x2 - x1) / l) * (d / 2);
    this.s.poly([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], fill, C.rand, 0.8);
    return this;
  }

  /** Lochscheibe in der Ansicht (flache Scheibe) */
  lochscheibe(x: number, y: number): this {
    const r = EGS_MASS.scheibe / 2;
    this.s.rect(x - r, y - 9, 2 * r, 18, C.scheibe, C.rand);
    return this;
  }

  /** Kopfstück mit Keil eines Riegels am Stiel bei x (richtung +1: Riegel nach rechts) */
  kopf(x: number, y: number, richtung: 1 | -1): this {
    const r = richtung;
    const x0 = x + r * 26;
    const x1 = x + r * 90;
    this.s.poly([[x0, y + 45], [x1, y + 30], [x1, y - 30], [x0, y - 45]], C.kopf, C.rand, 0.6);
    this.s.poly([[x + r * 40, y + 95], [x + r * 58, y + 95], [x + r * 49, y - 60]], C.keil, C.keil, 0.4);
    return this;
  }

  /** Riegel zwischen zwei Stielachsen auf Höhe y */
  riegel(xa: number, xb: number, y: number): this {
    const [l, r] = xa < xb ? [xa, xb] : [xb, xa];
    this.rohr(l + 90, y, r - 90, y);
    return this.kopf(l, y, 1).kopf(r, y, -1);
  }

  /** Vertikaldiagonale von Knoten zu Knoten (drehbare Kopfstücke) */
  diagonale(xa: number, ya: number, xb: number, yb: number, doppelt = false): this {
    const l = Math.hypot(xb - xa, yb - ya) || 1;
    const ux = (xb - xa) / l;
    const uy = (yb - ya) / l;
    const versatz = doppelt ? [-30, 30] : [0];
    for (const v of versatz) {
      const ox = -uy * v;
      const oy = ux * v;
      this.rohr(xa + ux * 115 + ox, ya + uy * 115 + oy, xb - ux * 115 + ox, yb - uy * 115 + oy, EGS_MASS.rohr, C.hell);
    }
    for (const [px, py, r] of [[xa, ya, 1], [xb, yb, -1]] as const) this.s.kreis(px + r * ux * 78, py + r * uy * 78, 36, C.kopf, C.rand);
    return this;
  }

  /** Stielrohr von y0 bis y1 mit Lochscheiben im 50-cm-Raster ab yRaster */
  stiel(x: number, y0: number, y1: number, yRaster: number): this {
    this.rohr(x, y0, x, y1);
    for (let y = yRaster; y <= y1 - 60; y += EGS_MASS.raster) if (y >= y0 + 40) this.lochscheibe(x, y);
    return this;
  }

  /** Anfangsstück mit einer Lochscheibe bei yScheibe */
  anfangsstueck(x: number, yScheibe: number): this {
    this.rohr(x, yScheibe - 80, x, yScheibe - 80 + EGS_MASS.anfangsstueck);
    return this.lochscheibe(x, yScheibe);
  }

  /** Rohrverbinder am Stielkopf (Länge schematisch) */
  rohrverbinder(x: number, y: number): this {
    return this.rohr(x, y, x, y + 150, EGS_MASS.spindel, C.spindel);
  }

  /** stehende Gewindefußplatte: Platte bei yPlatte, Spindel bis yOben (Mutter) */
  gfp(x: number, yPlatte: number, yOben: number): this {
    const p = EGS_MASS.platte;
    this.s.rect(x - p / 2, yPlatte, p, 8, C.kopf, C.rand);
    this.rohr(x, yPlatte + 8, x, yOben, EGS_MASS.spindel, C.spindel);
    this.s.rect(x - 45, yOben - 25, 90, 25, C.keil, C.keil);
    return this;
  }

  /** hängende Gewindefußplatte am Stielkopf: Platte bei yPlatte (oben), Spindel bis yUnten */
  gfpKopf(x: number, yUnten: number, yPlatte: number): this {
    const p = EGS_MASS.platte;
    this.s.rect(x - p / 2, yPlatte - 8, p, 8, C.kopf, C.rand);
    this.rohr(x, yUnten, x, yPlatte - 8, EGS_MASS.spindel, C.spindel);
    this.s.rect(x - 45, yUnten, 90, 25, C.keil, C.keil);
    return this;
  }

  /** liegende Gewindefußplatte: Mutter bei xMutter, Platte bei xPlatte */
  gfpLiegend(xMutter: number, y: number, xPlatte: number): this {
    const p = EGS_MASS.platte;
    const r = xPlatte < xMutter ? 1 : -1;
    this.rohr(xMutter, y, xPlatte + r * 8, y, EGS_MASS.spindel, C.spindel);
    this.s.rect(Math.min(xPlatte, xPlatte + r * 8), y - p / 2, 8, p, C.kopf, C.rand);
    this.s.rect(xMutter - (r > 0 ? 25 : 0), y - 45, 25, 90, C.keil, C.keil);
    return this;
  }

  /** Fußplatte von vorn gesehen (Quadrat, schematisch) */
  platteVorn(x: number, y: number): this {
    const p = EGS_MASS.platte;
    this.s.rect(x - p / 2, y - p / 2, p, p, C.kopf, C.rand);
    return this;
  }

  holz(x: number, y: number, b: number, h: number): this {
    this.s.rect(x, y, b, h, FARBE.holz, FARBE.holzRand);
    return this;
  }

  /** Positionsnummer mit Hinweislinie */
  marke(x: number, y: number, text: string | undefined, lx: number, ly: number): this {
    if (!text) return this;
    this.s.linie(x, y, lx, ly, FARBE.mass, 0.7);
    this.s.kreis(x, y, 14, FARBE.mass);
    this.s.text(lx, ly + (ly >= y ? 30 : -110), text, { farbe: FARBE.mass, fett: true, groesse: 0.8 });
    return this;
  }

  // ---- Draufsicht ----

  /** Stiel von oben: Lochscheibe (achteckig, schematisch) mit Rohr */
  stielOben(x: number, y: number): this {
    const r = EGS_MASS.scheibe / 2;
    const pk: [number, number][] = [];
    for (let i = 0; i < 8; i++) {
      const w = ((i + 0.5) * Math.PI) / 4;
      pk.push([x + r * Math.cos(w), y + r * Math.sin(w)]);
    }
    this.s.poly(pk, C.scheibe, C.rand, 0.6);
    this.s.kreis(x, y, EGS_MASS.rohr / 2, C.rohr, C.rand);
    return this;
  }

  /** Riegel von oben zwischen zwei Stielen */
  riegelOben(xa: number, ya: number, xb: number, yb: number, fill: string = C.rohr): this {
    const l = Math.hypot(xb - xa, yb - ya) || 1;
    const ux = (xb - xa) / l;
    const uy = (yb - ya) / l;
    const r = EGS_MASS.scheibe / 2;
    return this.rohr(xa + ux * r, ya + uy * r, xb - ux * r, yb - uy * r, EGS_MASS.rohr, fill);
  }
}

/** Vermerk unter jeder EGS-Skizze */
export const EGS_VERMERK = 'Teile schematisch – Rohr ø 48,3 mm und Lochscheiben im 50-cm-Raster nach Plettac';
