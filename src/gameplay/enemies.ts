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
import { ENEMY_TYPES } from '../config/enemies';
import { playSound } from '../engine/audio/sfx';
import { angleTo, shortestAngle } from '../core/angles';
import { consumeEntity, enemies, game, player, world } from '../core/state';
import type { Enemy } from '../core/types';
import { spawnDamageNumber } from '../fx/damageNumbers';
import { spawnDeathEffect, spawnImpactSparks, spawnParticles } from '../fx/particles';
import { triggerShake } from '../fx/shake';
import { showHitMarker } from '../ui/hud';
import { addKillFeedEntry } from '../ui/killFeed';
import { showMessage } from '../ui/messages';
import { isWalkable, lineIsClear, raycast } from '../world/collision';
import { addKillScore } from './combo';
import { syncEnemyBatches } from './enemyBatch';
import { findPath, type PathGrid } from './pathfinding';
import { hearsNoise, perceives } from './perception';
import { damagePlayer } from './player';

/* ---------- Apparition ---------- */

/**
 * Fait apparaitre un automate a une position monde. `alerted` le lance deja
 * engage : c'est ce dont les arenes ont besoin, un combat annonce n'a pas a
 * laisser une vague repartir en patrouille hors de la salle.
 */
export function spawnEnemy(
  subtype: number, x: number, z: number, alerted = false, origin?: number,
): void {
  const type = ENEMY_TYPES[subtype];
  if (!type) {
    console.error(`[Wolfenstom3D] Type d'ennemi inconnu : ${subtype}`);
    return;
  }

  const facing = Math.random() * Math.PI * 2;

  // Les automates gagnent en resistance et en puissance a mesure qu'on descend.
  const scale = 1 + game.level * CFG.ENEMY_LEVEL_SCALE;
  const health = Math.ceil(type.health * scale);

  enemies.push({
    subtype,
    x,
    z,
    y: 0,
    tilt: 0,
    scale: type.scale,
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
    path: [],
    pathStep: 0,
    pathGoal: -1,
    pathTimer: 0,
    deathTimer: 0,
    hitTimer: 0,
    // Fige a l'apparition : evite de relire l'archetype a chaque lancer de rayon.
    headY: type.headOffsetY * type.scale,
    hbShowTimer: 0,
    hbColor: new THREE.Color(CFG.COLORS.brass),
    stepTimer: 0,
    bodyColor: new THREE.Color(type.color),
    eyeColor: new THREE.Color(type.eyeColor),
    eyeBase: new THREE.Color(type.eyeColor),
    flash: new THREE.Color(0x000000),
    lastHitWasHeadshot: false,
    ...(origin === undefined ? {} : { origin }),
  });
}

/* ---------- Degats ---------- */

/**
 * Colore brievement l'automate touche : blanc au corps, rouge a la tete.
 *
 * Le flash voyage dans un attribut d'instance, pas dans le materiau du lot :
 * ecrire `material.emissive` blanchirait tout le bestiaire d'un coup. L'oeil,
 * en materiau non eclaire, y echappe et reste lisible.
 */
function flashEnemy(enemy: Enemy, color: number, intensity: number): void {
  enemy.flash.setHex(color).multiplyScalar(intensity);
}

function refreshHealthBar(enemy: Enemy): void {
  const pct = Math.max(0, enemy.health / enemy.maxHealth);
  enemy.hbShowTimer = 3;
  enemy.hbColor.setHex(pct > 0.5 ? CFG.COLORS.brass : pct > 0.25 ? 0xff8800 : 0xff2200);
}

/**
 * Applique des degats a un automate et declenche tous les retours associes.
 *
 * `counts` dit si le coup entre dans la precision de fin de partie. Une
 * explosion touche tout le monde a la fois sans qu'aucune balle n'ait ete
 * tiree : la compter gonflait le total des touches, jusqu'a afficher une
 * precision superieure a cent pour cent.
 */
export function hitEnemy(
  enemy: Enemy, damage: number, headshot = false, counts = true,
): void {
  if (enemy.state === 'dead') return;

  const finalDamage = headshot ? Math.floor(damage * CFG.HEADSHOT_MULT) : damage;
  enemy.health -= finalDamage;
  enemy.lastHitWasHeadshot = headshot;
  if (counts) game.totalHits++;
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
    showMessage('TIR À LA TÊTE');
  }
  spawnImpactSparks(enemy.x, headshot ? 1.8 : 1, enemy.z);
  showHitMarker(headshot);

  if (enemy.health <= 0) killEnemy(enemy);
}

/** Met un automate hors service et attribue les points. */
export function killEnemy(enemy: Enemy): void {
  enemy.state = 'dead';
  enemy.deathTimer = 1.5;
  enemy.hbShowTimer = 0;
  // L'epave s'effondre : le flash de degats n'a plus lieu d'etre, sans quoi
  // elle tombe en silhouette blanche saturee.
  enemy.hitTimer = 0;
  flashEnemy(enemy, 0x000000, 0);
  // Un automate detruit ne se releve pas parce qu'on a repris l'escalier.
  consumeEntity(enemy.origin);

  const type = ENEMY_TYPES[enemy.subtype];
  const points = addKillScore(type.score);
  game.kills++;

  playSound('enemy_death');
  // Les engrenages qui roulent au sol, par-dessus le cri de la machine.
  playSound('gearsSpill');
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

/* ---------- Deplacement ---------- */

/**
 * Recherches de chemin accordees par image.
 *
 * Un A* coute quelques centaines de cases visitees ; quatre-vingts automates
 * qui en demanderaient un chacun a la meme image feraient tomber la frequence
 * d'affichage. Ceux qui n'ont pas leur tour gardent leur chemin precedent et
 * redemandent a l'image suivante.
 */
const PATH_BUDGET_PER_FRAME = 4;

/** Delai avant de recalculer un chemin dont la destination n'a pas bouge. */
const PATH_REFRESH = 1.2;

let pathBudget = PATH_BUDGET_PER_FRAME;

/** Grille de recherche du niveau courant : la praticabilite du jeu, par case. */
const levelGrid: PathGrid = {
  get width() { return world.currentMap?.width ?? 0; },
  get height() { return world.currentMap?.height ?? 0; },
  walkable: (gx, gy) => {
    const cx = gx * CFG.TILE + CFG.TILE / 2;
    const cz = gy * CFG.TILE + CFG.TILE / 2;
    if (isWalkable(cx, cz)) return true;
    // Le centre est pris, mais un meuble n'occupe qu'un disque au milieu de sa
    // case : elle reste franchissable par les cotes. S'en tenir au centre
    // faisait d'une table un mur — et rendait injoignable un joueur poste
    // dessus, faute de case d'arrivee praticable.
    const quarter = CFG.TILE / 4;
    return isWalkable(cx - quarter, cz) || isWalkable(cx + quarter, cz)
      || isWalkable(cx, cz - quarter) || isWalkable(cx, cz + quarter);
  },
};

/** Centre monde d'une case, sur l'axe des X. */
function cellCenterX(index: number, width: number): number {
  return (index % width) * CFG.TILE + CFG.TILE / 2;
}

/** Centre monde d'une case, sur l'axe des Z. */
function cellCenterZ(index: number, width: number): number {
  return Math.floor(index / width) * CFG.TILE + CFG.TILE / 2;
}

/**
 * Recalcule le chemin d'un automate vers une position monde, si besoin et si
 * le budget de l'image le permet. Un echec laisse le chemin vide : l'automate
 * retombe alors sur sa marche directe, comme avant.
 */
function refreshPath(enemy: Enemy, targetX: number, targetZ: number): void {
  const map = world.currentMap;
  if (!map) return;

  const goalX = Math.floor(targetX / CFG.TILE);
  const goalY = Math.floor(targetZ / CFG.TILE);
  const goal = goalY * map.width + goalX;

  // Un chemin encore valide vers la meme case n'a pas a etre refait ; le
  // budget epuise laisse l'automate suivre l'ancien, et redemander plus tard.
  if (enemy.path.length > 0 && enemy.pathGoal === goal && enemy.pathTimer > 0) return;
  if (pathBudget <= 0) return;
  pathBudget--;

  const path = findPath(
    levelGrid,
    Math.floor(enemy.x / CFG.TILE), Math.floor(enemy.z / CFG.TILE),
    goalX, goalY,
  );
  enemy.path = path ?? [];
  enemy.pathStep = 0;
  enemy.pathGoal = goal;
  // Meme sans chemin, le delai s'applique : une cible enfermee ne doit pas
  // faire relancer une recherche perdue d'avance a chaque image.
  enemy.pathTimer = PATH_REFRESH;
}

/** Position visee par l'automate : le prochain jalon, ou la cible elle-meme. */
function steerTarget(enemy: Enemy, targetX: number, targetZ: number): { x: number; z: number } {
  const map = world.currentMap;
  if (!map || enemy.pathStep >= enemy.path.length) return { x: targetX, z: targetZ };
  const cell = enemy.path[enemy.pathStep];
  return { x: cellCenterX(cell, map.width), z: cellCenterZ(cell, map.width) };
}

/**
 * Deplace un automate d'un pas, en glissant le long des murs.
 *
 * Le joueur glisse depuis toujours (`moveWithCollision`), pas les automates :
 * un pas en diagonale contre un mur les arretait net, et c'est la vraie raison
 * pour laquelle ils restaient accroches aux angles. Un chemin ne suffit pas a
 * les liberer — il faut d'abord qu'ils puissent longer ce qu'ils touchent.
 *
 * Renvoie faux quand aucune des trois tentatives ne passe : l'automate est
 * alors vraiment coince, et c'est le moment de lui chercher un detour.
 */
function stepOrSlide(enemy: Enemy, dx: number, dz: number): boolean {
  if (isWalkable(enemy.x + dx, enemy.z + dz)) {
    enemy.x += dx;
    enemy.z += dz;
    return true;
  }
  if (isWalkable(enemy.x + dx, enemy.z)) {
    enemy.x += dx;
    return true;
  }
  if (isWalkable(enemy.x, enemy.z + dz)) {
    enemy.z += dz;
    return true;
  }
  return false;
}

/**
 * Avance vers une position monde en contournant ce qui gene.
 *
 * Le detour se decide a intervalle fixe, pas a chaque image : c'est la voie
 * libre vers la cible qui tranche, et non l'echec d'un pas. Attendre d'etre
 * bloque ne suffit pas — le glissement fait longer le mur, et l'automate
 * contournerait indefiniment une salle en U sans jamais demander sa route.
 */
function advanceToward(
  enemy: Enemy, dt: number, targetX: number, targetZ: number, speed: number,
): void {
  const map = world.currentMap;

  if (enemy.pathTimer <= 0) {
    if (lineIsClear(enemy.x, enemy.z, targetX, targetZ)) {
      // Rien entre les deux : la marche directe suffit, et elle garde aux
      // automates leur allure droite.
      enemy.path.length = 0;
      enemy.pathStep = 0;
      enemy.pathTimer = PATH_REFRESH;
    } else {
      refreshPath(enemy, targetX, targetZ);
    }
  }

  if (map && enemy.pathStep < enemy.path.length) {
    // Jalon atteint : on passe au suivant, et le chemin epuise rend la main a
    // la marche directe. Le seuil vaut un quart de case : viser le centre au
    // centimetre pres ferait pietiner l'automate a chaque jalon.
    const cell = enemy.path[enemy.pathStep];
    const jx = cellCenterX(cell, map.width) - enemy.x;
    const jz = cellCenterZ(cell, map.width) - enemy.z;
    if (jx * jx + jz * jz < 1) {
      enemy.pathStep++;
      if (enemy.pathStep >= enemy.path.length) enemy.path.length = 0;
    }
  }

  const aim = steerTarget(enemy, targetX, targetZ);
  const dx = aim.x - enemy.x;
  const dz = aim.z - enemy.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  if (dist < 1e-4) return;

  const step = speed * dt;
  if (stepOrSlide(enemy, (dx / dist) * step, (dz / dist) * step)) return;

  // Plus aucune direction ne passe, alors que le detour etait cense mener
  // quelque part : le chemin ne vaut plus rien. On raccourcit le delai sans
  // l'annuler — le remettre a zero relancait une recherche complete a chaque
  // image pour un automate durablement coince.
  enemy.pathTimer = Math.min(enemy.pathTimer, 0.25);
}

/* ---------- Intelligence ---------- */

/** Vitesse de rotation selon l'etat : plus vif une fois le joueur repere. */
const TURN_SPEED: Record<string, number> = {
  patrol: 2.5, investigate: 3.5, chase: 5, attack: 7,
};

/**
 * Anime l'effondrement d'un automate detruit.
 *
 * Rien a liberer a la fin : l'epave n'a jamais eu de maillage a elle, elle
 * n'occupait que des instances dans les lots partages. Il suffit de la retirer
 * du tableau pour que l'image suivante ne la compte plus.
 */
function updateDeadEnemy(enemy: Enemy, dt: number): boolean {
  enemy.deathTimer -= dt;
  const progress = 1.5 - enemy.deathTimer;
  enemy.y = Math.min(0, -progress * 1.5);
  enemy.tilt = progress * 0.5;

  // L'oeil s'eteint en 200 ms, bien avant que le corps ait fini de s'affaisser
  // : c'est ce decalage qui dit qu'on a tue une machine et pas renverse un
  // meuble. Il restait allume pendant toute la chute.
  const eyeK = Math.max(0, 1 - progress / 0.2);
  enemy.eyeColor.setRGB(
    enemy.eyeBase.r * eyeK, enemy.eyeBase.g * eyeK, enemy.eyeBase.b * eyeK,
  );

  return enemy.deathTimer <= 0;
}

/**
 * Angle que l'automate cherche a prendre. En recherche il vise la derniere
 * position connue, jamais le joueur : suivre du regard une cible qu'on ne
 * voit pas reduirait le cone a une decoration.
 */
function desiredFacing(enemy: Enemy, angleToPlayer: number): number {
  if (enemy.state === 'patrol') return enemy.patrolAngle;
  // En contournement, l'automate regarde ou il va : viser la cible a travers
  // un mur lui ferait longer les couloirs de profil, et rendrait le cone de
  // vision illisible pour le joueur.
  if (enemy.pathStep < enemy.path.length) {
    const aim = steerTarget(enemy, enemy.lastKnownX, enemy.lastKnownZ);
    return angleTo(aim.x - enemy.x, aim.z - enemy.z);
  }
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
  if (enemy.pathTimer > 0) enemy.pathTimer -= dt;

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
    // Marche vers le bruit, en contournant ce qui gene. Le chrono reste la
    // sortie de secours : une cible devenue inatteignable — porte refermee,
    // meuble pose entre-temps — ne doit pas retenir l'automate indefiniment.
    enemy.investigateTimer -= dt;
    const tx = enemy.lastKnownX - enemy.x;
    const tz = enemy.lastKnownZ - enemy.z;
    const arrived = tx * tx + tz * tz < 2.25;
    if (!arrived) {
      advanceToward(enemy, dt, enemy.lastKnownX, enemy.lastKnownZ, enemy.speed * 0.6);
    }
    if (arrived || enemy.investigateTimer <= 0) {
      enemy.state = 'patrol';
      enemy.patrolAngle = enemy.facing;
      enemy.patrolTimer = 2 + Math.random() * 3;
      enemy.path.length = 0;
    }
  } else if (enemy.state === 'chase') {
    // Se rapproche sans venir coller le joueur. Aucun plafond de distance :
    // une vague d'arene apparait deja engagee a l'autre bout de la salle, et
    // le seul seuil qui compte ici est celui du passage a l'attaque.
    if (dist > 2) advanceToward(enemy, dt, player.x, player.z, enemy.speed);
    if (dist < CFG.ENEMY_ATTACK_RANGE) {
      enemy.state = 'attack';
      // Au corps a corps, l'automate esquive au lieu de suivre un itineraire :
      // garder l'ancien chemin lui ferait viser un jalon perime pendant tout
      // l'echange, et le cone de vision partirait de travers.
      enemy.path.length = 0;
      enemy.pathStep = 0;
    }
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

  // La barre de vie s'efface d'elle-meme ; son orientation vers la camera est
  // recalculee au moment de composer sa matrice d'instance.
  if (enemy.hbShowTimer > 0) enemy.hbShowTimer -= dt;

  // Temoin d'etat par l'oeil : seule l'intensite bouge, la teinte d'archetype
  // reste reconnaissable. L'oeil est monte a l'avant de la tete, donc muet de
  // dos — la minimap porte le signal principal.
  const base = enemy.eyeBase;
  let k = 1;
  if (enemy.state === 'patrol') k = 0.35;
  else if (enemy.state === 'investigate') {
    k = 0.7 * (0.85 + Math.sin(world.frameNow * 0.006) * 0.15);
  }
  enemy.eyeColor.setRGB(base.r * k, base.g * k, base.b * k);
}

export function updateEnemies(dt: number): void {
  pathBudget = PATH_BUDGET_PER_FRAME;

  for (let i = enemies.length - 1; i >= 0; i--) {
    const enemy = enemies[i];
    if (enemy.state === 'dead') {
      // Une fois l'effondrement joue, on retire l'epave du tableau : la garder
      // faisait grossir indefiniment le cout des tests de tir et de proximite.
      if (updateDeadEnemy(enemy, dt)) enemies.splice(i, 1);
      continue;
    }
    updateAliveEnemy(enemy, dt);
  }

  // Les lots sont remplis une fois tout le monde deplace : une matrice ecrite
  // en cours de route serait celle de l'image precedente pour la moitie du
  // bestiaire.
  syncEnemyBatches();
}
