/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    gameplay/perception.ts  */
/*                                                                            */
/*   Ce qu'un automate peut percevoir, en geometrie pure : cone de vision,    */
/*   reveil a bout portant et portee d'un bruit. Aucun etat, aucune carte,    */
/*   aucun THREE — la ligne de vue reste a la charge de l'appelant, ce qui    */
/*   rend ces regles verifiables sans lancer le jeu.                          */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { shortestAngle } from '../core/angles';
import { CFG } from '../config/constants';

/** Vrai si l'angle vise tombe dans l'ouverture totale `fovDeg`, en degres. */
export function isInVisionCone(facing: number, angleToTarget: number, fovDeg: number): boolean {
  // Le repliement est obligatoire : le cap est accumule avec `+=` et sort de
  // [-PI, PI] des que le joueur tourne autour de l'automate.
  return Math.abs(shortestAngle(angleToTarget - facing)) <= (fovDeg * Math.PI / 180) / 2;
}

/** Proximite a 360 degres, sinon portee ET cone. La ligne de vue reste a la charge de l'appelant. */
export function perceives(
  facing: number, angleToTarget: number, dist: number, fovDeg: number, sightRange: number,
): boolean {
  if (dist < CFG.ENEMY_PROXIMITY_RANGE) return true;
  return dist < sightRange && isInVisionCone(facing, angleToTarget, fovDeg);
}

/** Portee d'un bruit, en distances au carre : appelee jusqu'a 12 fois par seconde. */
export function hearsNoise(dx: number, dz: number, radius: number): boolean {
  return dx * dx + dz * dz < radius * radius;
}
