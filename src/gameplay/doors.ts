/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                         gameplay/doors.ts  */
/*                                                                            */
/*   Portes coulissantes, grilles verrouillees et passages secrets.           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { playSound } from '../engine/audio/sfx';
import { doors, game, player, world } from '../core/state';
import { CELL, type Door } from '../core/types';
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
        // Le deverrouillage s'inscrit dans la carte, car c'est d'elle que
        // buildLevel relit l'etat des portes. Sans cela, un aller-retour
        // d'escalier reverrouillait la grille alors que la cle, elle, restait
        // consommee : l'etage devenait definitivement infranchissable.
        const map = world.currentMap;
        if (map) map.grid[door.y * map.width + door.x] = CELL.DOOR;
        playSound('door');
        playSound('doorOpen');
        showMessage('GRILLE DE LAITON DÉVERROUILLÉE');
      } else {
        // Le refus s'entend avant de se lire : un cliquetis sec dit « non »
        // plus vite qu'une ligne de texte au milieu de l'ecran.
        playSound('doorRefused');
        showMessage('NÉCESSITE UNE CLÉ DE LAITON');
      }
    } else {
      door.open = true;
      door.openTimer = 0;
      playSound('door');
      playSound('doorOpen');
      if (door.secret) {
        showMessage('SECRET DÉCOUVERT');
        game.secretsFound++;
        // Un passage secret ouvert le reste, comme une grille deverrouillee :
        // la case redevient libre dans la carte. Sans cette ecriture, revenir
        // sur l'etage reformait le mur, recomptait le secret et n'offrait
        // qu'une poche deja videe de son butin.
        const map = world.currentMap;
        if (map) map.grid[door.y * map.width + door.x] = CELL.EMPTY;
      }
    }
    return;
  }
}

/** Matrice de travail, reutilisee pour repositionner une instance de porte. */
const doorMatrix = new THREE.Matrix4();

/**
 * Porte le panneau a l'altitude demandee. Les portes ordinaires vivent dans
 * un maillage instancie : leur position est une matrice, pas un Object3D.
 */
function setDoorHeight(door: Door, y: number): void {
  if (door.slab.kind === 'mesh') {
    door.slab.mesh.position.y = y;
    return;
  }
  const { batch, index } = door.slab;
  doorMatrix.makeTranslation(
    door.x * CFG.TILE + CFG.TILE / 2, y, door.y * CFG.TILE + CFG.TILE / 2,
  );
  batch.setMatrixAt(index, doorMatrix);
  batch.instanceMatrix.needsUpdate = true;
}

/** Fait coulisser vers le haut les portes ouvertes. */
export function updateDoors(dt: number): void {
  for (const door of doors) {
    // Une porte ne se referme jamais : sans la seconde garde, chacune de
    // celles deja ouvertes reecrirait sa matrice et redemanderait le
    // televersement de tout le tampon d'instances a chaque image, pour une
    // hauteur qui ne bouge plus. C'est cette garde qui borne le cout, pas le
    // nombre de portes en mouvement. L'image ou le seuil est franchi ecrit
    // encore la hauteur pleine, `Math.min` s'en charge.
    if (!door.open || door.openTimer * OPEN_SPEED >= 1) continue;
    door.openTimer += dt;
    const rise = Math.min(door.openTimer * OPEN_SPEED, 1) * CFG.TILE;
    setDoorHeight(door, door.origY + rise);
  }
}

/** Vrai si une porte franchissable se trouve a portee — pour l'indice a l'ecran. */
export function isNearClosedDoor(): boolean {
  return doors.some((door) => !door.open && !door.secret
    && distanceToDoor(door.x, door.y) < CFG.TILE * 2);
}

/**
 * Ce que ferait une demande d'ouverture ici, pour le bouton du telephone. Un
 * passage secret n'est jamais annonce : le decouvrir reste l'affaire du joueur.
 */
export function porteAPortee(): 'aucune' | 'libre' | 'verrouillee' {
  const door = doors.find((d) => !d.open && !d.secret
    && distanceToDoor(d.x, d.y) < CFG.TILE * REACH_TILES);
  if (!door) return 'aucune';
  return door.locked && player.keys <= 0 ? 'verrouillee' : 'libre';
}
