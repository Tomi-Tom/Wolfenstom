/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       gameplay/enemies.ts  */
/*                                                                            */
/*   Automates ennemis : construction du modele, apparition, intelligence     */
/*   (patrouille, poursuite, attaque) et resolution des degats.               */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { ENEMY_TYPES, type EnemyArchetype, type EnemyWeapon } from '../config/enemies';
import { playSound } from '../engine/audio/sfx';
import { camera, scene } from '../core/renderer';
import { enemies, game, player, world } from '../core/state';
import { disposeObject3D, shortestAngle } from '../core/utils';
import type { Enemy } from '../core/types';
import { spawnDamageNumber } from '../fx/damageNumbers';
import { spawnDeathEffect, spawnImpactSparks, spawnParticles } from '../fx/particles';
import { triggerShake } from '../fx/shake';
import { showHitMarker } from '../ui/hud';
import { addKillFeedEntry } from '../ui/killFeed';
import { showMessage } from '../ui/messages';
import { isWalkable, raycast } from '../world/collision';
import { addKillScore } from './combo';
import { damagePlayer } from './player';

/* ---------- Construction du modele ---------- */

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });

/** Arme tenue en main, montee sur l'epaule droite de l'automate. */
function buildWeaponArm(weapon: EnemyWeapon): THREE.Group {
  const arm = new THREE.Group();

  if (weapon === 'club') {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), lambert(CFG.COLORS.brass),
    );
    pipe.rotation.x = Math.PI / 4;
    arm.add(pipe);
  } else if (weapon === 'repeater') {
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.4), lambert(CFG.COLORS.brass));
    barrel.position.z = 0.15;
    arm.add(barrel);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.2), lambert(0x2a1a08));
    stock.position.z = -0.05;
    arm.add(stock);
  } else {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.025, 0.7, 6), lambert(0x808090),
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.25;
    arm.add(barrel);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.25), lambert(0x1a1208));
    stock.position.z = -0.1;
    arm.add(stock);
    const scope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.12, 6), lambert(CFG.COLORS.copper),
    );
    scope.position.set(0, 0.05, 0.2);
    arm.add(scope);
  }

  arm.position.set(0.45, 0.7, 0.2);
  return arm;
}

/** Assemble la silhouette d'un automate a partir de son archetype. */
function createEnemyMesh(type: EnemyArchetype): THREE.Group {
  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.6), lambert(type.color));
  body.position.y = 0.9;
  group.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), lambert(type.color));
  head.position.y = type.headOffsetY;
  group.add(head);

  // L'oeil est en materiau non eclaire : il rougeoie sans coûter de lumiere.
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 6, 6),
    new THREE.MeshBasicMaterial({ color: type.eyeColor }),
  );
  eye.position.set(0, type.headOffsetY, 0.26);
  group.add(eye);

  if (type.parts.includes('hat')) {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.4, 8), lambert(0x1a1a1a));
    crown.position.y = 2.3;
    group.add(crown);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 8), lambert(0x1a1a1a));
    brim.position.y = 2.1;
    group.add(brim);
  }

  if (type.parts.includes('cloak')) {
    const cloak = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 1.8, 6),
      new THREE.MeshLambertMaterial({ color: 0x303035, transparent: true, opacity: 0.7 }),
    );
    cloak.position.y = 0.9;
    group.add(cloak);
  }

  for (const offset of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.5, 0.25), lambert(0x1a1208));
    leg.position.set(offset, 0.25, 0);
    group.add(leg);
  }

  group.add(buildWeaponArm(type.weapon));
  group.scale.setScalar(type.scale);
  return group;
}

/** Barre de vie flottante, masquee tant que l'automate n'est pas touche. */
function createHealthBar(): { group: THREE.Group; fill: THREE.Mesh } {
  const group = new THREE.Group();
  const background = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 0.1), new THREE.MeshBasicMaterial({ color: 0x1a1208 }),
  );
  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 0.1), new THREE.MeshBasicMaterial({ color: 0xff3300 }),
  );
  fill.position.z = 0.001;
  group.add(background);
  group.add(fill);
  group.position.y = 2.6;
  group.visible = false;
  return { group, fill };
}

/* ---------- Apparition ---------- */

/** Fait apparaitre un automate a une position monde. */
export function spawnEnemy(subtype: number, x: number, z: number): void {
  const type = ENEMY_TYPES[subtype];
  if (!type) {
    console.error(`[Wolfenstom3D] Type d'ennemi inconnu : ${subtype}`);
    return;
  }

  const mesh = createEnemyMesh(type);
  mesh.position.set(x, 0, z);
  scene.add(mesh);

  const healthBar = createHealthBar();
  mesh.add(healthBar.group);

  // Les automates gagnent en resistance et en puissance a mesure qu'on descend.
  const scale = 1 + game.level * CFG.ENEMY_LEVEL_SCALE;
  const health = Math.ceil(type.health * scale);

  enemies.push({
    mesh,
    subtype,
    x,
    z,
    health,
    maxHealth: health,
    speed: type.speed,
    damage: Math.ceil(type.damage * scale),
    attackRate: type.attackRate,
    attackTimer: 0,
    state: 'patrol',
    patrolAngle: Math.random() * Math.PI * 2,
    patrolTimer: 0,
    alertTimer: 0,
    deathTimer: 0,
    hitTimer: 0,
    // Fige a l'apparition : evite de relire l'archetype a chaque lancer de rayon.
    headY: type.headOffsetY * type.scale,
    hbGroup: healthBar.group,
    hbFill: healthBar.fill,
    hbShowTimer: 0,
    stepTimer: 0,
    lastHitWasHeadshot: false,
    disposed: false,
  });
}

/* ---------- Degats ---------- */

/** Colore brievement l'automate touche : blanc au corps, rouge a la tete. */
function flashEnemy(enemy: Enemy, color: number, intensity: number): void {
  enemy.mesh.traverse((child) => {
    const mesh = child as THREE.Mesh;
    const material = mesh.material as THREE.MeshLambertMaterial | undefined;
    if (mesh.isMesh && material?.emissive) {
      material.emissive.set(color);
      material.emissiveIntensity = intensity;
    }
  });
}

function refreshHealthBar(enemy: Enemy): void {
  const pct = Math.max(0, enemy.health / enemy.maxHealth);
  enemy.hbGroup.visible = true;
  enemy.hbShowTimer = 3;
  enemy.hbFill.scale.x = pct;
  enemy.hbFill.position.x = -(1 - pct) * 0.5;
  const color = pct > 0.5 ? CFG.COLORS.brass : pct > 0.25 ? 0xff8800 : 0xff2200;
  (enemy.hbFill.material as THREE.MeshBasicMaterial).color.set(color);
}

/** Applique des degats a un automate et declenche tous les retours associes. */
export function hitEnemy(enemy: Enemy, damage: number, headshot = false): void {
  if (enemy.state === 'dead') return;

  const finalDamage = headshot ? Math.floor(damage * CFG.HEADSHOT_MULT) : damage;
  enemy.health -= finalDamage;
  enemy.lastHitWasHeadshot = headshot;
  game.totalHits++;
  if (headshot) game.totalHeadshots++;

  // Se faire toucher revele toujours la position du joueur.
  enemy.state = 'chase';
  enemy.alertTimer = 5;
  enemy.hitTimer = headshot ? 0.25 : 0.15;

  flashEnemy(enemy, headshot ? 0xff2200 : 0xffffff, headshot ? 4 : 2);

  // Recul, uniquement si la case de destination est libre.
  const kx = enemy.x - player.x;
  const kz = enemy.z - player.z;
  const distance = Math.sqrt(kx * kx + kz * kz) || 1;
  const force = headshot ? CFG.KNOCKBACK_HEAD : CFG.KNOCKBACK_BODY;
  const nx = enemy.x + (kx / distance) * force;
  const nz = enemy.z + (kz / distance) * force;
  if (isWalkable(nx, nz)) {
    enemy.x = nx;
    enemy.z = nz;
  }

  refreshHealthBar(enemy);
  spawnDamageNumber(enemy.x, headshot ? 3 : 2.5, enemy.z, finalDamage, headshot);

  if (headshot) {
    spawnParticles(enemy.x, 2, enemy.z, 15, 0xff2200, 5, 0.8);
    spawnParticles(enemy.x, 2, enemy.z, 8, CFG.COLORS.burnished, 4, 0.6);
    playSound('headshot');
    showMessage('HEADSHOT');
  }
  spawnImpactSparks(enemy.x, headshot ? 1.8 : 1, enemy.z);
  showHitMarker(headshot);

  if (enemy.health <= 0) killEnemy(enemy);
}

/** Met un automate hors service et attribue les points. */
export function killEnemy(enemy: Enemy): void {
  enemy.state = 'dead';
  enemy.deathTimer = 1.5;
  enemy.hbGroup.visible = false;

  const type = ENEMY_TYPES[enemy.subtype];
  const points = addKillScore(type.score);
  game.kills++;

  playSound('enemy_death');
  spawnDeathEffect(enemy.x, enemy.z);
  triggerShake(0.01, 0.35);
  addKillFeedEntry(
    `${enemy.lastHitWasHeadshot ? 'HEADSHOT ' : ''}${type.name} +${points}`,
    enemy.lastHitWasHeadshot,
  );
}

/* ---------- Intelligence ---------- */

/** Vitesse de rotation selon l'etat : plus vif une fois le joueur repere. */
const TURN_SPEED: Record<string, number> = { patrol: 2.5, chase: 5, attack: 7 };

/** Anime l'effondrement d'un automate detruit et libere ses ressources. */
function updateDeadEnemy(enemy: Enemy, dt: number): boolean {
  enemy.deathTimer -= dt;
  const progress = 1.5 - enemy.deathTimer;
  enemy.mesh.position.y = Math.min(0, -progress * 1.5);
  enemy.mesh.rotation.x = progress * 0.5;

  if (enemy.deathTimer <= 0 && !enemy.disposed) {
    enemy.disposed = true;
    // Chaque automate possede ses propres geometries et materiaux : rien de
    // partage, la liberation est donc sans risque.
    disposeObject3D(enemy.mesh);
    return true;
  }
  return false;
}

function updateAliveEnemy(enemy: Enemy, dt: number): void {
  const dx = player.x - enemy.x;
  const dz = player.z - enemy.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  const angleToPlayer = Math.atan2(dx, -dz);

  // Orientation progressive vers la cible du moment.
  const target = enemy.state === 'patrol' ? enemy.patrolAngle : angleToPlayer;
  const turn = TURN_SPEED[enemy.state] ?? 2.5;
  enemy.mesh.rotation.y += shortestAngle(target - enemy.mesh.rotation.y) * Math.min(1, turn * dt);

  // Detection : la ligne de vue doit etre totalement degagee, un allie
  // interpose suffit a masquer le joueur.
  if (enemy.state === 'patrol' && dist < CFG.ENEMY_SIGHT_RANGE) {
    if (!raycast(enemy.x, enemy.z, angleToPlayer, dist, enemy)) {
      enemy.state = 'chase';
      enemy.alertTimer = 5;
      playSound('enemy_alert');
    }
  }

  if (enemy.alertTimer > 0) {
    enemy.alertTimer -= dt;
    if (enemy.alertTimer <= 0 && dist > CFG.ENEMY_SIGHT_RANGE) enemy.state = 'patrol';
  }

  if (enemy.state === 'patrol') {
    enemy.patrolTimer -= dt;
    if (enemy.patrolTimer <= 0) {
      enemy.patrolAngle = Math.random() * Math.PI * 2;
      enemy.patrolTimer = 2 + Math.random() * 3;
    }
    const mx = Math.sin(enemy.patrolAngle) * enemy.speed * 0.3 * dt;
    const mz = -Math.cos(enemy.patrolAngle) * enemy.speed * 0.3 * dt;
    if (isWalkable(enemy.x + mx, enemy.z + mz)) {
      enemy.x += mx;
      enemy.z += mz;
    } else {
      // Demi-tour contre un mur.
      enemy.patrolAngle += Math.PI;
    }
  } else if (enemy.state === 'chase') {
    // Se rapproche sans venir coller le joueur.
    if (dist < CFG.ENEMY_ATTACK_RANGE && dist > 2) {
      const speed = enemy.speed * dt;
      const nx = enemy.x + (dx / dist) * speed;
      const nz = enemy.z + (dz / dist) * speed;
      if (isWalkable(nx, nz)) {
        enemy.x = nx;
        enemy.z = nz;
      }
    }
    if (dist < CFG.ENEMY_ATTACK_RANGE) enemy.state = 'attack';
  } else if (enemy.state === 'attack') {
    // Deplacement lateral pour rester une cible mouvante.
    const strafe = angleToPlayer + Math.PI / 2 * Math.sin(world.frameNow * 0.002);
    const sx = Math.sin(strafe) * enemy.speed * 0.5 * dt;
    const sz = -Math.cos(strafe) * enemy.speed * 0.5 * dt;
    if (isWalkable(enemy.x + sx, enemy.z + sz)) {
      enemy.x += sx;
      enemy.z += sz;
    }

    enemy.attackTimer -= dt;
    if (enemy.attackTimer <= 0) {
      enemy.attackTimer = enemy.attackRate;
      const hit = raycast(enemy.x, enemy.z, angleToPlayer, dist + 1, enemy);
      // Ne tire que si la voie est libre, ou si le seul obstacle se trouve
      // derriere le joueur : un allie interpose bloque le tir.
      if (!hit || hit.dist >= dist - 0.5) {
        playSound('enemy_shoot');
        damagePlayer(enemy.damage, enemy.x, enemy.z);
      }
    }

    if (dist > CFG.ENEMY_ATTACK_RANGE * 1.5) enemy.state = 'chase';
  }

  enemy.mesh.position.x = enemy.x;
  enemy.mesh.position.z = enemy.z;

  // Bruits de pas, espaces et limites au voisinage du joueur.
  if (enemy.state === 'chase' || enemy.state === 'patrol') {
    enemy.stepTimer -= dt;
    if (enemy.stepTimer <= 0) {
      enemy.stepTimer = enemy.state === 'chase' ? 0.5 : 0.8;
      if (dist < 15) playSound('enemy_step');
    }
  }

  // Retour a la normale apres un flash de degats.
  if (enemy.hitTimer > 0) {
    enemy.hitTimer -= dt;
    if (enemy.hitTimer <= 0) flashEnemy(enemy, 0x000000, 0);
  }

  // La barre de vie fait toujours face a la camera, puis s'efface.
  if (enemy.hbShowTimer > 0) {
    enemy.hbShowTimer -= dt;
    enemy.hbGroup.lookAt(camera.position);
    if (enemy.hbShowTimer <= 0) enemy.hbGroup.visible = false;
  }
}

export function updateEnemies(dt: number): void {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const enemy = enemies[i];
    if (enemy.state === 'dead') {
      // Une fois l'epave liberee, on la retire du tableau : la garder faisait
      // grossir indefiniment le cout des tests de tir et de proximite.
      if (updateDeadEnemy(enemy, dt)) enemies.splice(i, 1);
      continue;
    }
    updateAliveEnemy(enemy, dt);
  }
}
