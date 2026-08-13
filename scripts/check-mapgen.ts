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

console.log('\nCle des grilles verrouillees');
// Une grille sans cle rend l'etage infranchissable en silence : la carte se
// genere, se valide et se joue jusqu'au moment ou le joueur bute dessus. Le
// placement de la cle a deja renonce faute de case libre dans une salle de
// trois sur trois — d'ou ce controle, et le garde correspondant dans validate.
{
  let etages = 0;
  let sansCle = 0;
  let sansIssue = 0;

  for (let seed = 0; seed < 40; seed++) {
    setMapSeed(seed * 97 + 11);
    for (const floor of generateMap(12, []).floors) {
      etages++;
      const { grid, width, height } = floor;
      if (grid.includes(CELL.LOCKED_DOOR) && !floor.entities.some((e) => e.type === 'key')) {
        sansCle++;
      }

      // Parcours depuis le depart : une grille ne s'ouvre qu'une fois une cle
      // ramassee, exactement comme en jeu.
      const vus = new Uint8Array(width * height);
      const pile = [floor.playerStart.y * width + floor.playerStart.x];
      vus[pile[0]] = 1;
      let cleEnMain = false;
      let progres = true;
      while (progres) {
        progres = false;
        for (let k = 0; k < pile.length; k++) {
          const cell = pile[k];
          const cx = cell % width;
          const cy = (cell - cx) / width;
          for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const next = ny * width + nx;
            if (vus[next] || grid[next] === CELL.WALL) continue;
            if (grid[next] === CELL.LOCKED_DOOR && !cleEnMain) continue;
            vus[next] = 1;
            pile.push(next);
            progres = true;
          }
        }
        if (!cleEnMain) {
          for (const entity of floor.entities) {
            if (entity.type !== 'key' || !vus[entity.y * width + entity.x]) continue;
            cleEnMain = true;
            progres = true;
            break;
          }
        }
      }

      const issue = grid.some((cell, i) => (cell === CELL.EXIT || cell === CELL.STAIR_UP) && vus[i]);
      if (!issue) sansIssue++;
    }
  }

  check('toute grille verrouillee a sa cle', sansCle === 0, `${sansCle} sur ${etages} etages`);
  check('sortie ou escalier toujours joignable, cle comprise', sansIssue === 0,
    `${sansIssue} sur ${etages} etages`);
}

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

console.log('\nSalles secretes');
// Une salle secrete n'est utile que si son mur donne d'un cote sur la salle
// mere et de l'autre sur la poche. Les deux reperes du creusement ont deja ete
// additionnes par erreur : la poche partait deux fois trop loin, derriere de la
// roche pleine, et son butin devenait inatteignable sur un etage sur deux.
{
  let murs = 0;
  let enterres = 0;
  let inatteignables = 0;
  let etages = 0;

  for (let seed = 0; seed < 60; seed++) {
    setMapSeed(seed * 31 + 7);
    const map = generateMap(6, []);
    for (const floor of map.floors) {
      etages++;
      const { grid, width, height } = floor;

      // Parcours depuis le depart, murs secrets consideres comme franchissables
      // — c'est bien ce qu'ils deviennent une fois ouverts.
      const vus = new Uint8Array(width * height);
      const pile = [floor.playerStart.y * width + floor.playerStart.x];
      vus[pile[0]] = 1;
      while (pile.length > 0) {
        const cell = pile.pop()!;
        const cx = cell % width;
        const cy = (cell - cx) / width;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (vus[next] || grid[next] === 1) continue;
          vus[next] = 1;
          pile.push(next);
        }
      }

      for (const entity of floor.entities) {
        if (!vus[entity.y * width + entity.x]) inatteignables++;
      }

      for (let i = 0; i < grid.length; i++) {
        if (grid[i] !== 7) continue;
        murs++;
        const x = i % width;
        const y = (i - x) / width;
        let ouverts = 0;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (grid[ny * width + nx] !== 1) ouverts++;
        }
        // Zero voisin ouvert : le mur est noye dans la roche, invisible et
        // inutile. Un seul : il s'ouvre sur du plein.
        if (ouverts < 2) enterres++;
      }
    }
  }

  check('des salles secretes sont bien creusees', murs > 0, `${murs} murs sur ${etages} etages`);
  check('aucun mur secret ne s\'ouvre sur de la roche', enterres === 0, `${enterres} enterre(s)`);
  check('aucune entite ne se retrouve hors d\'atteinte', inatteignables === 0,
    `${inatteignables} inatteignable(s)`);
}

console.log('\nNiveau dessine et graine');
setRunSeed(1);
const drawnA = fingerprintViaGetMap(0);
setRunSeed(999999);
const drawnB = fingerprintViaGetMap(0);
check('le niveau 0 ignore la graine de partie', drawnA === drawnB);

console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
