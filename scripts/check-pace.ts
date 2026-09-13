/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                     scripts/check-pace.ts  */
/*                                                                            */
/*   Simule la duree d'une descente complete par plus court chemin sur       */
/*   chaque niveau (mapgen est pur, hors navigateur). Vitesse moyenne prise   */
/*   a mi-chemin entre marche et sprint : l'endurance (100, -30/s en sprint,  */
/*   +30/s en marche) ne permet pas de sprinter en continu.                   */
/*                                                                            */
/*   Usage: npm run check:pace                                                */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { getMap } from '../src/config/maps';
import { setRunSeed } from '../src/core/seed';
import { game } from '../src/core/state';
import { CELL } from '../src/core/types';
import { CFG, MAX_LEVEL } from '../src/config/constants';

/** Plus court chemin (en tuiles) du depart a la premiere cible atteinte, 0 si aucune. */
function bfsDist(
  grid: number[], width: number, height: number, sx: number, sy: number, targets: Set<number>,
): number {
  const start = sy * width + sx;
  if (targets.has(start)) return 0;
  const dist = new Int32Array(width * height).fill(-1);
  dist[start] = 0;
  const q: number[] = [start];
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const ni = ny * width + nx;
      if (dist[ni] !== -1) continue;
      const cell = grid[ni];
      if (cell === CELL.WALL || cell === CELL.SECRET_WALL) continue;
      dist[ni] = dist[cur] + 1;
      if (targets.has(ni)) return dist[ni];
      q.push(ni);
    }
  }
  return 0;
}

/** Tuiles de plus court chemin cumulees sur les 30 niveaux, par niveau. */
function simulate(seed: number): number[] {
  setRunSeed(seed);
  game.weaponsDropped.length = 0;
  const perLevel: number[] = [];
  for (let level = 0; level < MAX_LEVEL; level++) {
    const map = getMap(level);
    let tiles = 0;
    for (const floor of map.floors) {
      const { width, height, grid, playerStart } = floor;
      const targets = new Set<number>();
      grid.forEach((c, i) => { if (c === CELL.EXIT || c === CELL.STAIR_UP) targets.add(i); });
      tiles += bfsDist(grid, width, height, Math.floor(playerStart.x), Math.floor(playerStart.y), targets);
    }
    perLevel.push(tiles);
  }
  return perLevel;
}

const SEEDS = [123456, 424242, 999];
const runs = SEEDS.map(simulate);
const perLevel = runs[0].map((_, level) => runs.reduce((a, r) => a + r[level], 0) / runs.length);
const totalTiles = perLevel.reduce((a, b) => a + b, 0);
const lastThirdTiles = perLevel.slice(20).reduce((a, b) => a + b, 0);
const totalUnits = totalTiles * CFG.TILE;
const avgSpeed = (CFG.MOVE_SPEED * CFG.SPRINT_MULT + CFG.MOVE_SPEED) / 2;
const minutes = totalUnits / avgSpeed / 60;

const TARGET_MIN = 20;
const TARGET_MAX = 32;

console.log(`Tuiles moyennes (3 graines) : ${totalTiles.toFixed(0)}`);
console.log(`  dont niveaux 20-29 : ${lastThirdTiles.toFixed(0)} (${(100 * lastThirdTiles / totalTiles).toFixed(0)} %)`);
console.log(`Duree estimee : ${minutes.toFixed(1)} min (vitesse moyenne ${avgSpeed.toFixed(1)} u/s)`);
console.log(`Cible : ${TARGET_MIN}-${TARGET_MAX} min`);

if (minutes < TARGET_MIN || minutes > TARGET_MAX) {
  console.error(`ECHEC : ${minutes.toFixed(1)} min hors de la cible ${TARGET_MIN}-${TARGET_MAX} min.`);
  process.exit(1);
}
console.log('ok');
