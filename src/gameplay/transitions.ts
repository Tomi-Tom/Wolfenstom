/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                   gameplay/transitions.ts  */
/*                                                                            */
/*   Franchissement de sortie, changement d'etage et fin de niveau.           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { donneesFinDeNiveau, donneesVictoire, rendreFin } from '../arcade/ecranFin';
import { CFG, MAX_LEVEL } from '../config/constants';
import { DOM } from '../core/dom';
import { unlockPointer } from '../core/pointer';
import { clearRun } from '../core/runSave';
import {
  clearGameTimeouts, game, gameTimeout, player, resetArenaState, world,
} from '../core/state';
import { CELL } from '../core/types';
import { formatTime } from '../core/utils';
import { playSound } from '../engine/audio/sfx';
import { buildRunStats, saveHighScore } from '../ui/runStats';
import { invalidateHUD } from '../ui/hud';
import { resetMessages, showMessage } from '../ui/messages';
import { buildWeaponModels, showOnly } from '../weapons/viewmodel';
import { resetTransients } from '../game/transients';
import { buildLevel } from '../world/level';

/** Duree de fermeture des volets, en millisecondes. Doit suivre le CSS. */
const FADE_MS = 450;
/** Temps ou le numero d'etage reste lisible, volets fermes. */
const HOLD_MS = 900;

/**
 * Ferme les deux volets sur le numero d'etage, execute l'action derriere, puis
 * les rouvre. Le libelle est facultatif : les transitions qui ne changent pas
 * d'etage referment simplement l'image.
 */
export function fadeTransition(action: () => void, label = ''): void {
  DOM.levelTransition.classList.add('is-closed');
  DOM.levelTransitionLabel.textContent = label;
  gameTimeout(() => {
    action();
    gameTimeout(() => { DOM.levelTransition.classList.remove('is-closed'); }, HOLD_MS);
  }, FADE_MS);
}

/**
 * Declenche sortie ou escalier selon la case foulee par le joueur.
 *
 * L'escalier ne se rearme qu'une fois la case quittee. Un simple delai ne
 * suffisait pas : la transition repose le joueur sur l'escalier reciproque, si
 * bien qu'un joueur immobile repartait tout seul a l'expiration du delai, puis
 * revenait, indefiniment — un demontage et une reconstruction complets du
 * niveau par seconde.
 */
export function checkExit(): void {
  // La mort peut survenir plus tot dans la meme image : sans ce garde, mourir
  // sur la case de sortie enchainait sur l'ecran de fin de niveau.
  if (game.state !== 'playing') return;

  const map = world.currentMap;
  if (!map) return;

  const gx = Math.floor(player.x / CFG.TILE);
  const gz = Math.floor(player.z / CFG.TILE);
  if (gx < 0 || gx >= map.width || gz < 0 || gz >= map.height) return;

  const cell = map.grid[gz * map.width + gx];
  const onStair = cell === CELL.STAIR_UP || cell === CELL.STAIR_DOWN;
  if (!onStair) {
    world.stairLock = null;
    if (cell === CELL.EXIT) levelComplete();
    return;
  }

  // Toujours sur la marche d'arrivee : rien a faire tant qu'on n'en est pas
  // sorti. Une autre case d'escalier, elle, reste active.
  if (world.stairLock && world.stairLock.x === gx && world.stairLock.y === gz) return;

  changeFloor(cell === CELL.STAIR_UP ? 1 : -1);
}

/**
 * Change d'etage a l'interieur du niveau courant.
 *
 * L'inventaire du joueur traverse la transition ; seuls les etats transitoires
 * sont remis a plat, comme lors d'un changement de niveau.
 */
export function changeFloor(direction: 1 | -1): void {
  const data = world.currentMapData;
  if (!data || data.numFloors <= 1) return;

  const target = world.currentFloor + direction;
  if (target < 0 || target >= data.numFloors) return;

  const carried = {
    health: player.health,
    weapons: [...player.weapons],
    ammo: [...player.ammo],
    keys: player.keys,
    currentWeapon: player.currentWeapon,
    stamina: player.stamina,
  };

  buildLevel(game.level, target);
  buildWeaponModels();
  showOnly(carried.currentWeapon);

  player.health = carried.health;
  player.weapons = carried.weapons;
  player.ammo = carried.ammo;
  player.keys = carried.keys;
  player.currentWeapon = carried.currentWeapon;
  player.stamina = carried.stamina;

  // Le nouvel etage est un contexte neuf : aucune esquive, secousse ou
  // minuterie de l'etage precedent ne doit s'y prolonger.
  resetTransients();

  // Arrivee sur l'escalier correspondant de l'etage atteint. Le verrou se pose
  // APRES la remise a plat, qui l'effacerait sinon : sans lui, la case
  // d'arrivee renverrait le joueur des l'image suivante.
  const map = data.floors[target];
  const stair = direction > 0 ? map.stairDown : map.stairUp;
  if (stair) {
    player.x = stair.x * CFG.TILE + CFG.TILE / 2;
    player.z = stair.y * CFG.TILE + CFG.TILE / 2;
    world.stairLock = { x: stair.x, y: stair.y };
  }

  invalidateHUD();
  showMessage(direction > 0 ? 'MONTÉE...' : 'DESCENTE...');
  playSound('door');
}

/** Fin de niveau : bilan, ou ecran de victoire si c'etait le dernier. */
export function levelComplete(): void {
  game.state = 'levelComplete';
  document.body.classList.remove('in-game');
  unlockPointer();
  DOM.hud.style.display = 'none';
  // Le bandeau de message survivrait sinon au-dessus de l'ecran de bilan.
  resetMessages();

  game.totalKills += game.kills;
  game.totalTimer += game.timer;

  // Rien de ce qui etait programme ne doit se declencher sur l'ecran de bilan.
  clearGameTimeouts();
  resetArenaState();

  // game.level est un indice : terminer le niveau MAX_LEVEL - 1 acheve la partie.
  if (game.level >= MAX_LEVEL - 1) {
    clearRun();
    DOM.win.style.display = 'flex';
    rendreFin(
      { chiffre: DOM.winChiffre, lignes: DOM.winStats, annonce: DOM.winAnnonce },
      donneesVictoire(game.score, game.totalKills, formatTime(game.totalTimer)),
    );
    DOM.winRunStats.innerHTML = buildRunStats();
    saveHighScore();
  } else {
    DOM.levelComplete.style.display = 'flex';
    rendreFin(
      { chiffre: DOM.levelChiffre, lignes: DOM.levelStats },
      donneesFinDeNiveau(game.score, game.kills, game.level, formatTime(game.timer), MAX_LEVEL),
    );
  }
}
