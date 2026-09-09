/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                         gameplay/arena.ts  */
/*                                                                            */
/*   Salles-arenes : entrer dans certaines salles declenche des vagues        */
/*   d'automates. La salle se debloque une fois la derniere vague nettoyee.   */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG } from '../config/constants';
import { playSound } from '../engine/audio/sfx';
import {
  arenaState, enemies, furnitureObstacles, game, gameTimeout, player, world,
} from '../core/state';
import type { Room } from '../core/types';
import { triggerShake } from '../fx/shake';
import { showMessage } from '../ui/messages';
import { spawnEnemy } from './enemies';
import { spawnPickup } from './pickups';

/** Delai entre la fin d'une vague et l'apparition de la suivante. */
const WAVE_DELAY_MS = 1500;

/** Ecarte une position des meubles environnants pour ne rien faire apparaitre dedans. */
function nudgeFromFurniture(x: number, z: number): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (const obstacle of furnitureObstacles) {
    const dx = px - obstacle.x;
    const dz = pz - obstacle.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const clearance = obstacle.radius + 0.8;
    if (dist >= obstacle.radius + 0.6) continue;
    if (dist < 0.01) {
      // Pile au centre du meuble : on pousse dans une direction arbitraire.
      px += clearance;
    } else {
      const push = clearance - dist;
      px += (dx / dist) * push;
      pz += (dz / dist) * push;
    }
  }
  return { x: px, z: pz };
}

/** Declenche l'arene si le joueur vient d'entrer dans une salle verrouillable. */
export function checkArenaEntry(): void {
  if (arenaState.active) return;
  const rooms = world.currentMap?._rooms;
  if (!rooms) return;

  const tileX = player.x / CFG.TILE;
  const tileY = player.z / CFG.TILE;
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    if (!room.lockedArena || room._arenaCleared) continue;
    if (tileX >= room.x && tileX < room.x + room.w
      && tileY >= room.y && tileY < room.y + room.h) {
      startArena(room, i);
      return;
    }
  }
}

function startArena(room: Room, index: number): void {
  arenaState.active = true;
  arenaState.roomIdx = index;
  arenaState.wave = 0;
  // Le nombre de vagues croit avec la profondeur, sans depasser le plafond.
  arenaState.totalWaves = Math.min(
    CFG.ARENA_BASE_WAVES + Math.floor(game.level / 3),
    CFG.ARENA_MAX_WAVES,
  );
  arenaState.msgTimer = 2;

  playSound('door');
  showMessage('ARÈNE VERROUILLÉE — SURVIVRE');
  triggerShake(0.015, 0.4);
  spawnArenaWave(room);
}

function spawnArenaWave(room: Room): void {
  // La vague peut avoir ete programmee juste avant une pause ou une mort :
  // on relache le verrou, sans quoi plus aucune vague ne serait planifiee et
  // l'arene resterait bloquee pour le reste du niveau.
  arenaState.wavePending = false;
  if (game.state !== 'playing' || !arenaState.active) return;

  arenaState.wave++;
  showMessage(`VAGUE ${arenaState.wave}/${arenaState.totalWaves}`);

  const count = 2 + arenaState.wave + Math.floor(game.level / 4);
  for (let i = 0; i < count; i++) {
    const spot = nudgeFromFurniture(
      (room.x + 1 + Math.random() * (room.w - 2)) * CFG.TILE,
      (room.y + 1 + Math.random() * (room.h - 2)) * CFG.TILE,
    );
    // Majorite de fantassins, quelques hussards, rares tireurs d'elite.
    const subtype = Math.random() < 0.5 ? 0 : (Math.random() < 0.7 ? 1 : 2);
    // Deja alertes : une arene est un affrontement annonce, et un automate
    // parti en patrouille sortirait du rectangle compte par updateArena, qui
    // declencherait alors la vague suivante par-dessus la precedente.
    spawnEnemy(subtype, spot.x, spot.z, true);
    // Marque l'automate comme membre de la vague : c'est ce compte, et non la
    // geometrie de la salle, qui decide de la fin de l'arene.
    const spawned = enemies[enemies.length - 1];
    if (spawned) spawned.fromArena = true;
  }
}

export function updateArena(dt: number): void {
  if (!arenaState.active) return;
  const room = world.currentMap?._rooms?.[arenaState.roomIdx];
  if (!room) return;

  if (arenaState.msgTimer > 0) arenaState.msgTimer -= dt;

  // Ce sont les automates de la vague qu'il faut abattre, ou qu'ils soient :
  // un test sur le rectangle de la salle declarait celle-ci nettoyee des que
  // la vague en sortait pour poursuivre le joueur, et empilait la suivante
  // par-dessus.
  let aliveFromWave = 0;
  for (const enemy of enemies) {
    if (enemy.state !== 'dead' && enemy.fromArena) aliveFromWave++;
  }
  if (aliveFromWave > 0) return;

  if (arenaState.wave < arenaState.totalWaves) {
    if (arenaState.wavePending) return;
    arenaState.wavePending = true;
    gameTimeout(() => spawnArenaWave(room), WAVE_DELAY_MS);
    return;
  }

  arenaState.active = false;
  room._arenaCleared = true;
  showMessage('ARÈNE NETTOYÉE');
  playSound('pickup');
  triggerShake(0.008, 0.3);

  // Recompense au centre de la salle.
  const cx = room.cx * CFG.TILE;
  const cz = room.cy * CFG.TILE;
  spawnPickup('health', cx - CFG.TILE, cz);
  spawnPickup('ammo', cx + CFG.TILE, cz);
}
