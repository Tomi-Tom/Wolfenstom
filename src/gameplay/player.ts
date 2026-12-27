/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        gameplay/player.ts  */
/*                                                                            */
/*   Deplacement du joueur (marche, sprint, esquive), degats subis et mort.   */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { compterChiffre, donneesMort, rendreFin } from '../arcade/ecranFin';
import { CFG } from '../config/constants';
import { DOM } from '../core/dom';
import { unlockPointer } from '../core/pointer';
import { clearRun } from '../core/runSave';
import { settings } from '../core/settings';
import { playSound } from '../engine/audio/sfx';
import { stopAmbient } from '../engine/audio/ambient';
import {
  clearGameTimeouts, game, input, inputKeys, player, resetArenaState,
} from '../core/state';
import { triggerShake } from '../fx/shake';
import { showDamageDirection } from '../ui/damageIndicators';
import { resetMessages } from '../ui/messages';
import { bestScoreBeforeThisRun, buildRunStats, saveHighScore } from '../ui/runStats';
import { moveWithCollision } from '../world/collision';
import { cleanupWeaponSwap, isSwapping } from './weaponSwap';

/** Cadence des pas, a l'arret de course puis en sprint. */
const FOOTSTEP_INTERVAL = 0.4;
const FOOTSTEP_INTERVAL_SPRINT = 0.28;

/** Vitesse de rotation au clavier, en radians par seconde. */
const KEYBOARD_TURN_SPEED = 2.4;

let footstepTimer = 0;

/** Remet a zero les compteurs transitoires du deplacement. */
export function resetPlayerTransients(): void {
  footstepTimer = 0;
  // Les voiles de degats sont pilotes en opacite : sans remise a plat, celui
  // de la mort restait affiche et teintait l'ecran titre pendant tout le menu.
  damageFlashTimer = 0;
  DOM.damageFlash.style.opacity = '0';
  DOM.lowHealth.style.opacity = '0';
  player.dashTimer = 0;
  player.dashCooldown = 0;
  player.dashDirX = 0;
  player.dashDirZ = 0;
  player.sprinting = false;
  player.bobActive = false;
  player.shootTimer = 0;
  player.canShoot = true;
}

/**
 * Applique les entrees de deplacement pour une image : direction, sprint,
 * esquive et balancement de la marche.
 */
export function updatePlayerMovement(dt: number): void {
  // Repli quand le verrouillage du pointeur est refuse : sans cela le joueur
  // avancerait sans jamais pouvoir viser.
  if (inputKeys.ArrowLeft) player.angle -= KEYBOARD_TURN_SPEED * dt;
  if (inputKeys.ArrowRight) player.angle += KEYBOARD_TURN_SPEED * dt;

  const forwardX = Math.sin(player.angle);
  const forwardZ = -Math.cos(player.angle);
  const rightX = Math.cos(player.angle);
  const rightZ = Math.sin(player.angle);

  let moveX = 0;
  let moveZ = 0;
  if (inputKeys.KeyW) { moveX += forwardX; moveZ += forwardZ; }
  if (inputKeys.KeyS) { moveX -= forwardX; moveZ -= forwardZ; }
  if (inputKeys.KeyA) { moveX -= rightX; moveZ -= rightZ; }
  if (inputKeys.KeyD) { moveX += rightX; moveZ += rightZ; }
  // Le manche du telephone donne une direction fine ; la somme est normalisee
  // plus bas comme celle du clavier, donc personne ne va plus vite au pouce.
  moveX += forwardX * input.mancheAvant + rightX * input.mancheDroite;
  moveZ += forwardZ * input.mancheAvant + rightZ * input.mancheDroite;

  const moving = moveX !== 0 || moveZ !== 0;

  /* -- Sprint et endurance -- */
  const wantsSprint = Boolean(inputKeys.ShiftLeft || inputKeys.ShiftRight);
  player.sprinting = moving && wantsSprint && player.stamina > 0;
  const staminaMax = CFG.STAMINA_MAX * game.staminaMult;
  if (player.sprinting) {
    player.stamina = Math.max(0, player.stamina - CFG.SPRINT_DRAIN * dt);
  } else {
    // On recupere plus vite a l'arret qu'en marchant.
    const regen = moving ? CFG.STAMINA_REGEN_MOVING : CFG.STAMINA_REGEN_IDLE;
    player.stamina = Math.min(staminaMax, player.stamina + regen * dt);
  }
  if (player.stamina <= 0) player.sprinting = false;

  /* -- Esquive -- */
  player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  if (inputKeys.Space && player.dashCooldown <= 0
    && player.stamina >= CFG.DASH_STAMINA_COST && moving) {
    const length = Math.sqrt(moveX * moveX + moveZ * moveZ);
    player.dashDirX = moveX / length;
    player.dashDirZ = moveZ / length;
    player.dashTimer = CFG.DASH_DURATION;
    player.dashCooldown = CFG.DASH_COOLDOWN * game.dashCdMult;
    player.stamina -= CFG.DASH_STAMINA_COST;
    triggerShake(0.006, 0.15);
    playSound('footstep');
  }
  if (player.dashTimer > 0) {
    player.dashTimer -= dt;
    const step = CFG.DASH_SPEED * dt;
    const moved = moveWithCollision(
      player.x, player.z, player.dashDirX * step, player.dashDirZ * step,
    );
    player.x = moved.x;
    player.z = moved.z;
  }

  /* -- Marche -- */
  if (moving) {
    const length = Math.sqrt(moveX * moveX + moveZ * moveZ);
    moveX /= length;
    moveZ /= length;
    const speed = CFG.MOVE_SPEED * (player.sprinting ? CFG.SPRINT_MULT : 1) * dt;
    const moved = moveWithCollision(player.x, player.z, moveX * speed, moveZ * speed);
    player.x = moved.x;
    player.z = moved.z;

    player.bobPhase += dt * (player.sprinting ? 15 : 10);
    player.bobActive = true;

    footstepTimer -= dt;
    if (footstepTimer <= 0) {
      playSound('footstep');
      footstepTimer = player.sprinting ? FOOTSTEP_INTERVAL_SPRINT : FOOTSTEP_INTERVAL;
    }
  } else {
    player.bobActive = false;
  }
}

/* ---------- Degats et mort ---------- */

/** Duree du voile rouge affiche quand le joueur encaisse. */
const DAMAGE_FLASH_MS = 100;

let damageFlashTimer = 0;

/**
 * Inflige des degats au joueur.
 *
 * Les chaines d'explosions se declenchent sur une horloge independante de
 * l'etat du jeu : sans ce garde, un baril pourrait blesser le joueur sur
 * l'ecran de mort ou pendant une pause, voire relancer sa mort.
 */
export function damagePlayer(amount: number, fromX?: number, fromZ?: number): void {
  if (game.state !== 'playing') return;
  // L'esquive rend brievement invulnerable.
  if (player.dashTimer > 0) return;

  player.health -= amount;
  playSound('hit');
  DOM.damageFlash.style.opacity = '0.3';
  damageFlashTimer = DAMAGE_FLASH_MS / 1000;

  if (fromX !== undefined && fromZ !== undefined) {
    showDamageDirection(fromX, fromZ);
    // La direction existait deja, sous forme de vignette ; la camera
    // l'ignorait et tremblait pareil d'ou que vienne le coup.
    const angle = Math.atan2(fromX - player.x, -(fromZ - player.z));
    triggerShake(0.012, 0.25, angle);
  }

  if (player.health <= 0) {
    player.health = 0;
    playerDeath();
  }
}

/** Fait retomber le voile rouge sans dependre d'une minuterie externe. */
export function updateDamageFlash(dt: number): void {
  if (damageFlashTimer <= 0) return;
  damageFlashTimer -= dt;
  if (damageFlashTimer <= 0) DOM.damageFlash.style.opacity = '0';
}

/**
 * Place la descente a cote de la meilleure enregistree.
 *
 * Le jeu gardait un classement, mais enterre derriere un bouton de l'ecran
 * titre — c'est-a-dire nulle part, puisque c'est ici, juste apres avoir
 * perdu, qu'un score veut dire quelque chose.
 */
function comparerAuRecord(previousBest: number | null): void {
  DOM.deathCompare.classList.remove('is-record');
  if (previousBest === null) {
    DOM.deathCompare.textContent = 'Première descente enregistrée.';
    return;
  }
  if (game.score > previousBest) {
    DOM.deathCompare.textContent =
      `Nouveau record : +${game.score - previousBest} sur votre meilleure descente.`;
    DOM.deathCompare.classList.add('is-record');
  } else {
    DOM.deathCompare.textContent =
      `${previousBest - game.score} points sous votre meilleure descente (${previousBest}).`;
  }

  // La barre dit d'un coup d'oeil ce que la phrase dit en toutes lettres :
  // la part de la meilleure descente que celle-ci a atteinte.
  const ratio = Math.max(0, Math.min(1, game.score / Math.max(previousBest, game.score, 1)));
  const barre = document.createElement('div');
  barre.className = 'death-compare-bar';
  const remplissage = document.createElement('div');
  remplissage.className = 'death-compare-fill';
  remplissage.style.width = `${(ratio * 100).toFixed(0)}%`;
  barre.append(remplissage);
  DOM.deathCompare.append(barre);
}

/** Fin de partie : bascule sur l'ecran de mort et fige tout ce qui tourne. */
export function playerDeath(): void {
  if (game.state === 'dead') return;
  game.state = 'dead';

  document.body.classList.remove('in-game');
  unlockPointer();
  DOM.hud.style.display = 'none';
  // Le bandeau de message survivrait sinon au-dessus de l'ecran de mort.
  resetMessages();

  // Si le joueur meurt pendant l'ecran d'echange d'arme, cet ecran resterait
  // au-dessus de l'ecran de mort et un clic pourrait relancer la partie.
  if (isSwapping()) cleanupWeaponSwap();

  clearRun();

  // Lu avant saveHighScore() en fin de fonction : apres, la descente qu'on
  // vient de perdre serait deja dans la liste et se comparerait a elle-meme.
  const previousBest = bestScoreBeforeThisRun();

  DOM.death.style.display = 'flex';
  rendreFin(
    { chiffre: DOM.deathChiffre, lignes: DOM.deathStats, annonce: DOM.deathAnnonce },
    donneesMort(game.score, game.kills, game.level),
  );
  compterChiffre(DOM.deathChiffre, game.score, !settings.reduceMotion);
  DOM.deathRunStats.innerHTML = buildRunStats();
  comparerAuRecord(previousBest);

  // Le niveau en cours doit etre comptabilise avant d'enregistrer le score.
  game.totalKills += game.kills;
  game.totalTimer += game.timer;

  stopAmbient();
  resetArenaState();
  // Annule les vagues d'arene et chaines d'explosions encore en vol : elles
  // feraient apparaitre des ennemis fantomes sur l'ecran de mort.
  clearGameTimeouts();
  saveHighScore();
}
