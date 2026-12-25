import { TITAN_RAHMEN } from './bemessung/titanhv';
// Formular-Beschreibung aller Abstützarten (Felder, Standardwerte, Hilfetexte).

export type Wert = number | string | boolean;

export interface Feld {
  id: string;
  label: string;
  typ: 'zahl' | 'auswahl' | 'check';
  einheit?: string;
  standard: Wert;
  min?: number;
  max?: number;
  schritt?: number;
  optionen?: [string, string][];
  hilfe?: string;
  /** nur anzeigen, wenn Bedingung erfüllt */
  wenn?: (w: Record<string, Wert>) => boolean;
}

export interface Gruppe {
  titel: string;
  felder: Feld[];
  hinweis?: string;
  /** Gruppe nur anzeigen, wenn Bedingung erfüllt */
  wenn?: (w: Record<string, Wert>) => boolean;
}

/** Last bekannt (bemessen) – im Gegensatz zu „Tragfähigkeit ermitteln“ (Issue #4) */
export const lastBekannt = (w: Record<string, Wert>): boolean => w.modus !== 'tragfaehigkeit';

const ziel = (fest: Feld | null, hinweis: string): Gruppe => ({
  titel: 'Berechnungsziel',
  hinweis,
  felder: [
    { id: 'modus', label: 'Berechnungsziel', typ: 'auswahl', standard: 'bemessen', optionen: [['bemessen', 'Last bekannt – Abstützung bemessen'], ['tragfaehigkeit', 'Last unbekannt – Tragfähigkeit ermitteln']] },
    ...(fest ? [{ ...fest, wenn: (w: Record<string, Wert>) => !lastBekannt(w) && (fest.wenn ? fest.wenn(w) : true) }] : []),
  ],
});
const ZIEL_HINWEIS = 'Bei unbekannter Last wird der Aufbau festgelegt und die größte aufnehmbare Last ermittelt. Die Last wird dabei vollständig als veränderliche Last angesetzt (γ = 1,5) – das liegt für jede Zusammensetzung auf der sicheren Seite.'

export type ArtId = 'decke' | 'kreuz' | 'wand' | 'spreize' | 'schraeg' | 'pkw' | 'oeffnung';

/** Felder, die bis Issue #21 in m eingegeben wurden – gespeicherte Werte werden beim Laden auf cm umgerechnet */
export const FRUEHER_M: string[] = ['abstand', 'achsabstand', 'bockAbstand', 'breite', 'gebaeudehoehe', 'h1', 'h2', 'h3', 'hoehe', 'hoeheUnten', 'holzLaenge', 'jochabstand', 'laenge', 'lichteHoehe', 'oeBreite', 'oeHoehe', 'reihenabstand', 'versatz', 'wandBreite', 'wandHoehe', 'widerL'];

export const ARTEN: { id: ArtId; titel: string; kurz: string; text: string }[] = [
  { id: 'decke', titel: 'Decke lotrecht abstützen', kurz: 'Decke', text: 'Holzstützen/Schwelljoch, Schalungs- oder Spindelstützen (TITAN HV) oder EGS-Türme unter einer Decke' },
  { id: 'kreuz', titel: 'Kreuzholzstapel', kurz: 'Kreuzstapel', text: 'hohe Vertikallasten auf kleiner Fläche, Säulenersatz' },
  { id: 'wand', titel: 'Wand – Strebstütze', kurz: 'Strebstütze', text: 'Strebstützbock 1- bis 3-fach gegen Umkippen einer Wand' },
  { id: 'spreize', titel: 'Spreize / Sprengwerk', kurz: 'Sprengwerk', text: 'waagerechte Abstützung zwischen zwei Wänden' },
  { id: 'schraeg', titel: 'Schräge Decke', kurz: 'Schräge Decke', text: 'Rutschfläche – lotrechte oder Rechtwinkelmethode' },
  { id: 'pkw', titel: 'Schnellabstützung PKW (EGS)', kurz: 'PKW (EGS)', text: 'kurzfristige Sicherung eines Fahrzeugs mit EGS-Teilen' },
  { id: 'oeffnung', titel: 'Fenster- und Türsicherung', kurz: 'Fenster/Tür', text: 'Holzrahmen mit Verkeilung in einer Fenster- oder Türöffnung (konstruktiv)' },
];

const nachbeben = (w: Record<string, Wert>): boolean => w.nachbeben === true;
/** Wand mit EGS-Wandabstützung statt Holz-Strebstützbock (Issue #12) */
/** Deckenabstützung mit Türmen aus TITAN HV */
export const titanTurm = (w: Record<string, Wert>): boolean => w.system === 'titan' && w.titanAusf === 'turm';
/** ohne eigene Hölzer unter dem System (EGS-Türme, TITAN-Türme) */
function ohneEgs(w: Record<string, Wert>): boolean {
  return w.system !== 'egs' && !titanTurm(w);
}
export const egsWand = (w: Record<string, Wert>): boolean => w.wandSystem === 'egs42' || w.wandSystem === 'egs21';
void nachbeben;

export const HOLZ: Gruppe = {
  titel: 'Holz und Einsatzdauer',
  felder: [
    { id: 'holz', label: 'Festigkeitsklasse', typ: 'auswahl', standard: 'C24', optionen: [['C24', 'C24 Nadelholz (S10 / alte GK II)'], ['C30', 'C30 Nadelholz (S13)'], ['GL24h', 'GL24h Brettschichtholz'], ['D30', 'D30 Laubholz (Eiche)']], hilfe: 'Nur sortiertes, gekennzeichnetes Holz einer Klasse zuordnen. Unsortiertes Holz nicht als tragend ansetzen.' },
    { id: 'nkl', label: 'Feuchte / Nutzungsklasse', typ: 'auswahl', standard: '2', optionen: [['1', 'NKL 1 – beheizter Innenraum'], ['2', 'NKL 2 – überdacht, trockenes Holz'], ['3', 'NKL 3 – bewittert, nasses oder frisches Holz']], hilfe: 'NKL 3 reduziert zusätzlich die Handbuchwerte um 1/3 (Handbuch S. 114).' },
    { id: 'kled', label: 'Standzeit der Abstützung', typ: 'auswahl', standard: 'mittel', optionen: [['kurz', 'unter 1 Woche'], ['mittel', '1 Woche bis 6 Monate'], ['lang', '6 Monate bis 10 Jahre']], hilfe: 'Bestimmt kmod (Klasse der Lasteinwirkungsdauer nach EC5).' },
    { id: 'nachbeben', label: 'Nachbeben, Erschütterungen oder erneutes Schadensereignis möglich', typ: 'check', standard: false, hilfe: 'Aussteifung 10 % statt 2 % der Vertikallast (FEMA); keine Flächenfachwerke (Handbuch S. 41).' },
  ],
};

export const LAST: Gruppe = {
  titel: 'Lastermittlung Decke',
  wenn: lastBekannt,
  hinweis: 'Wichten nach Handbuch (Beton/Mauerwerk bis 25 kN/m³). Faustregel FEMA/Handbuch: Massivbau – 2 intakte Geschosse tragen 1 zerstörtes; Holz-/Stahlskelettbau – 1 intaktes Geschoss trägt 1 zerstörtes. Aufliegender Schutt kommt hinzu.',
  felder: [
    { id: 'deckenart', label: 'Deckenart', typ: 'auswahl', standard: 'stb', optionen: [['stb', 'Stahlbeton-Massivdecke'], ['holz', 'Holzbalkendecke / Fertigteildecke (Eigenlast eingeben)']] },
    { id: 'dicke', label: 'Dicke tragende Decke', typ: 'zahl', einheit: 'cm', standard: 20, min: 5, max: 60, schritt: 1, wenn: (w) => w.deckenart === 'stb' },
    { id: 'eigenlast', label: 'Eigenlast der Decke', typ: 'zahl', einheit: 'kN/m²', standard: 0, min: 0, max: 20, schritt: 0.1, hilfe: 'aus Bauplänen/Herstellerangaben bzw. Schichtaufbau ermitteln', wenn: (w) => w.deckenart === 'holz' },
    { id: 'aufbau', label: 'Fußbodenaufbau (Estrich o. ä.)', typ: 'zahl', einheit: 'cm', standard: 6, min: 0, max: 30, schritt: 1, hilfe: 'mit 25 kN/m³ angesetzt (sichere Seite)' },
    { id: 'anzahlDecken', label: 'abzutragende Decken (übereinander)', typ: 'zahl', standard: 1, min: 1, max: 6, schritt: 1 },
    { id: 'schutt', label: 'Schutthöhe auf der Decke', typ: 'zahl', einheit: 'cm', standard: 0, min: 0, max: 300, schritt: 5 },
    { id: 'schuttWichte', label: 'Wichte Schutt', typ: 'zahl', einheit: 'kN/m³', standard: 18.9, min: 5, max: 25, schritt: 0.1, hilfe: 'FEMA: 10 psf je Zoll ≙ 18,9 kN/m³' },
    { id: 'nutzlast', label: 'Nutzlast', typ: 'auswahl', standard: 'rettung', optionen: [['rettung', 'Rettungskräfte 0,72 kN/m² (FEMA)'], ['a2', 'Wohnen A2 1,5 kN/m²'], ['a3', 'Wohnen A3 / Büro 2,0 kN/m²'], ['keine', 'keine (gesperrt)']] },
    { id: 'zusatzG', label: 'weitere ständige Last', typ: 'zahl', einheit: 'kN/m²', standard: 0, min: 0, max: 50, schritt: 0.1, hilfe: 'z. B. Einbauten, Maschinen, abgehängte Decke' },
  ],
};

const HOLZQS = (id: string, label: string, b: number, h: number, hilfe?: string): Feld[] => [
  { id: id + 'B', label: `${label} – Breite`, typ: 'zahl', einheit: 'cm', standard: b, min: 4, max: 40, schritt: 1, hilfe },
  { id: id + 'H', label: `${label} – Höhe`, typ: 'zahl', einheit: 'cm', standard: h, min: 4, max: 40, schritt: 1 },
];

const UNTERGRUND: Feld[] = [
  { id: 'untergrund', label: 'Untergrund', typ: 'auswahl', standard: 'beton', optionen: [['beton', 'Betonboden / tragende Decke'], ['boden', 'Erdreich / weicher Untergrund']] },
  { id: 'sigma', label: 'Sohlwiderstand (Bemessungswert)', typ: 'zahl', einheit: 'kN/m²', standard: 100, min: 10, max: 1000, schritt: 10, hilfe: 'Vom Baufachberater festlegen lassen – Eingabewert, kein Normwert.', wenn: (w) => w.untergrund === 'boden' },
];

export const FORMULARE: Record<ArtId, Gruppe[]> = {
  decke: [
    ziel({ id: 'fest', label: 'Stützen je Joch (fest)', typ: 'zahl', standard: 3, min: 2, max: 60, schritt: 1, hilfe: 'Bei Türmen (EGS, TITAN HV) ergibt sich das Turmraster aus dem Abstand.', wenn: (w) => w.system !== 'egs' && !titanTurm(w) && w.einzel !== true }, ZIEL_HINWEIS),
    {
      titel: 'Raum und Abstützbereich',
      felder: [
        { id: 'system', label: 'System', typ: 'auswahl', standard: 'holz', optionen: [['holz', 'Holzstützen / Schwelljoch'], ['schalung', 'Schalungsstützen (EN 1065)'], ['egs', 'EGS-Stütztürme'], ['titan', 'Spindelstützen ISCHEBECK TITAN HV']] },
        { id: 'lichteHoehe', label: 'lichte Höhe (Boden bis UK Decke)', typ: 'zahl', einheit: 'cm', standard: 260, min: 50, max: 1200, schritt: 1 },
        { id: 'laenge', label: 'Länge Abstützbereich (Jochrichtung)', typ: 'zahl', einheit: 'cm', standard: 400, min: 30, max: 4000, schritt: 5 },
        { id: 'breite', label: 'Breite Abstützbereich', typ: 'zahl', einheit: 'cm', standard: 300, min: 30, max: 4000, schritt: 5 },
        { id: 'jochabstand', label: 'max. Abstand der Joche / Türme', typ: 'zahl', einheit: 'cm', standard: 100, min: 30, max: 300, schritt: 5, hilfe: 'Spannweite der geschädigten Decke zwischen den Abstützungen – je stärker geschädigt, desto kleiner.', wenn: (w) => !(w.einzel === true && ohneEgs(w)) },
        { id: 'einzel', label: 'Einzelstütze (lotrechte Stütze) statt Schwelljoch', typ: 'check', standard: false, hilfe: 'Ein Stempel mittig unter einem Unterzug (Handbuch S. 40) – z. B. für einen einzelnen Träger oder eine kleine Fläche. Der Unterzug kragt nach beiden Seiten um die halbe Länge aus. Nicht bei Nachbeben.', wenn: ohneEgs },
        { id: 'schalungZul', label: 'zul. Last je Schalungsstütze', typ: 'zahl', einheit: 'kN', standard: 20, min: 5, max: 100, schritt: 1, hilfe: 'Handbuch: 20 kN (EN 1065). Höhere Werte nur nach Herstellerangabe für die konkrete Auszugslänge.', wenn: (w) => w.system === 'schalung' },
      ],
    },
    {
      titel: 'Spindelstütze TITAN HV',
      wenn: (w) => w.system === 'titan',
      felder: [
        { id: 'titanAusf', label: 'Ausführung TITAN HV', typ: 'auswahl', standard: 'auto', optionen: [['auto', 'automatisch (Einzelstütze, sonst zusammengesetzt)'], ['einzel', 'Einzelstütze HV / HV Maxi'], ['zusammen', 'zusammengesetzte Stütze (Aufstockung, Zusatzspindel, 2 Stützen)'], ['turm', '4-stieliger Turm mit Aussteifungsrahmen']], hilfe: 'Einzelstütze 175–425 cm, zusammengesetzt und Turm 350–610 cm (Herstellertabellen).' },
        { id: 'titanSpindel', label: 'Lage der Spindel', typ: 'auswahl', standard: 'unbekannt', optionen: [['unbekannt', 'unbekannt (kleinerer Tabellenwert)'], ['unten', 'Spindel unten'], ['oben', 'Spindel oben']], wenn: (w) => w.titanAusf === 'auto' || w.titanAusf === 'einzel' },
        { id: 'titanScheibe', label: 'Scheibe unter der Wirbelmutter', typ: 'auswahl', standard: 'stahl', optionen: [['stahl', 'Stahlscheibe'], ['iflon', 'Iflonscheibe (höchstens 40 kN)']] },
        { id: 'titanRahmen', label: 'Achsmaß der Aussteifungsrahmen (Turm)', typ: 'auswahl', standard: '1250', optionen: Object.keys(TITAN_RAHMEN).map((a) => [a, `${Number(a) / 10} cm`] as [string, string]), wenn: (w) => w.titanAusf === 'turm' },
        { id: 'titanHolz', label: 'Hölzer unter und über dem Turm (TITAN HV)', typ: 'zahl', einheit: 'cm', standard: 17, min: 0, max: 60, schritt: 1, hilfe: 'Bohle unter den Fußplatten plus Kantholz/Bohle unter der Decke – wird von der lichten Höhe abgezogen (Auszugshöhe).', wenn: (w) => w.titanAusf === 'turm' },
      ],
    },
    {
      titel: 'Querschnitte',
      felder: [
        { id: 'stempelForm', label: 'Stempel', typ: 'auswahl', standard: 'kant', optionen: [['kant', 'Kantholz'], ['rund', 'Rundholz']], wenn: (w) => w.system === 'holz' },
        ...HOLZQS('stempel', 'Stempel / Stützenkopfplatte', 14, 14).map((f) => ({ ...f, wenn: (w: Record<string, Wert>) => ohneEgs(w) && (f.id === 'stempelB' || w.stempelForm !== 'rund' || w.system !== 'holz') })),
        ...HOLZQS('unterzug', 'Unterzug (hochkant)', 14, 16).map((f) => ({ ...f, wenn: ohneEgs })),
        ...HOLZQS('schwelle', 'Schwelle (liegend)', 16, 14).map((f) => ({ ...f, wenn: ohneEgs })),
        { id: 'egsHolz', label: 'Hölzer unter und über dem Turm (EGS)', typ: 'zahl', einheit: 'cm', standard: 17, min: 5, max: 60, schritt: 1, hilfe: 'Holzbohle unter den Fußplatten (mind. 5 cm) plus Kantholz/Bohle zwischen Gerüst und Decke – wird von der lichten Höhe abgezogen (Systemhöhe).', wenn: (w) => w.system === 'egs' },
        { id: 'keilmass', label: 'Keilmaß (Abzug für Keilpaar)', typ: 'zahl', einheit: 'mm', standard: 20, min: 0, max: 100, schritt: 1, hilfe: 'Handbuch: 15–20 mm; an die tatsächliche Keilpaar-Dicke anpassen.', wenn: (w) => w.system === 'holz' },
        ...UNTERGRUND,
      ],
    },
    LAST,
    HOLZ,
  ],
  kreuz: [
    ziel(null, ZIEL_HINWEIS + ' Stapelgröße „automatisch“ = größter Stapel, der mit der Holzlänge möglich ist.'),
    {
      titel: 'Last auf den Stapel',
      wenn: lastBekannt,
      felder: [
        { id: 'lastart', label: 'Lastangabe', typ: 'auswahl', standard: 'flaeche', optionen: [['flaeche', 'aus Lastermittlung × Einzugsfläche'], ['direkt', 'Einzellast direkt (z. B. Stütze, Tabelle Pendelstützen)']] },
        { id: 'einzug', label: 'Einzugsfläche', typ: 'zahl', einheit: 'm²', standard: 6, min: 0.1, max: 200, schritt: 0.1, wenn: (w) => w.lastart === 'flaeche' },
        { id: 'gk', label: 'ständige Last G_k', typ: 'zahl', einheit: 'kN', standard: 100, min: 0, max: 50000, schritt: 1, wenn: (w) => w.lastart === 'direkt' },
        { id: 'qk', label: 'veränderliche Last Q_k', typ: 'zahl', einheit: 'kN', standard: 0, min: 0, max: 50000, schritt: 1, wenn: (w) => w.lastart === 'direkt' },
      ],
    },
    {
      titel: 'Stapel',
      felder: [
        { id: 'stapelArt', label: 'Stapel aus', typ: 'auswahl', standard: 'kantholz', optionen: [['kantholz', 'Kanthölzern (Kreuzholzstapel)'], ['palette', 'Europaletten (80 × 120 cm, Klötze aus Massivholz)']], hilfe: 'Europalette: 9 Abtragepunkte à 30 kN = 270 kN je Stapel (Handbuch S. 56).' },
        ...HOLZQS('k', 'Kantholz (liegend)', 12, 12, 'Breite = Auflagefläche, Höhe = Lagenhöhe').map((f) => ({ ...f, wenn: (w: Record<string, Wert>) => w.stapelArt !== 'palette' })),
        { id: 'holzLaenge', label: 'Kantholzlänge', typ: 'zahl', einheit: 'cm', standard: 120, min: 40, max: 600, schritt: 5, wenn: (w) => w.stapelArt !== 'palette' },
        { id: 'hoehe', label: 'Höhe Untergrund bis UK Bauteil', typ: 'zahl', einheit: 'cm', standard: 150, min: 20, max: 1000, schritt: 1 },
        { id: 'nFest', label: 'Stapelgröße', typ: 'auswahl', standard: '0', optionen: [['0', 'automatisch'], ['2', '2 × 2'], ['3', '3 × 3'], ['4', '4 × 4'], ['5', '5 × 5'], ['6', '6 × 6']], wenn: (w) => w.stapelArt !== 'palette' },
        { id: 'sonderform', label: 'Sonderform (nicht quadratisch/rechteckig, Höhe ≤ 1 × kürzeste Seite)', typ: 'check', standard: false },
        { id: 'ueberblattet', label: 'Kreuzungspunkte überblattet', typ: 'check', standard: false, wenn: (w) => w.stapelArt !== 'palette' },
        ...UNTERGRUND,
      ],
    },
    LAST,
    HOLZ,
  ],
  wand: [
    ziel({ id: 'festBoecke', label: 'Anzahl Böcke (fest)', typ: 'zahl', standard: 4, min: 1, max: 100, schritt: 1, wenn: (w) => !egsWand(w) }, ZIEL_HINWEIS + ' Ergebnis: aufnehmbare Horizontalkraft je Bock (Holz) bzw. Kippmoment je m Wand (EGS) und Kippmoment je m Wand.'),
    {
      titel: 'Wand',
      felder: [
        { id: 'wandSystem', label: 'Abstützsystem', typ: 'auswahl', standard: 'holz', optionen: [['holz', 'Strebstützbock aus Holz'], ['egs42', 'EGS-Wandabstützung 400 × 200 cm (Plettac)'], ['egs21', 'EGS-Wandabstützung 200 × 100 cm (Plettac)']], hilfe: 'EGS nach Regelausführung des Ausbildungshandbuchs EGS 2019; nur Material von Plettac.' },
        { id: 'wandHoehe', label: 'Wandhöhe über Gelände', typ: 'zahl', einheit: 'cm', standard: 600, min: 100, max: 2500, schritt: 5 },
        { id: 'wandDicke', label: 'Wanddicke (tragend)', typ: 'zahl', einheit: 'cm', standard: 36.5, min: 10, max: 100, schritt: 0.5, hilfe: 'Handbuch: Außenwände Altbau 36–50 cm, tragende Innenwände 24 cm' },
        { id: 'wandBreite', label: 'abzustützende Wandbreite', typ: 'zahl', einheit: 'cm', standard: 400, min: 50, max: 6000, schritt: 5 },
        { id: 'wichte', label: 'Baustoff', typ: 'auswahl', standard: '25', optionen: [['25', 'Mauerwerk / Beton (Handbuch: bis 25 kN/m³)'], ['10', 'Holz (Handbuch: bis 10 kN/m³)']], wenn: lastBekannt },
        { id: 'auslenkung', label: 'Schiefstellung am Wandkopf', typ: 'zahl', einheit: 'cm', standard: 5, min: 0, max: 100, schritt: 0.5, hilfe: 'mit Lot/Theodolit messen; nach außen gerichtet', wenn: lastBekannt },
        { id: 'windzone', label: 'Windzone (DIN EN 1991-1-4/NA)', typ: 'auswahl', standard: '2', optionen: [['1', 'WZ 1'], ['2', 'WZ 2'], ['3', 'WZ 3'], ['4', 'WZ 4']], hilfe: 'Binnenland. Küste/Inseln/Höhenlagen > 800 m ü. NN: Fachplaner.', wenn: lastBekannt },
        { id: 'gebaeudehoehe', label: 'Gebäudehöhe', typ: 'zahl', einheit: 'cm', standard: 900, min: 100, max: 2500, schritt: 50, wenn: lastBekannt },
        { id: 'cp', label: 'Lage der Wand', typ: 'auswahl', standard: 'gebaeude', optionen: [['gebaeude', 'Außenwand eines Gebäudes (c_p,net 1,6)'], ['freistehend', 'freistehende Wand / Giebel (c_p,net 3,4)'], ['keiner', 'kein Wind (geschützt)']], wenn: lastBekannt },
      ],
    },
    {
      titel: 'EGS-Wandabstützung',
      wenn: egsWand,
      felder: [
        { id: 'egsAbstand', label: 'Abstand Gerüst – Vorderkante Streichbalken', typ: 'zahl', einheit: 'cm', standard: 60, min: 55, max: 150, schritt: 1, hilfe: 'Außenkante Gerüstrohr bis Vorderkante Streichbalken, mindestens 55 cm (EGS 2019).' },
        { id: 'egsAufgleiten', label: 'Sicherung gegen Aufgleiten', typ: 'auswahl', standard: 'ballast', optionen: [['ballast', 'Ballast an den wandseitigen Stielen'], ['verbindung', 'schubfeste Verbindung mit der Wand / Verankerung nach unten']] },
      ],
    },
    {
      titel: 'Strebstützbock',
      wenn: (w) => !egsWand(w),
      felder: [
        { id: 'fussArt', label: 'Bauform', typ: 'auswahl', standard: 'treiblade', optionen: [['treiblade', 'Strebstützbock mit Treiblade'], ['erde', 'einfache Strebstütze mit Erdwiderlager (nur 1 Strebe)']], hilfe: 'Einfache Strebstütze: Strebe mit Knagge, Zange und Verbolzung, Fuß gegen ein eingegrabenes Widerlagerholz (Handbuch S. 46).' },
        { id: 'h1', label: 'Anschlusshöhe Strebe 1', typ: 'zahl', einheit: 'cm', standard: 500, min: 50, max: 2000, schritt: 5, hilfe: 'Druckpunkt in Höhe der Deckenauflager ansetzen (Handbuch S. 17)' },
        { id: 'h2', label: 'Anschlusshöhe Strebe 2 (0 = keine)', typ: 'zahl', einheit: 'cm', standard: 0, min: 0, max: 2000, schritt: 5, wenn: (w) => w.fussArt !== 'erde' },
        { id: 'h3', label: 'Anschlusshöhe Strebe 3 (0 = keine)', typ: 'zahl', einheit: 'cm', standard: 0, min: 0, max: 2000, schritt: 5, wenn: (w) => w.fussArt !== 'erde' },
        { id: 'winkel', label: 'Strebenwinkel zur Waagerechten', typ: 'zahl', einheit: '°', standard: 60, min: 30, max: 60, schritt: 1, hilfe: 'ASH 60°, EGS 45°, FEMA 30–60°' },
        { id: 'bockAbstand', label: 'max. Bockabstand (0 = Handbuchtabelle)', typ: 'zahl', einheit: 'cm', standard: 0, min: 0, max: 300, schritt: 5 },
        ...HOLZQS('strebe', 'Strebe', 20, 24, 'Höhe liegt in der Strebenebene'),
        { id: 'streichB', label: 'Streichbalken – Breite', typ: 'zahl', einheit: 'cm', standard: 24, min: 8, max: 40, schritt: 1 },
        { id: 'streichT', label: 'Streichbalken – Dicke', typ: 'zahl', einheit: 'cm', standard: 20, min: 8, max: 40, schritt: 1 },
        ...HOLZQS('treib', 'Treiblade', 24, 20).map((f) => ({ ...f, wenn: (w: Record<string, Wert>) => w.fussArt !== 'erde' })),
        ...HOLZQS('wider', 'Widerlagerholz (Dicke in Kraftrichtung / Höhe der Anlagefläche)', 20, 20).map((f) => ({ ...f, wenn: (w: Record<string, Wert>) => w.fussArt === 'erde' })),
        { id: 'widerL', label: 'Widerlagerholz – Länge', typ: 'zahl', einheit: 'cm', standard: 100, min: 30, max: 400, schritt: 5, wenn: (w) => w.fussArt === 'erde' },
        { id: 'bolzen', label: 'Bolzen', typ: 'auswahl', standard: '20', optionen: [['16', 'M16'], ['20', 'M20 (Handbuch: mind. M20)'], ['24', 'M24']] },
        { id: 'sigma', label: 'Bodenwiderstand unter Treiblade bzw. am Erdwiderlager (Bemessungswert)', typ: 'zahl', einheit: 'kN/m²', standard: 150, min: 10, max: 2000, schritt: 10, hilfe: 'Eingabewert – vom Baufachberater festlegen lassen; auf Beton/Pflaster entsprechend höher.' },
      ],
    },
    HOLZ,
  ],
  spreize: [
    ziel({ id: 'festAnzahl', label: 'Anzahl Spreizen (fest)', typ: 'zahl', standard: 3, min: 1, max: 100, schritt: 1 }, ZIEL_HINWEIS + ' Ergebnis: aufnehmbare Horizontalkraft je Spreize.'),
    {
      titel: 'Wände',
      felder: [
        { id: 'abstand', label: 'lichter Abstand der Wände', typ: 'zahl', einheit: 'cm', standard: 600, min: 100, max: 1500, schritt: 5 },
        { id: 'wandHoehe', label: 'Höhe der abzustützenden Wand', typ: 'zahl', einheit: 'cm', standard: 900, min: 100, max: 2500, schritt: 5 },
        { id: 'wandDicke', label: 'Wanddicke', typ: 'zahl', einheit: 'cm', standard: 36.5, min: 10, max: 100, schritt: 0.5 },
        { id: 'wandBreite', label: 'abzustützende Wandbreite', typ: 'zahl', einheit: 'cm', standard: 600, min: 50, max: 6000, schritt: 5 },
        { id: 'wichte', label: 'Baustoff', typ: 'auswahl', standard: '25', optionen: [['25', 'Mauerwerk / Beton (bis 25 kN/m³)'], ['10', 'Holz (bis 10 kN/m³)']], wenn: lastBekannt },
        { id: 'auslenkung', label: 'Schiefstellung am Wandkopf', typ: 'zahl', einheit: 'cm', standard: 3, min: 0, max: 100, schritt: 0.5, wenn: lastBekannt },
        { id: 'windzone', label: 'Windzone', typ: 'auswahl', standard: '2', optionen: [['1', 'WZ 1'], ['2', 'WZ 2'], ['3', 'WZ 3'], ['4', 'WZ 4']], wenn: lastBekannt },
        { id: 'gebaeudehoehe', label: 'Gebäudehöhe', typ: 'zahl', einheit: 'cm', standard: 900, min: 100, max: 2500, schritt: 50, wenn: lastBekannt },
        { id: 'cp', label: 'Lage der Wand', typ: 'auswahl', standard: 'freistehend', optionen: [['gebaeude', 'Außenwand eines Gebäudes (c_p,net 1,6)'], ['freistehend', 'freigelegter Giebel (c_p,net 3,4)'], ['keiner', 'kein Wind']], wenn: lastBekannt },
      ],
    },
    {
      titel: 'Spreize / Sprengwerk',
      felder: [
        { id: 'bauform', label: 'Bauform', typ: 'auswahl', standard: 'sprengwerk', optionen: [['spreize', 'Spreize (nur Spreizbalken)'], ['verstaerkt', 'verstärkte Spreize (einseitige Strebe mit Zange)'], ['sprengwerk', 'Sprengwerk (mit Streben oben und unten)']] },
        { id: 'gestossen', label: 'Sprengwerk klassisch: Spreizbalken mittig gestoßen, beidseitig gelascht', typ: 'check', standard: false, wenn: (w) => w.bauform === 'sprengwerk' },
        { id: 'hoehe', label: 'Höhe Spreizbalkenachse über Gelände', typ: 'zahl', einheit: 'cm', standard: 500, min: 50, max: 2000, schritt: 5 },
        { id: 'versatz', label: 'Strebenanschluss über/unter Spreizbalken', typ: 'zahl', einheit: 'cm', standard: 100, min: 30, max: 400, schritt: 5, wenn: (w) => w.bauform !== 'spreize' },
        { id: 'winkel', label: 'Strebenwinkel zur Waagerechten', typ: 'zahl', einheit: '°', standard: 40, min: 20, max: 60, schritt: 1, wenn: (w) => w.bauform !== 'spreize' },
        { id: 'achsabstand', label: 'max. Achsabstand der Spreizen', typ: 'zahl', einheit: 'cm', standard: 200, min: 50, max: 500, schritt: 5 },
        ...HOLZQS('spreiz', 'Spreizbalken', 20, 20),
        ...HOLZQS('strebe', 'Strebe (bei gestoßenem Spreizbalken auch Laschen)', 12, 12).map((f) => ({ ...f, wenn: (w: Record<string, Wert>) => w.bauform !== 'spreize' })),
        { id: 'streichB', label: 'Streichbalken – Breite', typ: 'zahl', einheit: 'cm', standard: 24, min: 8, max: 40, schritt: 1 },
        { id: 'streichT', label: 'Streichbalken – Dicke', typ: 'zahl', einheit: 'cm', standard: 8, min: 4, max: 40, schritt: 1 },
        { id: 'bolzen', label: 'Bolzen', typ: 'auswahl', standard: '20', optionen: [['16', 'M16'], ['20', 'M20'], ['24', 'M24']] },
        { id: 'verschwertet', label: 'benachbarte Spreizen waagerecht verschwertet', typ: 'check', standard: true },
      ],
    },
    HOLZ,
  ],
  schraeg: [
    ziel({ id: 'fest', label: 'Stempel je Reihe (fest)', typ: 'zahl', standard: 3, min: 2, max: 40, schritt: 1 }, ZIEL_HINWEIS),
    {
      titel: 'Schräge Platte',
      felder: [
        { id: 'methode', label: 'Methode', typ: 'auswahl', standard: 'lotrecht', optionen: [['lotrecht', 'Lotrechte Methode (Platte kann rutschen)'], ['rechtwinklig', 'Rechtwinkelmethode (Platte liegt fest)']], hilfe: 'Rechtwinkelmethode nur, wenn ein Verrutschen sicher ausgeschlossen ist (Handbuch S. 57).' },
        { id: 'neigung', label: 'Neigung der Platte', typ: 'zahl', einheit: '°', standard: 20, min: 1, max: 59, schritt: 0.5 },
        { id: 'hoeheUnten', label: 'Höhe UK Platte am unteren Ende', typ: 'zahl', einheit: 'cm', standard: 80, min: 20, max: 1000, schritt: 1 },
        { id: 'laenge', label: 'Länge Abstützbereich entlang der Platte', typ: 'zahl', einheit: 'cm', standard: 300, min: 50, max: 2000, schritt: 5 },
        { id: 'breite', label: 'Breite quer zur Falllinie', typ: 'zahl', einheit: 'cm', standard: 200, min: 30, max: 3000, schritt: 5 },
        { id: 'reihenabstand', label: 'max. Abstand der Stützreihen', typ: 'zahl', einheit: 'cm', standard: 100, min: 30, max: 300, schritt: 5 },
      ],
    },
    {
      titel: 'Stempel',
      wenn: (w) => w.methode === 'lotrecht',
      felder: [
        { id: 'stempelSystem', label: 'Stempel aus', typ: 'auswahl', standard: 'holz', optionen: [['holz', 'Holz (Kantholz)'], ['titan', 'Spindelstützen ISCHEBECK TITAN HV']], hilfe: 'TITAN HV nur bei der lotrechten Methode; Auszugshöhe je Stempel 175–610 cm.' },
        { id: 'titanSpindel', label: 'Lage der Spindel', typ: 'auswahl', standard: 'unbekannt', optionen: [['unbekannt', 'unbekannt (kleinerer Tabellenwert)'], ['unten', 'Spindel unten'], ['oben', 'Spindel oben']], wenn: (w) => w.stempelSystem === 'titan' },
        { id: 'titanScheibe', label: 'Scheibe unter der Wirbelmutter', typ: 'auswahl', standard: 'stahl', optionen: [['stahl', 'Stahlscheibe'], ['iflon', 'Iflonscheibe (höchstens 40 kN)']], wenn: (w) => w.stempelSystem === 'titan' },
      ],
    },
    {
      titel: 'Querschnitte',
      felder: [
        ...HOLZQS('stempel', 'Stempel', 16, 16, 'Handbuch: ab 15/15 cm'),
        ...HOLZQS('streich', 'Streichbalken', 16, 20),
        ...HOLZQS('schwelle', 'Schwelle / Treiblade', 24, 10),
        { id: 'keilmass', label: 'Keilmaß', typ: 'zahl', einheit: 'mm', standard: 20, min: 0, max: 100, schritt: 1, wenn: (w) => !(w.methode === 'lotrecht' && w.stempelSystem === 'titan') },
        { id: 'bolzen', label: 'Bolzen', typ: 'auswahl', standard: '20', optionen: [['16', 'M16'], ['20', 'M20'], ['24', 'M24']] },
      ],
    },
    { ...LAST, titel: 'Lastermittlung (je m² Plattenfläche)' },
    HOLZ,
  ],
  pkw: [
    ziel({ id: 'festPkw', label: 'Anzahl Schnellabstützungen (fest)', typ: 'zahl', standard: 2, min: 1, max: 10, schritt: 1 }, ZIEL_HINWEIS + ' Ergebnis: aufnehmbare Last aller Schnellabstützungen.'),
    {
      titel: 'Last am Fahrzeug',
      wenn: lastBekannt,
      felder: [
        { id: 'pkwLast', label: 'abzustützende Last (geschätzt)', typ: 'zahl', einheit: 'kN', standard: 10, min: 0.5, max: 100, schritt: 0.5, hilfe: 'Anteil des Fahrzeuggewichts, den die Schnellabstützungen halten müssen – vor Ort abschätzen (1 t ≙ 9,81 kN).' },
      ],
    },
    {
      titel: 'Schnellabstützung',
      felder: [
        { id: 'pkwStiel', label: 'Vertikalstiel', typ: 'auswahl', standard: '1500', optionen: [['1500', 'Vertikalstiel 150'], ['2000', 'Vertikalstiel 200 (größte zulässige Länge)']] },
        { id: 'pkwGurte', label: 'Zurrgurte je Abstützung', typ: 'auswahl', standard: '2', optionen: [['2', '2 Zurrgurte (gegen seitliches Verrutschen)'], ['1', '1 Zurrgurt (Fußplatte zusätzlich sichern)']] },
      ],
    },
  ],
  oeffnung: [
    {
      titel: 'Öffnung',
      hinweis: 'Konstruktive Sicherung nach Praxishandbuch S. 48–49 – das Handbuch nennt dafür keine Lasten, deshalb gibt es keinen Lastnachweis. Trägt der Sturz erkennbar Last, die Öffnung als Deckenabstützung rechnen.',
      felder: [
        { id: 'oeArt', label: 'Öffnung', typ: 'auswahl', standard: 'fenster', optionen: [['fenster', 'Fenster'], ['tuer', 'Tür']] },
        { id: 'oeBreite', label: 'lichte Breite', typ: 'zahl', einheit: 'cm', standard: 101, min: 40, max: 400, schritt: 1 },
        { id: 'oeHoehe', label: 'lichte Höhe', typ: 'zahl', einheit: 'cm', standard: 126, min: 40, max: 350, schritt: 1 },
        { id: 'oeTiefe', label: 'Laibungstiefe (Wanddicke)', typ: 'zahl', einheit: 'cm', standard: 30, min: 10, max: 100, schritt: 1 },
        { id: 'sturz', label: 'Sturz', typ: 'auswahl', standard: 'bogen', optionen: [['bogen', 'gemauerter Stich- oder Rundbogen'], ['stahlwinkel', 'Steine auf Stahlwinkel'], ['beton', 'Stahlbeton-Sturz'], ['ohne', 'kein tragender Sturz (Trockenbau, Rollladenkasten)']] },
      ],
    },
    {
      titel: 'Rahmen',
      felder: [
        ...HOLZQS('oeHolz', 'Rahmenholz (Breite in der Laibung / Dicke)', 10, 10),
        { id: 'oeRahmen', label: 'Rahmen hintereinander', typ: 'zahl', standard: 1, min: 1, max: 4, schritt: 1, hilfe: 'In tiefen Laibungen zwei Rahmen hintereinander stellen.' },
        { id: 'oeKeil', label: 'Keilmaß', typ: 'zahl', einheit: 'cm', standard: 5, min: 2, max: 15, schritt: 1, hilfe: 'Platz für das Keilpaar über bzw. unter dem Pfosten.' },
      ],
    },
  ],
};

export function standardwerte(art: ArtId): Record<string, Wert> {
  const w: Record<string, Wert> = {};
  for (const g of FORMULARE[art]) for (const f of g.felder) w[f.id] = f.standard;
  return w;
}

// ---------- Vereinfachte Eingabe (Issue #8) ----------

/**
 * Felder mit gutem Standardwert – in der Kurzmaske unter „Weitere Angaben“ (zugeklappt).
 * Die Rechnung ändert sich dadurch nicht; die geltenden Werte stehen in der Zeile „Weitere Angaben“.
 */
export const WEITERE: Record<ArtId, string[]> = {
  decke: ['schalungZul', 'keilmass', 'schuttWichte', 'zusatzG', 'holz', 'nkl', 'kled'],
  kreuz: ['schuttWichte', 'zusatzG', 'holz', 'nkl', 'kled'],
  wand: ['windzone', 'gebaeudehoehe', 'cp', 'winkel', 'bockAbstand', 'bolzen', 'holz', 'nkl', 'kled'],
  spreize: ['windzone', 'gebaeudehoehe', 'cp', 'versatz', 'winkel', 'bolzen', 'verschwertet', 'holz', 'nkl', 'kled'],
  schraeg: ['keilmass', 'bolzen', 'holz', 'nkl', 'kled'],
  pkw: [],
  oeffnung: ['oeRahmen', 'oeKeil'],
};

/** Querschnitt als Auswahl („20/24 cm“) statt zweier Felder Breite und Höhe */
export interface QsAuswahl {
  key: string;
  label: string;
  /** Feld-Ids der Breite und der Höhe (bzw. Dicke) */
  b: string;
  h: string;
  wenn?: (w: Record<string, Wert>) => boolean;
}

export const QUERSCHNITTE: Record<ArtId, QsAuswahl[]> = {
  decke: [
    { key: 'stempel', label: 'Stempel / Stützenkopfplatte – Querschnitt', b: 'stempelB', h: 'stempelH', wenn: (w) => ohneEgs(w) && !(w.system === 'holz' && w.stempelForm === 'rund') },
    { key: 'unterzug', label: 'Unterzug (hochkant) – Querschnitt', b: 'unterzugB', h: 'unterzugH', wenn: ohneEgs },
    { key: 'schwelle', label: 'Schwelle (liegend) – Querschnitt', b: 'schwelleB', h: 'schwelleH', wenn: ohneEgs },
  ],
  kreuz: [{ key: 'k', label: 'Kantholz (liegend) – Querschnitt', b: 'kB', h: 'kH', wenn: (w) => w.stapelArt !== 'palette' }],
  wand: [
    { key: 'strebe', label: 'Strebe – Querschnitt', b: 'strebeB', h: 'strebeH', wenn: (w) => !egsWand(w) },
    { key: 'streich', label: 'Streichbalken – Querschnitt', b: 'streichB', h: 'streichT', wenn: (w) => !egsWand(w) },
    { key: 'treib', label: 'Treiblade – Querschnitt', b: 'treibB', h: 'treibH', wenn: (w) => !egsWand(w) && w.fussArt !== 'erde' },
    { key: 'wider', label: 'Widerlagerholz – Querschnitt', b: 'widerB', h: 'widerH', wenn: (w) => !egsWand(w) && w.fussArt === 'erde' },
  ],
  spreize: [
    { key: 'spreiz', label: 'Spreizbalken – Querschnitt', b: 'spreizB', h: 'spreizH' },
    { key: 'strebe', label: 'Strebe – Querschnitt', b: 'strebeB', h: 'strebeH', wenn: (w) => w.bauform !== 'spreize' },
    { key: 'streich', label: 'Streichbalken – Querschnitt', b: 'streichB', h: 'streichT' },
  ],
  schraeg: [
    { key: 'stempel', label: 'Stempel – Querschnitt', b: 'stempelB', h: 'stempelH' },
    { key: 'streich', label: 'Streichbalken – Querschnitt', b: 'streichB', h: 'streichH' },
    { key: 'schwelle', label: 'Schwelle / Treiblade – Querschnitt', b: 'schwelleB', h: 'schwelleH' },
  ],
  pkw: [],
  oeffnung: [{ key: 'oeHolz', label: 'Rahmenholz – Querschnitt', b: 'oeHolzB', h: 'oeHolzH' }],
};

/** Auswahlliste gängiger Kantholz-/Balkenquerschnitte in cm (beide Lagen); eigene Maße bleiben möglich */
const GAENGIG: [number, number][] = [
  [8, 8], [8, 10], [8, 12], [8, 24], [10, 10], [10, 12], [10, 14], [10, 24], [12, 12], [12, 14], [12, 16], [14, 14], [14, 16], [14, 20],
  [16, 16], [16, 18], [16, 20], [18, 18], [18, 22], [20, 20], [20, 24], [24, 24],
];

/** Auswahl für einen Querschnitt: gängige Maße, Hölzer aus dem Lager und der aktuelle Wert, innerhalb der Feldgrenzen */
export function qsOptionen(art: ArtId, q: QsAuswahl, w: Record<string, Wert>, lager: [number, number][]): { b: number; h: number; lager: boolean }[] {
  const felder = FORMULARE[art].flatMap((g) => g.felder);
  const fb = felder.find((f) => f.id === q.b);
  const fh = felder.find((f) => f.id === q.h);
  const passt = (b: number, h: number): boolean => b >= (fb?.min ?? 0) && b <= (fb?.max ?? 1e9) && h >= (fh?.min ?? 0) && h <= (fh?.max ?? 1e9);
  const liste = new Map<string, { b: number; h: number; lager: boolean }>();
  const dazu = (b: number, h: number, ausLager: boolean): void => {
    if (!(b > 0 && h > 0) || !passt(b, h)) return;
    const k = `${b}/${h}`;
    const alt = liste.get(k);
    liste.set(k, { b, h, lager: ausLager || !!alt?.lager });
  };
  for (const [b, h] of GAENGIG) {
    dazu(b, h, false);
    dazu(h, b, false);
  }
  for (const [b, h] of lager) {
    dazu(b, h, true);
    dazu(h, b, true);
  }
  const wb = Number(w[q.b]);
  const wh = Number(w[q.h]);
  if (wb > 0 && wh > 0) liste.set(`${wb}/${wh}`, { b: wb, h: wh, lager: liste.get(`${wb}/${wh}`)?.lager ?? false });
  return [...liste.values()].sort((x, y) => x.b - y.b || x.h - y.h);
}
