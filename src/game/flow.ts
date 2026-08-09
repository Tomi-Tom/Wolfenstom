/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                             game/flow.ts   */
/*                                                                            */
/*   Enchainement des etats : menu, briefing, jeu, pause, niveau suivant,     */
/*   recommencer. Chaque frontiere remet a plat les etats transitoires pour   */
/*   qu'aucune esquive en cours, secousse ou touche enfoncee ne survive au    */
/*   changement.                                                              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { getBiome } from '../config/biomes';
import { CFG, ORIG_CFG, ORIG_WEAPONS, WEAPONS } from '../config/constants';
import { DOM, hideAllScreens } from '../core/dom';
import {
  clearGameTimeouts, game, player, resetCombo, resetGame, resetInputState, resetPlayer, world,
} from '../core/state';
import { startAmbient, stopAmbient } from '../engine/audio/ambient';
import { resumeAudio } from '../engine/audio/engine';
import { resetShake } from '../fx/shake';
import { resetArenaState } from '../gameplay/arena';
import { resetPlayerTransients } from '../gameplay/player';
import { fadeTransition } from '../gameplay/transitions';
import { showUpgradeScreen } from '../gameplay/upgrades';
import { invalidateHUD, resetHitMarker } from '../ui/hud';
import { resetMessages } from '../ui/messages';
import { buildWeaponModels, resetWeaponView, showOnly, switchWeapon } from '../weapons/viewmodel';
import { buildLevel } from '../world/level';
import { buildMenuScene } from '../world/menuScene';

/** Delai pendant lequel la perte du pointeur ne met pas le jeu en pause. */
const POINTER_GRACE = 1;

/** Verrouille la souris sur le canvas pour jouer a la premiere personne. */
function grabPointer(): void {
  world.pointerLockGrace = POINTER_GRACE;
  DOM.canvas.requestPointerLock();
}

/**
 * Remet a zero tout ce qui ne doit pas franchir une frontiere d'etat :
 * esquive en cours, tir a demi arme, secousse, message affiche.
 */
export function resetTransients(): void {
  resetPlayerTransients();
  resetShake();
  resetMessages();
  resetHitMarker();
  resetWeaponView();
  world.pointerLockGrace = 0;
  world.floorTransitionCooldown = 0;
  world.pendingWeaponSwap = null;
  invalidateHUD();
}

/** Prepare une partie neuve. */
function initGameState(): void {
  // Les ameliorations modifient WEAPONS et CFG en place : sans cette
  // restauration, une nouvelle partie heriterait des bonus de la precedente.
  WEAPONS.forEach((weapon, i) => Object.assign(weapon, ORIG_WEAPONS[i]));
  Object.assign(CFG, ORIG_CFG);

  resetGame();
  resetPlayer();
  resetCombo();
  resetArenaState();
  world.currentMapData = null;
  resetTransients();

  buildLevel(0);
  buildWeaponModels();
}

/** Quitte le menu pour l'ecran de briefing. */
export function startGame(): void {
  initGameState();
  game.state = 'briefing';
  document.body.classList.add('in-game');
  hideAllScreens();
  DOM.splash.style.display = 'none';
  DOM.hud.style.display = 'none';
  DOM.briefing.style.display = 'flex';
}

/** Lance la partie depuis l'ecran de briefing. */
export function deployFromBriefing(): void {
  if (game.state !== 'briefing') return;
  resetInputState();
  DOM.briefing.style.display = 'none';
  DOM.hud.style.display = 'block';
  game.state = 'playing';
  document.body.classList.add('in-game');
  grabPointer();
  startAmbient(getBiome(game.level).name);
}

/** Passe au niveau suivant, apres le fondu. */
export function nextLevel(): void {
  fadeTransition(() => {
    resetInputState();
    game.level++;
    game.timer = 0;
    game.kills = 0;
    world.currentMapData = null;

    // Le niveau suivant commence toujours avec l'arme en main chargee.
    player.ammo[player.currentWeapon] = WEAPONS[player.currentWeapon].ammoMax;

    buildLevel(game.level, 0);
    buildWeaponModels();
    startAmbient(getBiome(game.level).name);
    switchWeapon(player.currentWeapon);
    showOnly(player.currentWeapon);

    hideAllScreens();
    DOM.hud.style.display = 'block';
    resetTransients();

    game.state = 'playing';
    document.body.classList.add('in-game');
    grabPointer();
  });
}

/** Ouvre l'ecran d'amelioration, qui enchainera sur le niveau suivant. */
export function chooseUpgrade(): void {
  DOM.levelComplete.style.display = 'none';
  showUpgradeScreen(nextLevel);
}

/** Revient au menu titre et remet tout a plat. */
export function restartGame(): void {
  hideAllScreens();
  DOM.splash.style.display = 'flex';
  DOM.hud.style.display = 'none';
  document.body.classList.remove('in-game');

  stopAmbient();
  resetArenaState();
  // Rien de programme ne doit survivre au retour au menu.
  clearGameTimeouts();
  resetTransients();

  buildMenuScene();
  game.state = 'menu';
}

export function pauseGame(): void {
  if (game.state !== 'playing') return;
  resetInputState();
  document.body.classList.remove('in-game');
  game.state = 'paused';
  document.exitPointerLock();
  DOM.pause.style.display = 'flex';
  DOM.pauseLevel.textContent = String(game.level + 1);
  DOM.hud.style.display = 'none';
}

export function resumeGame(): void {
  if (game.state !== 'paused') return;
  resetInputState();
  game.state = 'playing';
  document.body.classList.add('in-game');
  DOM.pause.style.display = 'none';
  DOM.hud.style.display = 'block';
  invalidateHUD();
  resumeAudio();
  grabPointer();
}
