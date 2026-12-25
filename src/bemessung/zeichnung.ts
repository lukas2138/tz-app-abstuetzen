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

/** Text, der erst beim Rendern platziert wird (Schriftgröße hängt vom Zeichenbereich ab) – Issue #20 */
interface Textteil {
  /** Platzhalter in `teile`, wird beim Rendern ersetzt */
  nr: number;
  x: number;
  y: number;
  t: string;
  anker: 'start' | 'middle' | 'end';
  g: number;
  farbe: string;
  fett: boolean;
  drehung: number;
  /** frei: darf senkrecht zur Leserichtung ausweichen; mass: Maßzahl neben der Maßlinie; leiter: Beschriftung mit Hinweislinie; fest: bleibt */
  art: 'frei' | 'mass' | 'leiter' | 'fest';
  /** mass: Einheitsnormale zur Maßlinie (bevorzugte Seite) und Länge der Maßlinie */
  nx?: number;
  ny?: number;
  ml?: number;
  /** leiter: Punkt am Bauteil */
  ax?: number;
  ay?: number;
  farbeLeiter?: string;
}

interface Hindernis {
  x0: number; y0: number; x1: number; y1: number;
  /** Polygon (Punkte) oder Strecke (2 Punkte, mit Strichstärke als Toleranz) */
  pkte: [number, number][];
  strecke: boolean;
}

/** durchscheinende oder leere Füllungen sind keine Hindernisse (z. B. Umriss der Abstützfläche) */
function deckend(fill: string): boolean {
  if (fill === 'none' || fill === 'transparent') return false;
  const m = /rgba\([^)]*,\s*([\d.]+)\)/.exec(fill);
  return !m || Number(m[1]) >= 0.3;
}

function innen(pkte: [number, number][], px: number, py: number): boolean {
  let ok = false;
  for (let i = 0, j = pkte.length - 1; i < pkte.length; j = i++) {
    const [xi, yi] = pkte[i]!, [xj, yj] = pkte[j]!;
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
}

function abstandStrecke(px: number, py: number, [ax, ay]: [number, number], [bx, by]: [number, number]): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export class Skizze {
  private teile: string[] = [];
  private texte: Textteil[] = [];
  private hindernisse: Hindernis[] = [];
  private minX = Infinity;
  private maxX = -Infinity;
  private minY = Infinity;
  private maxY = -Infinity;

  constructor(private readonly schrift = 1) {}

  private hindernis(pkte: [number, number][], strecke: boolean): void {
    const xs = pkte.map((p) => p[0]), ys = pkte.map((p) => p[1]);
    this.hindernisse.push({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), pkte, strecke });
  }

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
    if (deckend(fill) && pkte.length >= 3) this.hindernis(pkte, false);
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
    this.hindernis([[x1, y1], [x2, y2]], true);
    this.teile.push(`<line x1="${f(x1)}" y1="${f(-y1)}" x2="${f(x2)}" y2="${f(-y2)}" stroke="${farbe}" stroke-width="${sw}" vector-effect="non-scaling-stroke"${strich ? ` stroke-dasharray="${strich}"` : ''}/>`);
    return this;
  }

  kreis(x: number, y: number, r: number, fill = FARBE.bolzen, stroke = ''): this {
    this.erweitere(x - r, y - r);
    this.erweitere(x + r, y + r);
    if (deckend(fill)) this.hindernis([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]], false);
    this.teile.push(`<circle cx="${f(x)}" cy="${f(-y)}" r="${f(r)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="0.8" vector-effect="non-scaling-stroke"` : ''}/>`);
    return this;
  }

  /**
   * Text in mm-Koordinaten; Größe relativ zur Zeichnung (wird beim Rendern skaliert).
   * Texte stehen mit weißem Rand und weichen beim Rendern Linien, Bauteilen und anderen Texten aus (Issue #20),
   * es sei denn `fest` ist gesetzt.
   */
  text(x: number, y: number, t: string, opt: { anker?: 'start' | 'middle' | 'end'; farbe?: string; fett?: boolean; drehung?: number; groesse?: number; fest?: boolean } = {}): this {
    return this.textteil({ x, y, t, anker: opt.anker ?? 'middle', g: (opt.groesse ?? 1) * this.schrift, farbe: opt.farbe ?? '#111827', fett: !!opt.fett, drehung: opt.drehung ?? 0, art: opt.fest ? 'fest' : 'frei' });
  }

  /** Beschriftung mit Hinweislinie vom Bauteilpunkt (ax, ay) zur Textstelle (lx, ly); der Text weicht bei Bedarf aus */
  hinweis(ax: number, ay: number, t: string, lx: number, ly: number, opt: { farbe?: string; groesse?: number } = {}): this {
    this.erweitere(ax, ay);
    const rechts = lx >= ax;
    return this.textteil({ x: lx + (rechts ? 25 : -25), y: ly - 20, t, anker: rechts ? 'start' : 'end', g: (opt.groesse ?? 0.7) * this.schrift, farbe: opt.farbe ?? '#111827', fett: false, drehung: 0, art: 'leiter', ax, ay, farbeLeiter: opt.farbe ?? '#111827' });
  }

  private textteil(t: Omit<Textteil, 'nr'>): this {
    this.erweitere(t.x, t.y);
    const nr = this.teile.length;
    this.teile.push('');
    this.texte.push({ ...t, nr });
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
    // Maßzahl neben der Maßlinie (in Versatzrichtung), Abstand und Ausweichen beim Rendern
    const vl = Math.abs(versatz) || 1;
    return this.textteil({ x: (a1x + a2x) / 2, y: (a1y + a2y) / 2, t: beschriftung, anker: 'middle', g: this.schrift, farbe: FARBE.mass, fett: true, drehung: wink, art: 'mass', nx: nx / vl, ny: ny / vl, ml: l });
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

  /** Rechteck eines Textes (Punkte, y oben) bei Mittelpunkt-Verschiebung (dx, dy) */
  private kasten(t: Textteil, x: number, y: number, fs: number): [number, number][] {
    const h = fs * t.g, w = t.t.length * 0.56 * fs * t.g * (t.fett ? 1.06 : 1);
    const xa = t.anker === 'start' ? 0 : t.anker === 'end' ? -w : -w / 2;
    // Grundlinie bei y: Schrift reicht etwa 0,75 h nach oben und 0,25 h nach unten; Maßzahlen sind mittig gesetzt
    const ya = t.art === 'mass' ? -h / 2 : -0.25 * h;
    const r = (t.drehung * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    return [[xa, ya], [xa + w, ya], [xa + w, ya + h], [xa, ya + h]].map(([u, v]) => [x + u! * c - v! * s, y + u! * s + v! * c] as [number, number]);
  }

  /** Zahl der Treffer eines Textkastens mit Bauteilen, Linien und bereits gesetzten Texten */
  private treffer(k: [number, number][], fs: number, g: number, belegt: [number, number][][], ohne: Set<number>): number {
    const tol = 0.12 * fs * g;
    const [p0, p1, , p3] = k as [[number, number], [number, number], [number, number], [number, number]];
    const xs = k.map((p) => p[0]), ys = k.map((p) => p[1]);
    const bx0 = Math.min(...xs) - tol, bx1 = Math.max(...xs) + tol, by0 = Math.min(...ys) - tol, by1 = Math.max(...ys) + tol;
    const kand = this.hindernisse.filter((h, i) => !ohne.has(i) && h.x1 >= bx0 && h.x0 <= bx1 && h.y1 >= by0 && h.y0 <= by1);
    const nahe = belegt.filter((b) => {
      const qx = b.map((p) => p[0]), qy = b.map((p) => p[1]);
      return Math.max(...qx) >= bx0 && Math.min(...qx) <= bx1 && Math.max(...qy) >= by0 && Math.min(...qy) <= by1;
    });
    let n = 0;
    // Abtastpunkte etwa alle 0,4 Schrifthöhen, damit auch schmale Nachbartexte erkannt werden
    const lu = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), lv = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) || 1;
    const nu = Math.max(4, Math.ceil(lu / (0.4 * lv))), nv = 3;
    for (let a = 0; a <= nu; a++) {
      for (let b = 0; b <= nv; b++) {
        const u = 0.04 + (0.92 * a) / nu, v = 0.1 + (0.8 * b) / nv;
        const px = p0[0] + (p1[0] - p0[0]) * u + (p3[0] - p0[0]) * v;
        const py = p0[1] + (p1[1] - p0[1]) * u + (p3[1] - p0[1]) * v;
        // Gewichtung: auf anderem Text 6, auf einem Bauteil 2, auf einer Linie 1
        let w = 0;
        for (const b2 of nahe) if (innen(b2, px, py)) { w = 6; break; }
        if (!w) for (const h of kand) {
          if (px < h.x0 - tol || px > h.x1 + tol || py < h.y0 - tol || py > h.y1 + tol) continue;
          if (h.strecke ? abstandStrecke(px, py, h.pkte[0]!, h.pkte[1]!) < tol : innen(h.pkte, px, py)) { w = Math.max(w, h.strecke ? 1 : 2); if (w === 2) break; }
        }
        n += w;
      }
    }
    return n;
  }

  /** Lage aller Texte festlegen: jeweils die erste Stelle ohne (bzw. mit den wenigsten) Überschneidungen */
  private platzieren(fs: number): { t: Textteil; x: number; y: number; frei: boolean }[] {
    const belegt: [number, number][][] = [];
    const erg: { t: Textteil; x: number; y: number; frei: boolean }[] = [];
    const rang = { fest: 0, mass: 1, frei: 2, leiter: 3 } as const;
    const folge = [...this.texte].sort((a, b) => rang[a.art] - rang[b.art]);
    for (const t of folge) {
      const h = fs * t.g;
      const kand: [number, number][] = [];
      if (t.art === 'fest') kand.push([t.x, t.y]);
      else if (t.art === 'mass') {
        const nx = t.nx ?? 0, ny = t.ny ?? 1, ux = ny, uy = -nx;
        for (const seite of [1, -1]) for (const a of [0, 0.25, -0.25, 0.4, -0.4]) for (const d of [0.75, 1.2, 1.8]) {
          kand.push([t.x + seite * nx * d * h + ux * a * (t.ml ?? 0), t.y + seite * ny * d * h + uy * a * (t.ml ?? 0)]);
        }
      } else if (t.art === 'frei') {
        const r = (t.drehung * Math.PI) / 180, nx = -Math.sin(r), ny = Math.cos(r);
        for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 6, -6]) kand.push([t.x + nx * k * 0.6 * h, t.y + ny * k * 0.6 * h]);
      } else {
        const aussen = t.anker === 'end' ? -1 : 1;
        const liste: [number, number, number][] = [];
        for (const dx of [0, 2, 4, 7, 10]) for (const k of [0, -1, 1, -2, 2, -3, 3, -4, 4, -6, 6, -8, 8]) liste.push([dx * 0.7 + Math.abs(k) * 1.25, dx, k]);
        liste.sort((a, b) => a[0] - b[0]);
        for (const [, dx, k] of liste) kand.push([t.x + aussen * dx * h, t.y + k * 1.25 * h]);
      }
      // Hinweislinie und Maßlinie gehören zum Text: die eigene Maßlinie liegt außerhalb des Kastens, Hinweislinien sind keine Hindernisse
      let best: [number, number] = kand[0]!, bestN = Infinity;
      for (const [x, y] of kand) {
        const n = this.treffer(this.kasten(t, x, y, fs), fs, t.g, belegt, new Set());
        if (n < bestN) { best = [x, y]; bestN = n; }
        if (n === 0) break;
      }
      belegt.push(this.kasten(t, best[0], best[1], fs));
      erg.push({ t, x: best[0], y: best[1], frei: bestN === 0 });
    }
    return erg;
  }

  /** Fertige SVG-Zeichenkette; Breite in px nur für das Seitenverhältnis */
  svg(rand = 0.08): string {
    if (!isFinite(this.minX)) return '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const groesse = (): number => Math.max(this.maxX - this.minX, this.maxY - this.minY) * (1 + 2 * rand) * 0.022;
    // Zeichenbereich um die geschätzten Textkästen erweitern (Schriftgröße hängt vom Bereich ab – zweimal angleichen)
    for (let k = 0; k < 2; k++) {
      const fs0 = groesse();
      for (const t of this.texte) for (const [x, y] of this.kasten(t, t.x, t.y, fs0)) this.erweitere(x, y);
    }
    let lage = this.platzieren(groesse());
    for (const l of lage) for (const [x, y] of this.kasten(l.t, l.x, l.y, groesse())) this.erweitere(x, y);
    const fs = groesse();
    lage = this.platzieren(fs);
    for (const l of lage) for (const [x, y] of this.kasten(l.t, l.x, l.y, fs)) this.erweitere(x, y);
    const b = this.maxX - this.minX;
    const h = this.maxY - this.minY;
    const r = Math.max(b, h) * rand;
    const vb = [this.minX - r, -this.maxY - r, b + 2 * r, h + 2 * r];
    const teile = [...this.teile];
    const leiter: string[] = [];
    const texte: string[] = [];
    for (const { t, x, y, frei } of lage) {
      const g = fs * t.g;
      // kein freier Platz gefunden: Text auf hellem Grund, damit er auf Bauteilen lesbar bleibt
      if (!frei && t.art !== 'fest') {
        const k = this.kasten(t, x, y, fs);
        const pad = 0.15 * g;
        const c = k.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
        const gross = k.map(([px, py]) => {
          const dx = px - c[0]!, dy = py - c[1]!, l = Math.hypot(dx, dy) || 1;
          return [px + (dx / l) * pad * 1.4, py + (dy / l) * pad * 1.4] as [number, number];
        });
        texte.push(`<polygon points="${gross.map(([px, py]) => `${f(px)},${f(-py)}`).join(' ')}" fill="#fff" fill-opacity="0.88" stroke="none"/>`);
      }
      const rot = t.drehung ? ` transform="rotate(${f(-t.drehung)} ${f(x)} ${f(-y)})"` : '';
      const mitte = t.art === 'mass' ? ' dominant-baseline="central"' : '';
      texte.push(`<text x="${f(x)}" y="${f(-y)}" font-size="${f(g)}" text-anchor="${t.anker}"${mitte} fill="${t.farbe}"${t.fett ? ' font-weight="700"' : ''} stroke="#fff" stroke-width="${f(g * 0.22)}" stroke-linejoin="round" paint-order="stroke"${rot}>${esc(t.t)}</text>`);
      if (t.art === 'leiter') {
        const ey = y + 0.3 * g;
        const kx = t.anker === 'end' ? x + 0.25 * g : x - 0.25 * g;
        leiter.push(`<line x1="${f(t.ax!)}" y1="${f(-t.ay!)}" x2="${f(kx)}" y2="${f(-ey)}" stroke="${t.farbeLeiter}" stroke-width="0.6" vector-effect="non-scaling-stroke"/>`);
      }
    }
    // Hinweislinien über den Bauteilen, Texte zuoberst
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(f).join(' ')}" font-family="system-ui, sans-serif" role="img">${teile.join('')}${leiter.join('')}${texte.join('')}</svg>`;
  }
}

function f(x: number): string {
  return (Math.round(x * 10) / 10).toString();
}
