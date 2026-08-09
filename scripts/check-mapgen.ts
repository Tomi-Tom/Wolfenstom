/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                     scripts/check-mapgen.ts */
/*                                                                            */
/*   Verifications du generateur de niveaux, hors navigateur.                 */
/*                                                                            */
/*   Le generateur est la seule partie du jeu executable sans DOM ni carte    */
/*   graphique : c'est aussi la seule ou un bug peut rendre une partie        */
/*   entiere injouable sans qu'aucune erreur ne s'affiche. A relancer apres   */
/*   toute modification de mapgen.                                            */
/*                                                                            */
/*   Usage: npm run check:mapgen                                              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { generateMap, setMapSeed } from '../src/mapgen';
import { getMap } from '../src/config/maps';
import { decodeSeed, deriveSeed, encodeSeed, setRunSeed } from '../src/core/seed';
import { game } from '../src/core/state';
import { CELL } from '../src/core/types';

let failures = 0;

function check(label: string, passed: boolean, detail = ''): void {
  if (!passed) failures++;
  const mark = passed ? 'ok  ' : 'ECHEC';
  console.log(`  ${mark} ${label}${detail ? ` — ${detail}` : ''}`);
}

/** Empreinte complete d'une carte, pour comparer deux generations. */
function fingerprint(level: number, seed: number | null): string {
  setMapSeed(seed);
  return generateMap(level, []).floors
    .map((f) => `${f.width}x${f.height}:${f.grid.join('')}`)
    .join('|');
}

/**
 * Meme empreinte, mais obtenue par le chemin du jeu. C'est getMap qui porte le
 * contrat « meme graine + meme niveau = meme plan » : le tester par
 * generateMap laisserait passer une erreur de derivation ou de relachement.
 */
function fingerprintViaGetMap(level: number): string {
  return getMap(level).floors
    .map((f) => `${f.width}x${f.height}:${f.grid.join('')}`)
    .join('|');
}

console.log('\nReproductibilite');
for (const level of [0, 3, 9, 12, 20, 29]) {
  const a = fingerprint(level, 12345);
  const b = fingerprint(level, 12345);
  const c = fingerprint(level, 999);
  check(`niveau ${level} rejouable a graine egale`, a === b);
  check(`niveau ${level} change de carte a graine differente`, a !== c);
}

setMapSeed(null);
console.log('\nAleatoire par defaut');
check(
  'deux generations sans graine different',
  generateMap(15, []).floors[0].grid.join('') !== generateMap(15, []).floors[0].grid.join(''),
);

console.log('\nAccessibilite des etages');
// Un etage non final se quitte par un escalier : sans lui, la partie est
// bloquee sans le moindre message d'erreur.
let missingStairs = 0;
let floorsChecked = 0;
for (let level = 10; level < 30; level++) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const map = generateMap(level, []);
    if (map.numFloors <= 1) continue;
    floorsChecked++;
    if (!map.floors[0].stairUp) missingStairs++;
  }
}
check('escalier montant present au rez', missingStairs === 0, `${floorsChecked} cartes multi-etages`);

console.log('\nSortie atteignable');
// Le dernier etage doit porter la sortie du niveau.
let missingExit = 0;
for (let level = 0; level < 30; level++) {
  const map = generateMap(level, []);
  const last = map.floors[map.floors.length - 1];
  if (!last.grid.includes(CELL.EXIT)) missingExit++;
}
check('sortie presente au dernier etage', missingExit === 0, '30 niveaux');

console.log('\nNiveau dessine a la main');
const handcrafted = getMap(0).floors[0];
check('grille coherente', handcrafted.grid.length === handcrafted.width * handcrafted.height);
check('sortie presente', handcrafted.grid.includes(CELL.EXIT));
check('depart sur une case libre',
  handcrafted.grid[handcrafted.playerStart.y * handcrafted.width + handcrafted.playerStart.x] === CELL.EMPTY);
check('cle presente pour la porte verrouillee',
  !handcrafted.grid.includes(CELL.LOCKED_DOOR)
  || handcrafted.entities.some((e) => e.type === 'key'));

console.log('\nIndependance a l\'inventaire');
// findSpot consomme du rng ET remplit `placed` : si le tirage d'arme sautait
// quand le joueur possede deja tout, le flux aval se decalerait — jusqu'a la
// boucle de salles secretes, qui ecrit dans la grille.
setRunSeed(0xC0FFEE);
game.weaponsDropped.length = 0;
const inventoryEmpty = fingerprintViaGetMap(7);
game.weaponsDropped.push(1, 2);
const inventoryFull = fingerprintViaGetMap(7);
game.weaponsDropped.length = 0;
check('meme grille quel que soit l\'inventaire du joueur', inventoryEmpty === inventoryFull);

console.log('\nEncodage de graine');
let roundTripFailures = 0;
for (const seed of [0, 1, 36 ** 6 - 1]) {
  if (decodeSeed(encodeSeed(seed)) !== seed) roundTripFailures++;
}
let lengthFailures = 0;
for (let i = 0; i < 100; i++) {
  const seed = Math.floor(Math.random() * 36 ** 6);
  if (decodeSeed(encodeSeed(seed)) !== seed) roundTripFailures++;
  if (encodeSeed(seed).length !== 6) lengthFailures++;
}
check('aller-retour encode/decode fidele', roundTripFailures === 0, '103 graines');
check('code toujours long de six caracteres', lengthFailures === 0);
check('espaces ignores', decodeSeed(' k3f81z ') === decodeSeed('K3F81Z'));
check('tirets et minuscules tolerees', decodeSeed('K3F-81Z') === decodeSeed('K3F81Z'));
check('saisie courte completee a gauche', decodeSeed('abc') === decodeSeed('000ABC'));
check('chaine vide rejetee', decodeSeed('') === null);
check('sept caracteres rejetes', decodeSeed('ABCDEFG') === null);
// Number.parseInt s'arrete au premier caractere invalide sans lever d'erreur :
// c'est la regex, et elle seule, qui attrape ce cas.
check('caractere hors alphabet rejete', decodeSeed('ABC!23') === null);
check('saisie blanche rejetee', decodeSeed('   ') === null);

console.log('\nDerivation par niveau');
check('derivation stable sur appels repetes',
  deriveSeed(918273, 12) === deriveSeed(918273, 12));
let collisions = 0;
for (let i = 0; i < 400; i++) {
  const runSeed = Math.floor(Math.random() * 36 ** 6);
  const derived = new Set<number>();
  for (let level = 0; level < 30; level++) derived.add(deriveSeed(runSeed, level));
  if (derived.size !== 30) collisions++;
}
check('aucune collision entre niveaux d\'une meme partie', collisions === 0, '400 graines x 30 niveaux');
// Preuve de l'avalanche : sans fmix32, deux graines voisines donneraient des
// suites mulberry32 simplement decalees, donc des niveaux cousins.
let twinMaps = 0;
for (const base of [0, 1, 7777, 1234567]) {
  setRunSeed(base);
  const a = fingerprintViaGetMap(5);
  setRunSeed(base + 1);
  const b = fingerprintViaGetMap(5);
  if (a === b) twinMaps++;
}
check('deux graines voisines donnent des cartes differentes', twinMaps === 0, '4 paires');

console.log('\nIndependance a l\'ordre');
setRunSeed(0x51EED);
const levelsAsc = [1, 2, 3, 4, 5, 6];
const ascending = levelsAsc.map(fingerprintViaGetMap);
const descending = [...levelsAsc].reverse().map(fingerprintViaGetMap).reverse();
const shuffleOrder = [4, 1, 6, 3, 5, 2];
const shuffled: Record<number, string> = {};
for (const level of shuffleOrder) shuffled[level] = fingerprintViaGetMap(level);
check('ordre decroissant identique a l\'ordre croissant',
  ascending.every((f, i) => f === descending[i]));
check('ordre melange identique a l\'ordre croissant',
  levelsAsc.every((level, i) => shuffled[level] === ascending[i]));

console.log('\nRetour a l\'aleatoire');
// Le `finally` de getMap doit relacher la graine : sans lui, toutes les cartes
// suivantes seraient identiques, en silence.
setRunSeed(4242);
fingerprintViaGetMap(11);
check('generation libre apres un getMap seede',
  generateMap(15, []).floors[0].grid.join('') !== generateMap(15, []).floors[0].grid.join(''));

console.log('\nNiveau dessine et graine');
setRunSeed(1);
const drawnA = fingerprintViaGetMap(0);
setRunSeed(999999);
const drawnB = fingerprintViaGetMap(0);
check('le niveau 0 ignore la graine de partie', drawnA === drawnB);

console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
