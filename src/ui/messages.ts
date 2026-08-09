/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                           ui/messages.ts   */
/*                                                                            */
/*   Bandeau de message central : ramassages, combos, evenements d'arene.     */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { DOM } from '../core/dom';

/** Duree d'affichage d'un message, en secondes. */
const MESSAGE_DURATION = 2.5;

let timer = 0;

/** Affiche un message ; un nouveau message remplace le precedent. */
export function showMessage(text: string): void {
  DOM.messageDisplay.textContent = text;
  DOM.messageDisplay.style.opacity = '1';
  timer = MESSAGE_DURATION;
}

export function updateMessages(dt: number): void {
  if (timer <= 0) return;
  timer -= dt;
  if (timer <= 0) DOM.messageDisplay.style.opacity = '0';
}

/** Efface immediatement le message courant, aux changements d'etat. */
export function resetMessages(): void {
  timer = 0;
  DOM.messageDisplay.style.opacity = '0';
}
