// Nachweise nach DIN EN 1995-1-1 (Eurocode 5) mit deutschem NA.
// Einheiten intern: N, mm, N/mm².
import { GAMMA_M_HOLZ, GAMMA_M_VERBINDUNG, type Holz } from './material';

export const fd = (fk: number, kmod: number, gammaM = GAMMA_M_HOLZ): number => (kmod * fk) / gammaM;

export interface Knick {
  lef: number;
  i: number;
  lambda: number;
  lambdaRel: number;
  kc: number;
}

/** Knickbeiwert kc nach EC5 6.3.2 (Gl. 6.21–6.30). */
export function knick(holz: Holz, lef: number, i: number): Knick {
  const lambda = lef / i;
  const lambdaRel = (lambda / Math.PI) * Math.sqrt(holz.fc0k / holz.E005);
  let kc = 1;
  if (lambdaRel > 0.3) {
    const k = 0.5 * (1 + holz.betaC * (lambdaRel - 0.3) + lambdaRel * lambdaRel);
    kc = 1 / (k + Math.sqrt(k * k - lambdaRel * lambdaRel));
  }
  return { lef, i, lambda, lambdaRel, kc: Math.min(1, kc) };
}

export interface Querschnitt {
  /** Rechteck: b = Breite, h = Höhe; rund: d */
  art: 'rechteck' | 'rund';
  b: number;
  h: number;
}

export const rechteck = (b: number, h: number): Querschnitt => ({ art: 'rechteck', b, h });
export const rund = (d: number): Querschnitt => ({ art: 'rund', b: d, h: d });

export function flaeche(q: Querschnitt): number {
  return q.art === 'rund' ? (Math.PI * q.b * q.b) / 4 : q.b * q.h;
}

/** Trägheitsradien [i_um_y (Biegung um starke Achse, Ausweichen in h), i_um_z] */
export function traegheitsradien(q: Querschnitt): [number, number] {
  if (q.art === 'rund') return [q.b / 4, q.b / 4];
  return [q.h / Math.sqrt(12), q.b / Math.sqrt(12)];
}

export const qsText = (q: Querschnitt): string =>
  q.art === 'rund' ? `Ø ${Math.round(q.b / 10)} cm` : `${Math.round(q.b / 10)}/${Math.round(q.h / 10)} cm`;

export interface DruckstabErgebnis {
  A: number;
  knickY: Knick;
  knickZ: Knick;
  kc: number;
  fc0d: number;
  Rd: number;
}

/**
 * Druckstab (zentrisch) mit Knicken nach EC5 6.3.2.
 * lefY: Knicklänge für Ausweichen in Richtung h, lefZ: in Richtung b.
 */
export function druckstab(holz: Holz, q: Querschnitt, lefY: number, lefZ: number, kmod: number): DruckstabErgebnis {
  const A = flaeche(q);
  const [iy, iz] = traegheitsradien(q);
  const knickY = knick(holz, lefY, iy);
  const knickZ = knick(holz, lefZ, iz);
  const kc = Math.min(knickY.kc, knickZ.kc);
  const fc0d = fd(holz.fc0k, kmod);
  return { A, knickY, knickZ, kc, fc0d, Rd: kc * fc0d * A };
}

/**
 * Druck rechtwinklig zur Faser (EC5 6.1.5, Fassung A2 mit wirksamer Kontaktlänge).
 * kc90 wird konservativ mit 1,0 angesetzt.
 * kontaktLaenge: Länge der Lastfläche in Faserrichtung des gedrückten Holzes,
 * ueberstand: je Seite verfügbarer Holzüberstand (für die Verlängerung um ≤ 30 mm).
 */
export function druckQuer(holz: Holz, breite: number, kontaktLaenge: number, ueberstandLinks: number, ueberstandRechts: number, kmod: number): { Aef: number; fc90d: number; Rd: number } {
  const zu = (u: number): number => Math.max(0, Math.min(30, u, kontaktLaenge));
  const lef = kontaktLaenge + zu(ueberstandLinks) + zu(ueberstandRechts);
  const Aef = breite * lef;
  const fc90d = fd(holz.fc90k, kmod);
  return { Aef, fc90d, Rd: fc90d * Aef };
}

/** Druck unter dem Winkel α zur Faser (EC5 Gl. 6.16), kc90 = 1. α in Grad. */
export function fcAlphaD(holz: Holz, alphaGrad: number, kmod: number): number {
  const a = (alphaGrad * Math.PI) / 180;
  const fc0d = fd(holz.fc0k, kmod);
  const fc90d = fd(holz.fc90k, kmod);
  const s = Math.sin(a);
  const c = Math.cos(a);
  return fc0d / ((fc0d / fc90d) * s * s + c * c);
}

export interface BiegeErgebnis {
  sigmaM: number;
  fmd: number;
  tau: number;
  fvd: number;
  etaM: number;
  etaV: number;
}

/** Biegung um die starke Achse und Schub für Rechteckquerschnitt (kh konservativ = 1). */
export function biegungSchub(holz: Holz, q: Querschnitt, Md: number, Vd: number, kmod: number): BiegeErgebnis {
  const W = q.art === 'rund' ? (Math.PI * q.b ** 3) / 32 : (q.b * q.h * q.h) / 6;
  const sigmaM = Md / W;
  const fmd = fd(holz.fmk, kmod);
  const bef = q.art === 'rund' ? q.b : holz.kcr * q.b;
  const A = q.art === 'rund' ? flaeche(q) : bef * q.h;
  const tau = q.art === 'rund' ? (4 / 3) * (Vd / A) : (1.5 * Vd) / A;
  const fvd = fd(holz.fvk, kmod);
  return { sigmaM, fmd, tau, fvd, etaM: sigmaM / fmd, etaV: tau / fvd };
}

// ---------------- Stabdübel / Bolzen (EC5 Abschnitt 8) ----------------

/** charakteristische Lochleibungsfestigkeit für Bolzen (EC5 Gl. 8.32/8.31), α in Grad */
export function fhk(holz: Holz, d: number, alphaGrad: number): number {
  const fh0 = 0.082 * (1 - 0.01 * d) * holz.rhok;
  const k90 = holz.laubholz ? 0.9 + 0.015 * d : 1.35 + 0.015 * d;
  const a = (alphaGrad * Math.PI) / 180;
  return fh0 / (k90 * Math.sin(a) ** 2 + Math.cos(a) ** 2);
}

/** Fließmoment Bolzen (EC5 Gl. 8.30), fuk in N/mm² (4.6: 400) */
export const myRk = (d: number, fuk = 400): number => 0.3 * fuk * d ** 2.6;

/**
 * Einschnittige Verbindung Holz – dickes Stahlblech/starres Bauteil (EC5 Gl. 8.10 c–e),
 * Einhängeeffekt (Fax) wird vernachlässigt (auf der sicheren Seite).
 */
export function bolzenHolzStarr(holz: Holz, t1: number, d: number, alphaGrad: number, kmod: number): { Rk: number; Rd: number } {
  const fh = fhk(holz, d, alphaGrad);
  const My = myRk(d);
  const c = fh * t1 * d;
  const dd = fh * t1 * d * (Math.sqrt(2 + (4 * My) / (fh * d * t1 * t1)) - 1);
  const e = 2.3 * Math.sqrt(My * fh * d);
  const Rk = Math.min(c, dd, e);
  return { Rk, Rd: (kmod * Rk) / GAMMA_M_VERBINDUNG };
}

/** Einschnittige Holz-Holz-Verbindung (EC5 Gl. 8.6 a–f), Fax = 0. */
export function bolzenHolzHolz(
  holz: Holz, t1: number, alpha1: number, t2: number, alpha2: number, d: number, kmod: number,
): { Rk: number; Rd: number } {
  const fh1 = fhk(holz, d, alpha1);
  const fh2 = fhk(holz, d, alpha2);
  const b = fh2 / fh1;
  const My = myRk(d);
  const r = t2 / t1;
  const a = fh1 * t1 * d;
  const bb = fh2 * t2 * d;
  const c = ((fh1 * t1 * d) / (1 + b)) * (Math.sqrt(b + 2 * b * b * (1 + r + r * r) + b ** 3 * r * r) - b * (1 + r));
  const dd = ((1.05 * fh1 * t1 * d) / (2 + b)) * (Math.sqrt(2 * b * (1 + b) + (4 * b * (2 + b) * My) / (fh1 * d * t1 * t1)) - b);
  const e = ((1.05 * fh1 * t2 * d) / (1 + 2 * b)) * (Math.sqrt(2 * b * b * (1 + b) + (4 * b * (1 + 2 * b) * My) / (fh1 * d * t2 * t2)) - b);
  const f = 1.15 * Math.sqrt((2 * b) / (1 + b)) * Math.sqrt(2 * My * fh1 * d);
  const Rk = Math.min(a, bb, c, dd, e, f);
  return { Rk, Rd: (kmod * Rk) / GAMMA_M_VERBINDUNG };
}

/** wirksame Anzahl hintereinanderliegender Bolzen in Faserrichtung (EC5 Gl. 8.34), a1 in mm */
export function nef(n: number, a1: number, d: number): number {
  if (n <= 1) return n;
  return Math.min(n, n ** 0.9 * Math.pow(a1 / (13 * d), 0.25));
}

/** Mindestabstände Bolzen (EC5 Tab. 8.4) für Kraft-Faser-Winkel 0° (Kraft in Faserrichtung). */
export function bolzenAbstaende(d: number): { a1: number; a2: number; a3t: number; a3c: number; a4: number } {
  return { a1: 5 * d, a2: 4 * d, a3t: Math.max(7 * d, 80), a3c: 4 * d, a4: 3 * d };
}
