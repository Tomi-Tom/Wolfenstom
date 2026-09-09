/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                            game/input.ts   */
/*                                                                            */
/*   Clavier, souris et verrouillage du pointeur. Les raccourcis d'armes      */
/*   sont derives de WEAPONS : ajouter une arme cree son raccourci.           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG, WEAPONS } from '../config/constants';
import { DOM } from '../core/dom';
import { game, input, inputKeys, player, resetInputState, world } from '../core/state';
import { interactDoor } from '../gameplay/doors';
import { closeWeaponSwap } from '../gameplay/weaponSwap';
import { switchWeapon } from '../weapons/viewmodel';
import { showMessage } from '../ui/messages';
import { pauseGame, resumeGame } from './flow';

/**
 * Limite de l'inclinaison verticale, en radians. Exportee parce que le regard
 * au doigt applique exactement la meme borne : deux plafonds pour un seul
 * mouvement de tete finiraient par diverger.
 */
export const MAX_PITCH = 1.2;

/** Indice d'arme associe a un code touche, ou -1. */
function weaponSlotFor(code: string): number {
  for (let i = 0; i < WEAPONS.length; i++) {
    if (code === `Digit${i + 1}`) return i;
  }
  return -1;
}

function onKeyDown(event: KeyboardEvent): void {
  inputKeys[event.code] = true;

  if (event.code === 'Escape') {
    if (game.state === 'playing') { pauseGame(); return; }
    if (game.state === 'paused') { resumeGame(); return; }
    if (game.state === 'swapping') { closeWeaponSwap(false); return; }
  }

  // Pendant l'echange d'arme, les deux premieres touches tranchent le choix.
  if (game.state === 'swapping') {
    if (event.code === 'Digit1') closeWeaponSwap(false);
    else if (event.code === 'Digit2') closeWeaponSwap(true);
    return;
  }

  if (game.state !== 'playing') return;
  // La repetition automatique du clavier declencherait ces actions a 60 Hz.
  if (event.repeat) return;

  const slot = weaponSlotFor(event.code);
  if (slot >= 0) switchWeapon(slot);
  if (event.code === 'KeyE') interactDoor();
}

function onMouseMove(event: MouseEvent): void {
  if (!input.pointerLocked || game.state !== 'playing') return;
  player.angle += event.movementX * CFG.MOUSE_SENS;
  player.pitch -= event.movementY * CFG.MOUSE_SENS;
  player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch));
}

/**
 * Vrai des que le navigateur a refuse le verrouillage du pointeur. Sert a ne
 * prevenir le joueur qu'une fois : le refus est en general definitif.
 */
let pointerLockRefused = false;

/** Branche toutes les entrees du jeu. */
export function installInputHandlers(): void {
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', (event) => { inputKeys[event.code] = false; });
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', (event) => {
    if (event.button === 0) input.mouseDown = true;
  });
  document.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouseDown = false;
  });

  document.addEventListener('pointerlockchange', () => {
    input.pointerLocked = document.pointerLockElement === DOM.canvas;
    // Perdre le pointeur en pleine partie met en pause — sauf juste apres une
    // transition, ou le verrouillage n'est pas encore effectif.
    if (!input.pointerLocked && game.state === 'playing' && world.pointerLockGrace <= 0) {
      pauseGame();
    }
  });

  document.addEventListener('pointerlockerror', () => {
    console.error('[Wolfenstom3D] Verrouillage du pointeur refuse.');
    if (game.state !== 'playing') return;

    // Sans verrouillage, la souris ne tourne plus la tete : le joueur se
    // retrouverait en jeu sans pouvoir viser, et sans rien a l'ecran pour le
    // lui dire. On l'avertit donc — mais une seule fois.
    //
    // Repasser en pause a chaque echec l'enfermerait dans une boucle sans
    // issue la ou le verrouillage est indisponible pour de bon : navigateur
    // restrictif, page imbriquee, permission refusee. Passe le premier
    // avertissement, on le laisse jouer au clavier plutot que de lui barrer
    // la route.
    if (pointerLockRefused) {
      showMessage('VISÉE SOURIS INDISPONIBLE');
      return;
    }
    pointerLockRefused = true;
    pauseGame();
    showMessage('VISÉE SOURIS INDISPONIBLE');
  });

  // Un onglet masque continuerait a tourner avec des touches bloquees.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'playing') pauseGame();
  });

  // A la perte du focus, le `keyup` n'arrive jamais : sans ce filet, le joueur
  // repart en courant tout seul au retour sur la page.
  window.addEventListener('blur', () => {
    resetInputState();
    if (game.state === 'playing') pauseGame();
  });

  // Le menu contextuel romprait le verrouillage du pointeur.
  document.addEventListener('contextmenu', (event) => {
    if (game.state === 'playing') event.preventDefault();
  });
}
