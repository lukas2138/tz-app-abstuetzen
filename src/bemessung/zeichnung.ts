// Kleiner SVG-Baukasten für maßstäbliche Montageskizzen.
// Koordinaten in mm (Bauteilmaß), y nach OBEN positiv; Umrechnung in SVG erfolgt hier.

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const FARBE = {
  holz: '#e9c48f',
  holzRand: '#8a5a1f',
  holz2: '#d9a866',
  wand: '#c9ccd3',
  wandRand: '#5b6170',
  boden: '#9aa0ab',
  mass: '#003399',
  stahl: '#4b5563',
  warn: '#d00',
  bolzen: '#111827',
};

export class Skizze {
  private teile: string[] = [];
  /** Texte für die Erweiterung des Zeichenbereichs (Breite erst beim Rendern bekannt) */
  private texte: { x: number; y: number; n: number; anker: string; g: number }[] = [];
  private minX = Infinity;
  private maxX = -Infinity;
  private minY = Infinity;
  private maxY = -Infinity;

  constructor(private readonly schrift = 1) {}

  private erweitere(x: number, y: number): void {
    this.minX = Math.min(this.minX, x);
    this.maxX = Math.max(this.maxX, x);
    this.minY = Math.min(this.minY, y);
    this.maxY = Math.max(this.maxY, y);
  }

  /** Zeichenbereich um einen Punkt erweitern (z. B. für lange gedrehte Beschriftungen) */
  punkt(x: number, y: number): this {
    this.erweitere(x, y);
    return this;
  }

  /** gefülltes Polygon (Punkte in mm) */
  poly(pkte: [number, number][], fill: string, stroke = FARBE.holzRand, sw = 1.2, extra = ''): this {
    pkte.forEach(([x, y]) => this.erweitere(x, y));
    this.teile.push(`<polygon points="${pkte.map(([x, y]) => `${f(x)},${f(-y)}`).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke" ${extra}/>`);
    return this;
  }

  rect(x: number, y: number, b: number, h: number, fill: string = FARBE.holz, stroke: string = FARBE.holzRand): this {
    return this.poly([[x, y], [x + b, y], [x + b, y + h], [x, y + h]], fill, stroke);
  }

  /** Balken als gedrehtes Rechteck: von Punkt p1 nach p2 (Achse), Dicke t */
  balken(x1: number, y1: number, x2: number, y2: number, t: number, fill: string = FARBE.holz): this {
    const l = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = (-(y2 - y1) / l) * (t / 2);
    const ny = ((x2 - x1) / l) * (t / 2);
    return this.poly([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], fill);
  }

  linie(x1: number, y1: number, x2: number, y2: number, farbe = FARBE.mass, sw = 1, strich = ''): this {
    this.erweitere(x1, y1);
    this.erweitere(x2, y2);
    this.teile.push(`<line x1="${f(x1)}" y1="${f(-y1)}" x2="${f(x2)}" y2="${f(-y2)}" stroke="${farbe}" stroke-width="${sw}" vector-effect="non-scaling-stroke"${strich ? ` stroke-dasharray="${strich}"` : ''}/>`);
    return this;
  }

  kreis(x: number, y: number, r: number, fill = FARBE.bolzen, stroke = ''): this {
    this.erweitere(x - r, y - r);
    this.erweitere(x + r, y + r);
    this.teile.push(`<circle cx="${f(x)}" cy="${f(-y)}" r="${f(r)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="0.8" vector-effect="non-scaling-stroke"` : ''}/>`);
    return this;
  }

  /** Text in mm-Koordinaten; Größe relativ zur Zeichnung (wird beim Rendern skaliert) */
  text(x: number, y: number, t: string, opt: { anker?: 'start' | 'middle' | 'end'; farbe?: string; fett?: boolean; drehung?: number; groesse?: number } = {}): this {
    this.erweitere(x, y);
    const g = (opt.groesse ?? 1) * this.schrift;
    if (!opt.drehung) this.texte.push({ x, y, n: t.length, anker: opt.anker ?? 'middle', g });
    const rot = opt.drehung ? ` transform="rotate(${f(-opt.drehung)} ${f(x)} ${f(-y)})"` : '';
    this.teile.push(`<text x="${f(x)}" y="${f(-y)}" font-size="${'{{FS}}'}" data-g="${g}" text-anchor="${opt.anker ?? 'middle'}" fill="${opt.farbe ?? '#111827'}"${opt.fett ? ' font-weight="700"' : ''}${rot}>${esc(t)}</text>`);
    return this;
  }

  /** Bemaßung zwischen zwei Punkten mit Abstand `versatz` (senkrecht zur Messrichtung) */
  mass(x1: number, y1: number, x2: number, y2: number, versatz: number, beschriftung: string): this {
    const l = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = (-(y2 - y1) / l) * versatz;
    const ny = ((x2 - x1) / l) * versatz;
    const a1x = x1 + nx, a1y = y1 + ny, a2x = x2 + nx, a2y = y2 + ny;
    this.linie(x1, y1, a1x + nx * 0.15, a1y + ny * 0.15, FARBE.mass, 0.6);
    this.linie(x2, y2, a2x + nx * 0.15, a2y + ny * 0.15, FARBE.mass, 0.6);
    this.linie(a1x, a1y, a2x, a2y, FARBE.mass, 0.9);
    // Schrägstriche als Maßbegrenzung
    const s = Math.max(Math.abs(versatz) * 0.12, 20);
    for (const [px, py] of [[a1x, a1y], [a2x, a2y]] as const) this.linie(px - s, py - s, px + s, py + s, FARBE.mass, 1.2);
    let wink = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    if (wink > 90) wink -= 180;
    if (wink < -90) wink += 180;
    // Beschriftung etwas außerhalb der Maßlinie (in Versatzrichtung)
    const mx = (a1x + a2x) / 2 + nx * 0.25;
    const my = (a1y + a2y) / 2 + ny * 0.25;
    return this.text(mx, my, beschriftung, { farbe: FARBE.mass, drehung: wink, fett: true });
  }

  /** Winkelbogen am Punkt (cx, cy) von Richtung w1 bis w2 (Grad, mathematisch positiv) */
  winkel(cx: number, cy: number, r: number, w1: number, w2: number, beschriftung: string): this {
    const p = (w: number): [number, number] => [cx + r * Math.cos((w * Math.PI) / 180), cy + r * Math.sin((w * Math.PI) / 180)];
    const [x1, y1] = p(w1);
    const [x2, y2] = p(w2);
    this.erweitere(x1, y1);
    this.erweitere(x2, y2);
    const gross = Math.abs(w2 - w1) > 180 ? 1 : 0;
    const sweep = w2 > w1 ? 0 : 1;
    this.teile.push(`<path d="M${f(x1)},${f(-y1)} A${f(r)},${f(r)} 0 ${gross} ${sweep} ${f(x2)},${f(-y2)}" fill="none" stroke="${FARBE.warn}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`);
    const [tx, ty] = p((w1 + w2) / 2);
    const [tx2, ty2] = [cx + (tx - cx) * 1.45, cy + (ty - cy) * 1.45];
    return this.text(tx2, ty2, beschriftung, { farbe: FARBE.warn, fett: true });
  }

  /** Erdreich-/Boden-Schraffur als Linie */
  boden(x1: number, x2: number, y: number): this {
    this.linie(x1, y, x2, y, FARBE.boden, 2);
    const schritt = Math.max((x2 - x1) / 30, 80);
    for (let x = x1; x < x2; x += schritt) this.linie(x, y, x - schritt * 0.6, y - schritt * 0.6, FARBE.boden, 0.6);
    return this;
  }

  /** Fertige SVG-Zeichenkette; Breite in px nur für das Seitenverhältnis */
  svg(rand = 0.08): string {
    if (!isFinite(this.minX)) return '<svg xmlns="http://www.w3.org/2000/svg"/>';
    // Textbreiten schätzen (ca. 0,55 × Schriftgröße je Zeichen) und den Zeichenbereich erweitern
    for (let k = 0; k < 2; k++) {
      const fs0 = Math.max(this.maxX - this.minX, this.maxY - this.minY) * (1 + 2 * rand) * 0.022;
      for (const t of this.texte) {
        const w = t.n * 0.55 * fs0 * t.g;
        const x1 = t.anker === 'start' ? t.x : t.anker === 'end' ? t.x - w : t.x - w / 2;
        this.erweitere(x1, t.y);
        this.erweitere(x1 + w, t.y + fs0 * t.g);
      }
    }
    const b = this.maxX - this.minX;
    const h = this.maxY - this.minY;
    const r = Math.max(b, h) * rand;
    const vb = [this.minX - r, -this.maxY - r, b + 2 * r, h + 2 * r];
    const fs = Math.max(vb[2]!, vb[3]!) * 0.022;
    const inhalt = this.teile.join('').replace(/font-size="\{\{FS\}\}" data-g="([\d.]+)"/g, (_, g) => `font-size="${f(fs * Number(g))}"`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(f).join(' ')}" font-family="system-ui, sans-serif" role="img">${inhalt}</svg>`;
  }
}

function f(x: number): string {
  return (Math.round(x * 10) / 10).toString();
}
