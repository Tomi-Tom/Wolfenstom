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

console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
