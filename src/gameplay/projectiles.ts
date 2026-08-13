/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                   gameplay/projectiles.ts  */
/*                                                                            */
/*   Projectiles lents : les armes a energie tirent une bille lumineuse qui   */
/*   traverse la salle et explose au premier contact.                         */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { playSound } from '../engine/audio/sfx';
import { scene } from '../core/renderer';
import { barrels, enemies, projectiles } from '../core/state';
import { disposeObject3D } from '../core/utils';
import type { Projectile, WeaponDef } from '../core/types';
import { spawnImpactSparks } from '../fx/particles';
import { isWalkable } from '../world/collision';
import { explodeBarrel } from './barrels';
import { hitEnemy } from './enemies';

/** Vitesse de deplacement d'un projectile, en unites par seconde. */
const PROJECTILE_SPEED = 15;

/** Duree de vie maximale avant dissipation, en secondes. */
const PROJECTILE_LIFE = 3;

/** Rayon de collision au carre entre un projectile et un automate. */
const HIT_RADIUS_SQ = 1;

/**
 * Lueur partagee par les projectiles en vol.
 *
 * Une lumiere par bille aurait fait varier le nombre de lumieres de la scene a
 * chaque tir, et le moteur recompile alors tous ses programmes : mesure prise
 * au niveau 13, six programmes de plus et 88 ms de gel — cinq images perdues a
 * chaque coup de canon. Une seule lumiere, creee avec le niveau et posee sur la
 * bille la plus recente, donne le meme effet a cout constant.
 */
let orbLight: THREE.PointLight | null = null;

/** Intensite de la lueur quand au moins un projectile est en vol. */
const ORB_INTENSITY = 100;

/** Cree la lueur des projectiles, eteinte, au moment de construire le niveau. */
export function initProjectileLight(): void {
  orbLight = new THREE.PointLight(CFG.COLORS.ember, 0, 10);
  scene.add(orbLight);
}

/** La lumiere appartient a la scene : clearLevel l'emporte avec le reste. */
export function forgetProjectileLight(): void {
  orbLight = null;
}

/**
 * Tire un projectile. Les degats viennent de l'arme passee en parametre :
 * les lire sur une arme codee en dur donnerait la meme puissance a toutes les
 * armes a projectile.
 */
export function spawnProjectile(x: number, z: number, angle: number, weapon: WeaponDef): void {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 8, 8),
    new THREE.MeshBasicMaterial({ color: CFG.COLORS.ember }),
  );
  mesh.position.set(x, CFG.PLAYER_HEIGHT, z);
  scene.add(mesh);

  projectiles.push({
    mesh,
    x,
    z,
    dx: Math.sin(angle) * PROJECTILE_SPEED,
    dz: -Math.cos(angle) * PROJECTILE_SPEED,
    life: PROJECTILE_LIFE,
    damage: weapon.damage,
  });
}

export function disposeProjectile(projectile: Projectile): void {
  disposeObject3D(projectile.mesh);
}

export function updateProjectiles(dt: number): void {
  // La lueur suit la derniere bille tiree, et s'eteint quand le ciel est vide.
  if (orbLight) {
    const last = projectiles[projectiles.length - 1];
    orbLight.intensity = last ? ORB_INTENSITY : 0;
    if (last) orbLight.position.set(last.x, CFG.PLAYER_HEIGHT, last.z);
  }

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.x += p.dx * dt;
    p.z += p.dz * dt;
    p.mesh.position.x = p.x;
    p.mesh.position.z = p.z;

    if (!isWalkable(p.x, p.z)) {
      spawnImpactSparks(p.x, CFG.PLAYER_HEIGHT, p.z);
      playSound('hit');
      disposeProjectile(p);
      projectiles.splice(i, 1);
      continue;
    }

    // Un baril arrete un tir instantane : il doit aussi arreter une bille, sans
    // quoi le canon traverse le seul objet explosif de la salle.
    let hit = false;
    for (const barrel of barrels) {
      if (barrel.exploded) continue;
      const bx = barrel.x - p.x;
      const bz = barrel.z - p.z;
      if (bx * bx + bz * bz >= HIT_RADIUS_SQ) continue;
      barrel.health -= p.damage;
      if (barrel.health <= 0) explodeBarrel(barrel);
      disposeProjectile(p);
      projectiles.splice(i, 1);
      hit = true;
      break;
    }
    if (hit) continue;

    for (const enemy of enemies) {
      if (enemy.state === 'dead') continue;
      const dx = enemy.x - p.x;
      const dz = enemy.z - p.z;
      if (dx * dx + dz * dz >= HIT_RADIUS_SQ) continue;
      hitEnemy(enemy, p.damage);
      disposeProjectile(p);
      projectiles.splice(i, 1);
      hit = true;
      break;
    }
    if (hit) continue;

    if (p.life <= 0) {
      disposeProjectile(p);
      projectiles.splice(i, 1);
    }
  }
}
