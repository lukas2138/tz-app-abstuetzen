// Geführte Eingabe (Issue #8, Variante B): dieselben Felder wie die Eingabemaske, in Schritten mit einer Frage je Schritt.
// Einträge „qs:<key>“ sind Querschnitt-Auswahlen (QUERSCHNITTE in formular.ts). Jedes Feld der Abstützart kommt genau
// einmal vor (test/eingabe.test.ts).

import type { ArtId } from './formular';

export interface Schritt {
  titel: string;
  frage: string;
  felder: string[];
}

const LAST = ['deckenart', 'dicke', 'eigenlast', 'aufbau', 'anzahlDecken', 'schutt', 'schuttWichte', 'nutzlast', 'zusatzG'];
const HOLZ = ['holz', 'nkl', 'kled', 'nachbeben'];
const WIND = ['windzone', 'gebaeudehoehe', 'cp'];

export const SCHRITTE: Record<ArtId, Schritt[]> = {
  decke: [
    { titel: 'Ziel', frage: 'Was soll berechnet werden, und womit wird abgestützt?', felder: ['modus', 'fest', 'system'] },
    { titel: 'Raum', frage: 'Wie groß ist der Bereich unter der Decke?', felder: ['lichteHoehe', 'laenge', 'breite', 'jochabstand', 'schalungZul'] },
    { titel: 'TITAN HV', frage: 'Wie werden die Spindelstützen TITAN HV eingesetzt?', felder: ['titanAusf', 'titanSpindel', 'titanScheibe', 'titanRahmen', 'titanHolz'] },
    { titel: 'Last', frage: 'Was liegt auf der Decke?', felder: LAST },
    { titel: 'Holz', frage: 'Welches Holz steht zur Verfügung, und worauf wird gestellt?', felder: ['stempelForm', 'qs:stempel', 'stempelB', 'stempelH', 'qs:unterzug', 'unterzugB', 'unterzugH', 'qs:schwelle', 'schwelleB', 'schwelleH', 'egsHolz', 'keilmass', 'untergrund', 'sigma', ...HOLZ] },
  ],
  kreuz: [
    { titel: 'Ziel', frage: 'Was soll berechnet werden, und woher kommt die Last?', felder: ['modus', 'lastart', 'einzug', 'gk', 'qk'] },
    { titel: 'Last', frage: 'Was liegt auf der Decke?', felder: LAST },
    { titel: 'Stapel', frage: 'Wie hoch wird der Stapel, und welches Holz liegt bereit?', felder: ['qs:k', 'kB', 'kH', 'holzLaenge', 'hoehe', 'nFest', 'untergrund', 'sigma'] },
    { titel: 'Holz', frage: 'Welche Holzgüte, wie feucht, wie lange?', felder: HOLZ },
  ],
  wand: [
    { titel: 'Wand', frage: 'Wie groß ist die Wand, und wie schief steht sie?', felder: ['modus', 'wandSystem', 'festBoecke', 'wandHoehe', 'wandDicke', 'wandBreite', 'wichte', 'auslenkung'] },
    { titel: 'Wind', frage: 'Wie stark kann der Wind angreifen?', felder: WIND },
    { titel: 'Bock', frage: 'Wo setzt die Abstützung an der Wand an?', felder: ['egsAbstand', 'egsAufgleiten', 'h1', 'h2', 'h3', 'winkel', 'bockAbstand'] },
    { titel: 'Holz', frage: 'Welches Holz steht zur Verfügung, und wie fest ist der Boden?', felder: ['qs:strebe', 'strebeB', 'strebeH', 'qs:streich', 'streichB', 'streichT', 'qs:treib', 'treibB', 'treibH', 'bolzen', 'sigma', ...HOLZ] },
  ],
  spreize: [
    { titel: 'Wände', frage: 'Wie weit stehen die Wände auseinander, und wie groß ist die Wand?', felder: ['modus', 'festAnzahl', 'abstand', 'wandHoehe', 'wandDicke', 'wandBreite', 'wichte', 'auslenkung'] },
    { titel: 'Wind', frage: 'Wie stark kann der Wind angreifen?', felder: WIND },
    { titel: 'Bauform', frage: 'Spreize oder Sprengwerk – und in welcher Höhe?', felder: ['bauform', 'hoehe', 'versatz', 'winkel', 'achsabstand', 'verschwertet'] },
    { titel: 'Holz', frage: 'Welches Holz steht zur Verfügung?', felder: ['qs:spreiz', 'spreizB', 'spreizH', 'qs:strebe', 'strebeB', 'strebeH', 'qs:streich', 'streichB', 'streichT', 'bolzen', ...HOLZ] },
  ],
  pkw: [
    { titel: 'Ziel', frage: 'Ist die Last am Fahrzeug bekannt?', felder: ['modus', 'festPkw'] },
    { titel: 'Last', frage: 'Welche Last müssen die Schnellabstützungen halten?', felder: ['pkwLast'] },
    { titel: 'Abstützung', frage: 'Welcher Stiel und wie viele Zurrgurte?', felder: ['pkwStiel', 'pkwGurte'] },
  ],
  schraeg: [
    { titel: 'Platte', frage: 'Wie liegt die schräge Platte, und kann sie noch rutschen?', felder: ['modus', 'fest', 'methode', 'neigung', 'hoeheUnten', 'laenge', 'breite', 'reihenabstand'] },
    { titel: 'Stempel', frage: 'Woraus werden die Stempel gestellt?', felder: ['stempelSystem', 'titanSpindel', 'titanScheibe'] },
    { titel: 'Last', frage: 'Was liegt auf der Platte?', felder: LAST },
    { titel: 'Holz', frage: 'Welches Holz steht zur Verfügung?', felder: ['qs:stempel', 'stempelB', 'stempelH', 'qs:streich', 'streichB', 'streichH', 'qs:schwelle', 'schwelleB', 'schwelleH', 'keilmass', 'bolzen', ...HOLZ] },
  ],
};
