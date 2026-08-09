/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                         gameplay/doors.ts  */
/*                                                                            */
/*   Portes coulissantes, grilles verrouillees et passages secrets.           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG } from '../config/constants';
import { playSound } from '../engine/audio/sfx';
import { doors, game, player } from '../core/state';
import { showMessage } from '../ui/messages';

/** Portee d'interaction avec une porte, en cases. */
const REACH_TILES = 1.5;

/** Vitesse d'ouverture : la porte remonte d'une case en un tiers de seconde. */
const OPEN_SPEED = 3;

/** Distance du joueur au centre d'une case de porte. */
function distanceToDoor(gridX: number, gridY: number): number {
  const dx = gridX * CFG.TILE + CFG.TILE / 2 - player.x;
  const dz = gridY * CFG.TILE + CFG.TILE / 2 - player.z;
  return Math.sqrt(dx * dx + dz * dz);
}

/** Tente d'ouvrir la porte la plus proche du joueur. */
export function interactDoor(): void {
  for (const door of doors) {
    if (door.open) continue;
    if (distanceToDoor(door.x, door.y) >= CFG.TILE * REACH_TILES) continue;

    if (door.locked) {
      if (player.keys > 0) {
        player.keys--;
        door.locked = false;
        door.open = true;
        door.openTimer = 0;
        playSound('door');
        showMessage('BRASS GATE UNLOCKED');
      } else {
        showMessage('REQUIRES BRASS KEY');
      }
    } else {
      door.open = true;
      door.openTimer = 0;
      playSound('door');
      if (door.secret) {
        showMessage('SECRET FOUND');
        game.secretsFound++;
      }
    }
    return;
  }
}

/** Fait coulisser vers le haut les portes ouvertes. */
export function updateDoors(dt: number): void {
  for (const door of doors) {
    if (!door.open) continue;
    door.openTimer += dt;
    const rise = Math.min(door.openTimer * OPEN_SPEED, 1) * CFG.TILE;
    door.mesh.position.y = door.origY + rise;
  }
}

/** Vrai si une porte franchissable se trouve a portee — pour l'indice a l'ecran. */
export function isNearClosedDoor(): boolean {
  return doors.some((door) => !door.open && !door.secret
    && distanceToDoor(door.x, door.y) < CFG.TILE * 2);
}
