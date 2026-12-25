import { describe, expect, it } from 'vitest';
import { Skizze } from '../src/bemessung/zeichnung';
import { standardwerte } from '../src/formular';
import { rechne } from '../src/rechnen';

const texte = (svg: string) => [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)" text-anchor="(\w+)"([^>]*)>([^<]*)<\/text>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), fs: Number(m[3]), anker: m[4]!, gedreht: m[5]!.includes('rotate(-90') || m[5]!.includes('rotate(90'), t: m[6]! }));
/** Rechteck eines (waagerechten oder senkrechten) Textes in SVG-Koordinaten */
const kasten = (k: ReturnType<typeof texte>[number]): [number, number, number, number] => {
  const w = k.t.length * 0.5 * k.fs, h = 0.8 * k.fs;
  if (k.gedreht) return [k.x - h / 2, k.y - w / 2, k.x + h / 2, k.y + w / 2];
  const x0 = k.anker === 'start' ? k.x : k.anker === 'end' ? k.x - w : k.x - w / 2;
  return [x0, k.y - 0.75 * k.fs, x0 + w, k.y + 0.05 * k.fs];
};
const ueber = (a: [number, number, number, number], b: [number, number, number, number]): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

describe('Texte und Maße in den Skizzen gut lesbar (Issue #20)', () => {
  it('Maßzahl steht neben der Maßlinie, nicht darauf', () => {
    const s = new Skizze();
    s.rect(0, 0, 2000, 1000);
    s.mass(0, 0, 2000, 0, -300, '200 cm');
    const [t] = texte(s.svg());
    // Maßlinie bei y = -300 (SVG: +300); Textmitte mindestens eine halbe Schrifthöhe darunter
    expect(t!.y - 300).toBeGreaterThanOrEqual(0.5 * t!.fs);
  });

  it('Beschriftung weicht einer Maßzahl aus', () => {
    const s = new Skizze();
    s.rect(0, 0, 4000, 2600, '#eee');
    s.mass(-300, 0, -300, 2600, 350, 'lichte Höhe 260 cm');
    s.hinweis(1000, 1000, 'Verschwertung (Bohle, je Kreuzung 3 Schrauben)', -700, 1300);
    const [masz, hinweis] = texte(s.svg());
    expect(masz!.gedreht).toBe(true);
    expect(ueber(kasten(masz!), kasten(hinweis!))).toBe(false);
  });

  it('alle Texte haben einen weißen Rand', () => {
    const svg = rechne('wand', standardwerte('wand')).ergebnis.zeichnungen[0]!.svg;
    const t = svg.match(/<text [^>]*>/g)!;
    expect(t.length).toBeGreaterThan(3);
    for (const x of t) expect(x).toContain('paint-order="stroke"');
  });

  it('Beschriftungen der Strebstütze überlappen sich nicht', () => {
    const svg = rechne('wand', standardwerte('wand')).ergebnis.zeichnungen[0]!.svg;
    const k = texte(svg).filter((t) => !/ = /.test(t.t));
    for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) {
      expect(ueber(kasten(k[i]!), kasten(k[j]!)), `${k[i]!.t} / ${k[j]!.t}`).toBe(false);
    }
  });
});
