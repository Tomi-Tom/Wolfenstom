/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       gameplay/enemies.ts  */
/*                                                                            */
/*   Automates ennemis : construction du modele, apparition, intelligence     */
/*   (patrouille, recherche, poursuite, attaque) et resolution des degats.    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { ENEMY_TYPES, type EnemyArchetype, type EnemyWeapon } from '../config/enemies';
import { playSound } from '../engine/audio/sfx';
import { camera, scene } from '../core/renderer';
import { angleTo, facingToRotationY, shortestAngle } from '../core/angles';
import { enemies, game, player, world } from '../core/state';
import { disposeObject3D } from '../core/utils';
import type { Enemy } from '../core/types';
import { spawnDamageNumber } from '../fx/damageNumbers';
import { spawnDeathEffect, spawnImpactSparks, spawnParticles } from '../fx/particles';
import { triggerShake } from '../fx/shake';
import { showHitMarker } from '../ui/hud';
import { addKillFeedEntry } from '../ui/killFeed';
import { showMessage } from '../ui/messages';
import { isWalkable, raycast } from '../world/collision';
import { addKillScore } from './combo';
import { hearsNoise, perceives } from './perception';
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
function createEnemyMesh(type: EnemyArchetype): {
  group: THREE.Group; eyeMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.6), lambert(type.color));
  body.position.y = 0.9;
  group.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), lambert(type.color));
  head.position.y = type.headOffsetY;
  group.add(head);

  // L'oeil est en materiau non eclaire : il rougeoie sans coûter de lumiere.
  // Ne pas le passer en Lambert : sans `.emissive`, il echappe au flash de
  // degats et reste donc lisible comme temoin d'etat.
  const eyeMat = new THREE.MeshBasicMaterial({ color: type.eyeColor });
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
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
  return { group, eyeMat };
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

/**
 * Fait apparaitre un automate a une position monde. `alerted` le lance deja
 * engage : c'est ce dont les arenes ont besoin, un combat annonce n'a pas a
 * laisser une vague repartir en patrouille hors de la salle.
 */
export function spawnEnemy(subtype: number, x: number, z: number, alerted = false): void {
  const type = ENEMY_TYPES[subtype];
  if (!type) {
    console.error(`[Wolfenstom3D] Type d'ennemi inconnu : ${subtype}`);
    return;
  }

  const { group: mesh, eyeMat } = createEnemyMesh(type);
  mesh.position.set(x, 0, z);
  const facing = Math.random() * Math.PI * 2;
  mesh.rotation.y = facingToRotationY(facing);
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
    state: alerted ? 'chase' : 'patrol',
    facing,
    patrolAngle: facing,
    patrolTimer: 0,
    alertTimer: alerted ? 8 : 0,
    lastKnownX: x,
    lastKnownZ: z,
    investigateTimer: 0,
    deathTimer: 0,
    hitTimer: 0,
    // Fige a l'apparition : evite de relire l'archetype a chaque lancer de rayon.
    headY: type.headOffsetY * type.scale,
    hbGroup: healthBar.group,
    hbFill: healthBar.fill,
    hbShowTimer: 0,
    stepTimer: 0,
    eyeMat,
    eyeBase: new THREE.Color(type.eyeColor),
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

/* ---------- Propagation du bruit ---------- */

/** Reaction attendue d'un automate qui entend : il fouille, ou il charge. */
export type NoiseReaction = 'investigate' | 'chase';

/**
 * Un bruit traverse les murs ; c'est la reaction qui reste mesuree.
 *
 * Aucune occlusion : a 20 unites avec RAY_STEP 0.2 il faudrait cent pas de
 * collision par automate et par tir, pour un resultat physiquement faux.
 * Aucun son non plus — le STEAM REPEATER tire 12,5 fois par seconde et un
 * 'enemy_alert' par automate touche produirait un mur de bruit. Seul celui
 * qui acquiert le joueur du regard crie.
 */
export function alertEnemiesToNoise(
  x: number, z: number, radius: number,
  reaction: NoiseReaction = 'investigate',
  source: Enemy | null = null,
): void {
  for (const enemy of enemies) {
    if (enemy.state === 'dead' || enemy === source) continue;
    if (!hearsNoise(enemy.x - x, enemy.z - z, radius)) continue;

    // Deja engage : le bruit prolonge l'alerte, il ne la retrograde jamais.
    if (enemy.state === 'chase' || enemy.state === 'attack') {
      enemy.alertTimer = Math.max(enemy.alertTimer, 5);
      continue;
    }

    enemy.lastKnownX = x;
    enemy.lastKnownZ = z;
    if (reaction === 'chase') {
      enemy.state = 'chase';
      enemy.alertTimer = 6;
    } else {
      enemy.investigateTimer = CFG.ENEMY_INVESTIGATE_TIME;
      enemy.state = 'investigate';
    }
  }
}

/* ---------- Intelligence ---------- */

/** Vitesse de rotation selon l'etat : plus vif une fois le joueur repere. */
const TURN_SPEED: Record<string, number> = {
  patrol: 2.5, investigate: 3.5, chase: 5, attack: 7,
};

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

/**
 * Angle que l'automate cherche a prendre. En recherche il vise la derniere
 * position connue, jamais le joueur : suivre du regard une cible qu'on ne
 * voit pas reduirait le cone a une decoration.
 */
function desiredFacing(enemy: Enemy, angleToPlayer: number): number {
  if (enemy.state === 'patrol') return enemy.patrolAngle;
  if (enemy.state === 'investigate') {
    return angleTo(enemy.lastKnownX - enemy.x, enemy.lastKnownZ - enemy.z);
  }
  return angleToPlayer;
}

function updateAliveEnemy(enemy: Enemy, dt: number): void {
  const dx = player.x - enemy.x;
  const dz = player.z - enemy.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  const angleToPlayer = angleTo(dx, dz);

  // Orientation progressive vers la cible du moment. Le cap logique mene, le
  // rendu suit : le modele est miroite en Z, poser le cap tel quel sur
  // `rotation.y` ferait regarder l'automate a l'oppose de ce qu'il percoit.
  const target = desiredFacing(enemy, angleToPlayer);
  const turn = TURN_SPEED[enemy.state] ?? 2.5;
  enemy.facing += shortestAngle(target - enemy.facing) * Math.min(1, turn * dt);
  enemy.mesh.rotation.y = facingToRotationY(enemy.facing);

  // Acquisition : cone d'archetype ou reveil a bout portant, mais toujours
  // ligne de vue degagee — a quatre unites un mur peut encore s'interposer,
  // et un allie interpose suffit a masquer le joueur. L'automate qui enquete
  // regarde lui aussi : sans quoi il marcherait jusqu'au bruit sans jamais
  // voir le joueur plante devant lui.
  if (enemy.state === 'patrol' || enemy.state === 'investigate') {
    const type = ENEMY_TYPES[enemy.subtype];
    if (perceives(enemy.facing, angleToPlayer, dist, type.fovDeg, type.sightRange)
      && !raycast(enemy.x, enemy.z, angleToPlayer, dist, enemy)) {
      enemy.state = 'chase';
      enemy.alertTimer = 5;
      enemy.lastKnownX = player.x;
      enemy.lastKnownZ = player.z;
      playSound('enemy_alert');
      // Compensation du cone : le premier a voir fait charger son escouade.
      alertEnemiesToNoise(enemy.x, enemy.z, CFG.ENEMY_SHOUT_RANGE, 'chase', enemy);
    }
  }

  if (enemy.alertTimer > 0) enemy.alertTimer -= dt;

  // Decrochage : l'automate fouille au lieu de rentrer directement en
  // patrouille. Le test vit hors du decompte, sinon il ne se jouerait qu'a
  // l'image exacte ou le chrono passe sous zero — un joueur encore a portee a
  // cet instant precis verrouillerait la poursuite pour le reste du niveau.
  // La remise a zero du chrono suffit a eviter un decrochage a repetition :
  // sans elle, chaque image rejouerait la transition.
  if (enemy.alertTimer <= 0 && (enemy.state === 'chase' || enemy.state === 'attack')
    && dist > CFG.ENEMY_SIGHT_RANGE) {
    enemy.state = 'investigate';
    enemy.investigateTimer = CFG.ENEMY_INVESTIGATE_TIME;
    enemy.alertTimer = 0;
  }

  // Tant qu'il tient le joueur, l'automate sait ou il est.
  if (enemy.state === 'chase' || enemy.state === 'attack') {
    enemy.lastKnownX = player.x;
    enemy.lastKnownZ = player.z;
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
  } else if (enemy.state === 'investigate') {
    // Marche droit vers le bruit : le jeu n'a aucun pathfinding, donc la
    // vraie sortie de l'etat est le chrono. L'arrivee n'est qu'un bonus,
    // sans quoi un automate coince dans un angle de mur y resterait.
    enemy.investigateTimer -= dt;
    const tx = enemy.lastKnownX - enemy.x;
    const tz = enemy.lastKnownZ - enemy.z;
    const d2 = tx * tx + tz * tz;
    const arrived = d2 < 2.25;
    if (!arrived) {
      const step = enemy.speed * 0.6 * dt / Math.sqrt(d2);
      const nx = enemy.x + tx * step;
      const nz = enemy.z + tz * step;
      if (isWalkable(nx, nz)) {
        enemy.x = nx;
        enemy.z = nz;
      }
    }
    if (arrived || enemy.investigateTimer <= 0) {
      enemy.state = 'patrol';
      enemy.patrolAngle = enemy.facing;
      enemy.patrolTimer = 2 + Math.random() * 3;
    }
  } else if (enemy.state === 'chase') {
    // Se rapproche sans venir coller le joueur. Aucun plafond de distance :
    // une vague d'arene apparait deja engagee a l'autre bout de la salle, et
    // le seul seuil qui compte ici est celui du passage a l'attaque.
    if (dist > 2) {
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
        alertEnemiesToNoise(enemy.x, enemy.z, CFG.ENEMY_SHOUT_RANGE, 'investigate', enemy);
      }
    }

    if (dist > CFG.ENEMY_ATTACK_RANGE * 1.5) enemy.state = 'chase';
  }

  enemy.mesh.position.x = enemy.x;
  enemy.mesh.position.z = enemy.z;

  // Bruits de pas, espaces et limites au voisinage du joueur.
  if (enemy.state === 'chase' || enemy.state === 'patrol' || enemy.state === 'investigate') {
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

  // Temoin d'etat par l'oeil : seule l'intensite bouge, la teinte d'archetype
  // reste reconnaissable. L'oeil est monte a l'avant de la tete, donc muet de
  // dos — la minimap porte le signal principal.
  const base = enemy.eyeBase;
  let k = 1;
  if (enemy.state === 'patrol') k = 0.35;
  else if (enemy.state === 'investigate') {
    k = 0.7 * (0.85 + Math.sin(world.frameNow * 0.006) * 0.15);
  }
  enemy.eyeMat.color.setRGB(base.r * k, base.g * k, base.b * k);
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
