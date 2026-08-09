/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                      weapons/shooting.ts   */
/*                                                                            */
/*   Resolution du tir : cadence, dispersion, mode de tir et consequences     */
/*   sur ce qui est touche.                                                   */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG, WEAPONS } from '../config/constants';
import { playSound } from '../engine/audio/sfx';
import { enemies, game, input, player } from '../core/state';
import { flashMuzzleLight, spawnImpactDecal } from '../fx/decals';
import { spawnImpactSparks } from '../fx/particles';
import { explodeBarrel } from '../gameplay/barrels';
import { hitEnemy } from '../gameplay/enemies';
import { spawnProjectile } from '../gameplay/projectiles';
import { raycast } from '../world/collision';
import { playFireAnimation } from './viewmodel';

/** Duree pendant laquelle un ennemi alerte par un tir poursuit le joueur. */
const SHOT_ALERT_DURATION = 8;

/** Alerte les automates alentour : un coup de feu ne passe pas inapercu. */
function alertNearbyEnemies(): void {
  const rangeSq = CFG.SHOT_ALERT_RANGE * CFG.SHOT_ALERT_RANGE;
  for (const enemy of enemies) {
    if (enemy.state === 'dead') continue;
    const dx = enemy.x - player.x;
    const dz = enemy.z - player.z;
    if (dx * dx + dz * dz >= rangeSq) continue;
    enemy.state = 'chase';
    enemy.alertTimer = SHOT_ALERT_DURATION;
  }
}

/** Tire avec l'arme en main, si la cadence et les munitions le permettent. */
export function shoot(): void {
  const weapon = WEAPONS[player.currentWeapon];
  if (player.shootTimer > 0) return;
  if (player.ammo[player.currentWeapon] <= 0) return;

  player.ammo[player.currentWeapon] -= weapon.ammoUse;
  player.shootTimer = weapon.fireRate;
  game.totalShots++;

  playFireAnimation();
  flashMuzzleLight();
  playSound(weapon.sound);

  const angle = player.angle + (Math.random() - 0.5) * weapon.spread;

  if (weapon.type === 'hitscan') {
    const hit = raycast(player.x, player.z, angle, weapon.range);
    if (hit) {
      if (hit.type === 'enemy') {
        hitEnemy(hit.enemy, weapon.damage, hit.headshot);
      } else if (hit.type === 'barrel') {
        hit.barrel.health -= weapon.damage;
        spawnImpactSparks(hit.barrel.x, 0.8, hit.barrel.z);
        if (hit.barrel.health <= 0) explodeBarrel(hit.barrel);
      } else {
        spawnImpactSparks(hit.x, 1, hit.z);
        spawnImpactDecal(hit.x, 1, hit.z);
      }
    }
  } else {
    spawnProjectile(player.x, player.z, angle, weapon);
  }

  alertNearbyEnemies();
}

/**
 * Gere la detente pour une image. Les armes automatiques tirent en rafale ;
 * les autres exigent un nouvel appui a chaque coup.
 */
export function updateTrigger(dt: number): void {
  player.shootTimer -= dt;

  if (input.mouseDown) {
    const weapon = WEAPONS[player.currentWeapon];
    if (weapon.auto || player.canShoot) {
      shoot();
      if (!weapon.auto) player.canShoot = false;
    }
  } else {
    player.canShoot = true;
  }
}
