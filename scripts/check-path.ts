/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       scripts/check-path.ts */
/*                                                                            */
/*   Verifications de la recherche de chemin, hors navigateur.                */
/*                                                                            */
/*   Un A* fautif ne leve aucune erreur : l'automate traverse un angle de mur, */
/*   part a l'oppose, ou visite tout l'etage a chaque image. Ces assertions    */
/*   couvrent la validite du chemin case par case, l'optimalite sur des cartes */
/*   dont on connait la reponse, et le refus des situations sans issue.        */
/*                                                                            */
/*   Usage: npm run check:path                                                */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { findPath, type PathGrid } from '../src/gameplay/pathfinding';

let failures = 0;

function check(label: string, passed: boolean, detail = ''): void {
  if (!passed) failures++;
  const mark = passed ? 'ok  ' : 'ECHEC';
  console.log(`  ${mark} ${label}${detail ? ` — ${detail}` : ''}`);
}

/** Grille dessinee a la main : '#' est un mur, tout le reste est libre. */
function gridFrom(rows: string[]): PathGrid {
  const width = rows[0].length;
  const height = rows.length;
  return {
    width,
    height,
    walkable: (gx, gy) => gx >= 0 && gx < width && gy >= 0 && gy < height
      && rows[gy][gx] !== '#',
  };
}

/** Verifie qu'un chemin se tient : contigu, praticable, et bien arrive. */
function pathIsValid(
  grid: PathGrid, path: number[], startX: number, startY: number,
  goalX: number, goalY: number,
): string | null {
  let x = startX;
  let y = startY;
  for (const cell of path) {
    const nx = cell % grid.width;
    const ny = Math.floor(cell / grid.width);
    const dx = nx - x;
    const dy = ny - y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0)) {
      return `saut de (${x},${y}) a (${nx},${ny})`;
    }
    if (!grid.walkable(nx, ny)) return `passe par le mur (${nx},${ny})`;
    // Une diagonale qui traverse deux murs ferait accrocher le modele.
    if (dx !== 0 && dy !== 0 && (!grid.walkable(x + dx, y) || !grid.walkable(x, y + dy))) {
      return `coupe l'angle en (${x},${y})`;
    }
    x = nx;
    y = ny;
  }
  if (x !== goalX || y !== goalY) return `s'arrete en (${x},${y})`;
  return null;
}

/* ---------- Couloir en U ---------- */

console.log('\nContournement d\'un mur');
// Le cas qui coincait les automates : la cible est droit devant, derriere un
// mur, et la marche directe s'arrete net contre lui.
{
  const rows = [
    '..........',
    '..........',
    '####.#####',
    '..........',
    '..........',
  ];
  const grid = gridFrom(rows);
  const path = findPath(grid, 1, 0, 1, 4);
  check('un chemin existe autour du mur', path !== null);
  if (path) {
    check('le chemin se tient', pathIsValid(grid, path, 1, 0, 1, 4) === null,
      pathIsValid(grid, path, 1, 0, 1, 4) ?? 'contigu et praticable');
    // Le seul passage est en (4,2) : impossible de faire plus court.
    check('le chemin passe par l\'ouverture', path.some((c) => c === 2 * grid.width + 4));
    check('le chemin reste raisonnable', path.length <= 10, `${path.length} cases`);
  }
}

/* ---------- Ligne droite ---------- */

console.log('\nTerrain degage');
{
  const rows = ['..........', '..........', '..........'];
  const grid = gridFrom(rows);
  const path = findPath(grid, 0, 1, 9, 1);
  check('le chemin droit fait une case par pas', path?.length === 9, `${path?.length}`);
  const diagonal = findPath(gridFrom(['.....', '.....', '.....', '.....', '.....']), 0, 0, 4, 4);
  // Quatre diagonales valent mieux que huit pas droits : la distance octile
  // doit reellement etre suivie, sinon les automates avancent en escalier.
  check('la diagonale est preferee au detour', diagonal?.length === 4, `${diagonal?.length}`);
}

/* ---------- Angles ---------- */

console.log('\nAngles de mur');
{
  const rows = [
    '....',
    '.#..',
    '..#.',
    '....',
  ];
  const grid = gridFrom(rows);
  // (1,2) et (2,1) se touchent par un coin, entre deux murs en diagonale. Un
  // A* naif y passerait en un pas ; le modele, lui, reste accroche a l'angle.
  const path = findPath(grid, 1, 2, 2, 1);
  check('le passage existe, par le tour', path !== null && path.length > 1,
    `${path?.length ?? 0} cases`);
  check('aucune diagonale ne traverse un angle',
    path !== null && pathIsValid(grid, path, 1, 2, 2, 1) === null,
    path ? pathIsValid(grid, path, 1, 2, 2, 1) ?? 'contigu et praticable' : 'aucun chemin');
}

/* ---------- Sans issue ---------- */

console.log('\nSituations sans issue');
{
  const rows = [
    '...#...',
    '...#...',
    '...#...',
  ];
  const grid = gridFrom(rows);
  check('une cible enfermee ne donne aucun chemin', findPath(grid, 0, 1, 6, 1) === null);
  check('une cible dans un mur est refusee', findPath(grid, 0, 1, 3, 1) === null);
  check('une cible hors carte est refusee', findPath(grid, 0, 1, 99, 1) === null);
  check('un depart hors carte est refuse', findPath(grid, -1, 1, 1, 1) === null);
  check('arrive a destination, le chemin est vide', findPath(grid, 1, 1, 1, 1)?.length === 0);
}

/* ---------- Budget ---------- */

console.log('\nBudget d\'exploration');
{
  // Une grande salle vide ou la cible est murée : l'A* doit rendre la main.
  const size = 40;
  const rows: string[] = [];
  for (let y = 0; y < size; y++) {
    rows.push(y === size - 2 ? '#'.repeat(size) : '.'.repeat(size));
  }
  const grid = gridFrom(rows);
  check('une recherche sans issue s\'arrete au budget',
    findPath(grid, 1, 1, 1, size - 1, 200) === null);
  // Le meme budget doit suffire a une cible atteignable et proche : sans quoi
  // la borne rendrait la recherche inutile.
  check('une cible proche reste trouvee malgre le budget',
    findPath(grid, 1, 1, 6, 6, 200) !== null);
}

/* ---------- Repetabilite ---------- */

console.log('\nAppels successifs');
{
  // Les tampons de travail sont reutilises d'une recherche a l'autre : un
  // marquage de generation oublie ferait dependre un chemin du precedent.
  const grid = gridFrom(['..........', '.####.###.', '..........', '.###.####.', '..........']);
  const first = findPath(grid, 0, 0, 9, 4);
  findPath(grid, 9, 4, 0, 0);
  findPath(grid, 3, 2, 7, 0);
  const again = findPath(grid, 0, 0, 9, 4);
  check('le meme trajet redonne le meme chemin',
    JSON.stringify(first) === JSON.stringify(again));
  check('ce chemin se tient toujours',
    first !== null && pathIsValid(grid, first, 0, 0, 9, 4) === null);
}

console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
