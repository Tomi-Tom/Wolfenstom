/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        world/collision.ts  */
/*                                                                            */
/*   Lecture de la grille, franchissement, glissement le long des murs et     */
/*   lancer de rayon. Toute la geometrie du jeu passe par ici : c'est le      */
/*   chemin le plus chaud de la boucle, garde volontairement simple.          */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG } from '../config/constants';
import {
  barrels, doorGrid, enemies, furnitureGrid, furnitureGridKey, game, player, world,
} from '../core/state';
import { CELL } from '../core/types';
import type { Barrel, Enemy, RaycastHit } from '../core/types';

/** Pas d'echantillonnage du lancer de rayon, en unites monde. */
const RAY_STEP = 0.2;

/** Rayon de detection au carre d'un ennemi et d'un baril par le rayon. */
const ENEMY_HIT_R2 = 0.6;
const BARREL_HIT_R2 = 0.5;

/** Valeur de case a une position monde. Hors carte compte comme un mur. */
export function getMapCell(wx: number, wz: number): number {
  const map = world.currentMap;
  if (!map) return CELL.WALL;
  const gx = Math.floor(wx / CFG.TILE);
  const gz = Math.floor(wz / CFG.TILE);
  if (gx < 0 || gx >= map.width || gz < 0 || gz >= map.height) return CELL.WALL;
  return map.grid[gz * map.width + gx];
}

/** Vrai si un personnage peut occuper cette position monde. */
export function isWalkable(wx: number, wz: number): boolean {
  const cell = getMapCell(wx, wz);

  if (cell === CELL.EMPTY || cell === CELL.EXIT
    || cell === CELL.STAIR_UP || cell === CELL.STAIR_DOWN) {
    const nearby = furnitureGrid.get(furnitureGridKey(wx, wz));
    if (nearby) {
      for (let i = 0; i < nearby.length; i++) {
        const f = nearby[i];
        const dx = wx - f.x;
        const dz = wz - f.z;
        if (dx * dx + dz * dz < f.radius * f.radius) return false;
      }
    }
    return true;
  }

  // Portes et murs secrets : franchissables uniquement une fois ouverts.
  if (cell === CELL.DOOR || cell === CELL.LOCKED_DOOR || cell === CELL.SECRET_WALL) {
    const map = world.currentMap;
    if (!map) return false;
    const gx = Math.floor(wx / CFG.TILE);
    const gz = Math.floor(wz / CFG.TILE);
    const door = doorGrid.get(gz * map.width + gx);
    return door !== undefined && door.open;
  }

  return false;
}

/** Pas d'echantillonnage du test de voie libre, en unites monde. */
const CLEAR_STEP = 0.5;

/**
 * Vrai si un personnage peut aller d'un point a l'autre en ligne droite.
 *
 * Sert aux automates a savoir s'il leur faut un detour. Le pas est plus large
 * que celui du lancer de rayon : ce test se joue a l'echelle d'une case, pas
 * a celle d'un tir, et il tourne pour chaque automate.
 */
export function lineIsClear(ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const distance = Math.sqrt(dx * dx + dz * dz);
  if (distance < CLEAR_STEP) return isWalkable(bx, bz);

  const steps = Math.ceil(distance / CLEAR_STEP);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkable(ax + dx * t, az + dz * t)) return false;
  }
  return true;
}

/**
 * Deplace un point en glissant le long des murs : on tente le mouvement
 * complet, puis chaque axe separement. Les quatre coins de l'emprise du
 * joueur sont testes pour ne jamais chevaucher un angle.
 */
export function moveWithCollision(
  px: number, pz: number, dx: number, dz: number,
): { x: number; z: number } {
  const r = CFG.PLAYER_RADIUS;
  const fits = (x: number, z: number) => isWalkable(x + r, z + r) && isWalkable(x - r, z + r)
    && isWalkable(x + r, z - r) && isWalkable(x - r, z - r);

  if (fits(px + dx, pz + dz)) return { x: px + dx, z: pz + dz };
  if (fits(px + dx, pz)) return { x: px + dx, z: pz };
  if (fits(px, pz + dz)) return { x: px, z: pz + dz };
  return { x: px, z: pz };
}

/**
 * Presélectionne les cibles dont le centre passe assez pres du rayon pour
 * pouvoir etre touchees. Evite de tester toutes les entites a chacun des
 * ~250 pas du rayon : avec 70 ennemis, c'est deux ordres de grandeur gagnes.
 */
function candidatesAlongRay<T extends { x: number; z: number }>(
  items: readonly T[],
  ox: number, oz: number, dirX: number, dirZ: number,
  maxDist: number, hitR2: number,
  keep: (item: T) => boolean,
): T[] {
  const found: T[] = [];
  // Marge : une cible legerement en arriere du premier pas, ou juste au-dela
  // du dernier, peut encore contenir un point echantillonne dans son rayon.
  const margin = Math.sqrt(hitR2) + RAY_STEP;
  const near = -margin;
  const far = maxDist + margin;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!keep(item)) continue;
    const relX = item.x - ox;
    const relZ = item.z - oz;
    // Projection sur la direction du rayon, bornee au segment utile.
    const along = relX * dirX + relZ * dirZ;
    if (along < near || along > far) continue;
    // Distance perpendiculaire au rayon.
    const perpX = relX - along * dirX;
    const perpZ = relZ - along * dirZ;
    if (perpX * perpX + perpZ * perpZ > hitR2) continue;
    found.push(item);
  }
  return found;
}

/**
 * Lance un rayon depuis (ox, oz) et renvoie le premier obstacle rencontre :
 * ennemi, baril explosif ou mur. `ignoreEnemy` exclut le tireur, sans quoi un
 * ennemi se toucherait lui-meme des le premier pas et tirerait a travers les murs.
 */
export function raycast(
  ox: number, oz: number, angle: number, maxDist: number, ignoreEnemy?: Enemy,
): RaycastHit | null {
  const dirX = Math.sin(angle);
  const dirZ = -Math.cos(angle);
  const stepX = dirX * RAY_STEP;
  const stepZ = dirZ * RAY_STEP;

  const enemyTargets = candidatesAlongRay(
    enemies, ox, oz, dirX, dirZ, maxDist, ENEMY_HIT_R2,
    (e) => e.state !== 'dead' && e !== ignoreEnemy,
  );
  const barrelTargets = candidatesAlongRay(
    barrels, ox, oz, dirX, dirZ, maxDist, BARREL_HIT_R2,
    (b: Barrel) => !b.exploded,
  );

  let cx = ox;
  let cz = oz;
  let dist = 0;

  while (dist < maxDist) {
    cx += stepX;
    cz += stepZ;
    dist += RAY_STEP;

    for (let i = 0; i < enemyTargets.length; i++) {
      const e = enemyTargets[i];
      const ex = e.x - cx;
      const ez = e.z - cz;
      if (ex * ex + ez * ez < ENEMY_HIT_R2) {
        // Hauteur visee a cette distance, comparee a la tete de la cible.
        const hitY = CFG.PLAYER_HEIGHT + Math.tan(player.pitch) * dist;
        const tolerance = 1 + game.headshotBonus;
        const headshot = hitY > e.headY - 0.25 * tolerance
          && hitY < e.headY + 0.35 * tolerance;
        return { type: 'enemy', enemy: e, dist, headshot };
      }
    }

    for (let i = 0; i < barrelTargets.length; i++) {
      const b = barrelTargets[i];
      const bx = b.x - cx;
      const bz = b.z - cz;
      if (bx * bx + bz * bz < BARREL_HIT_R2) return { type: 'barrel', barrel: b, dist };
    }

    if (!isWalkable(cx, cz)) return { type: 'wall', x: cx, z: cz, dist };
  }

  return null;
}
