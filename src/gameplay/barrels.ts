/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       gameplay/barrels.ts  */
/*                                                                            */
/*   Barils explosifs : ils blessent tout ce qui les entoure, joueur compris, */
/*   et se declenchent en chaine.                                             */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { playSound } from '../engine/audio/sfx';
import { scene } from '../core/renderer';
import { barrels, consumeEntity, enemies, game, gameTimeout, player } from '../core/state';
import { disposeObject3D } from '../core/utils';
import type { Barrel } from '../core/types';
import { spawnParticles, spawnPuff } from '../fx/particles';
import { triggerShake } from '../fx/shake';
import { alertEnemiesToNoise, hitEnemy } from './enemies';
import { damagePlayer } from './player';

/** Fait apparaitre un baril explosif. */
export function spawnBarrel(x: number, z: number, origin?: number): void {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.6, 1.3, 10),
    new THREE.MeshLambertMaterial({ color: 0x8a2a0a }),
  );
  body.position.y = 0.65;
  group.add(body);

  for (const offset of [-0.25, 0, 0.25]) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.04, 6, 14),
      new THREE.MeshLambertMaterial({ color: 0x444444 }),
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.65 + offset;
    group.add(band);
  }

  // Lueur d'avertissement : le baril reste reperable dans l'obscurite. Elle est
  // posee dans la scene et non dans le groupe, car elle doit survivre a
  // l'explosion : retirer une lumiere en cours de partie fait recompiler tous
  // les programmes du moteur, et une chaine de barils gelerait l'image.
  const glow = new THREE.PointLight(0xff4400, 15, 5);
  glow.position.set(x, 0.5, z);
  scene.add(glow);

  group.position.set(x, 0, z);
  scene.add(group);
  barrels.push({
    mesh: group, glow, x, z, health: CFG.BARREL_HEALTH, exploded: false,
    ...(origin === undefined ? {} : { origin }),
  });
}

/**
 * Fait exploser un baril.
 *
 * Les chaines sont programmees sur une horloge independante du jeu : le garde
 * d'etat empeche une explosion de blesser et de secouer l'ecran pendant une
 * pause ou apres la mort du joueur.
 */
export function explodeBarrel(barrel: Barrel): void {
  if (barrel.exploded) return;
  if (game.state !== 'playing') return;

  barrel.exploded = true;
  // Un baril detruit ne se reconstitue pas au retour sur l'etage.
  consumeEntity(barrel.origin);
  disposeObject3D(barrel.mesh);
  // La lueur reste en scene, simplement eteinte : c'est son retrait, et non son
  // extinction, qui couterait une recompilation.
  barrel.glow.intensity = 0;

  playSound('cannon');
  triggerShake(0.04, 0.7);

  spawnParticles(barrel.x, 1.5, barrel.z, 30, CFG.COLORS.ember, 7, 1.2);
  spawnParticles(barrel.x, 0.8, barrel.z, 15, 0xffaa00, 5, 1);
  spawnParticles(barrel.x, 1, barrel.z, 10, 0xff2200, 6, 0.8);
  spawnPuff(barrel.x, 1, barrel.z, {
    radius: 1.5, color: 0xff6622, opacity: 0.7, life: 0.5, vy: 0.3, segments: 10,
  });

  // Degats degressifs avec la distance, sur les automates puis sur le joueur.
  for (const enemy of enemies) {
    if (enemy.state === 'dead') continue;
    const dx = enemy.x - barrel.x;
    const dz = enemy.z - barrel.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist >= CFG.BARREL_BLAST_RADIUS) continue;
    // Le dernier argument exclut le souffle de la precision au tir : aucune
    // balle n'a ete tiree pour ces degats.
    hitEnemy(
      enemy,
      Math.floor(CFG.BARREL_BLAST_DAMAGE * (1 - dist / CFG.BARREL_BLAST_RADIUS)),
      false,
      false,
    );
  }

  // Les touches sont deja parties en poursuite via hitEnemy ; c'est le
  // voisinage indemne, bien au-dela du souffle, qui doit venir voir.
  alertEnemiesToNoise(barrel.x, barrel.z, CFG.BARREL_NOISE_RANGE, 'investigate');

  const pdx = player.x - barrel.x;
  const pdz = player.z - barrel.z;
  const playerDist = Math.sqrt(pdx * pdx + pdz * pdz);
  if (playerDist < CFG.BARREL_PLAYER_RADIUS) {
    damagePlayer(Math.floor(
      CFG.BARREL_PLAYER_DAMAGE * (1 - playerDist / CFG.BARREL_PLAYER_RADIUS),
    ));
  }

  // Propagation en chaine, avec un decalage aleatoire pour l'effet de cascade.
  for (const other of barrels) {
    if (other.exploded) continue;
    const bx = other.x - barrel.x;
    const bz = other.z - barrel.z;
    if (Math.sqrt(bx * bx + bz * bz) >= CFG.BARREL_CHAIN_RADIUS) continue;
    gameTimeout(() => explodeBarrel(other), 100 + Math.random() * 200);
  }
}
