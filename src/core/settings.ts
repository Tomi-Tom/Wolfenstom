/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          core/settings.ts  */
/*                                                                            */
/*   Preferences d'accessibilite. « Mouvement reduit » desactive le tremble-  */
/*   ment d'horreur, la secousse d'ecran, le scintillement des lampes, les    */
/*   coupures de courant et le glitch de l'ecran de mort : autant d'effets    */
/*   qui clignotent au-dela de 3 Hz et sont dangereux pour les joueurs        */
/*   photosensibles.                                                          */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { loadReduceMotion, saveReduceMotion } from './storage';

/**
 * Etat courant. Le choix explicite du joueur prime ; a defaut on suit la
 * preference systeme `prefers-reduced-motion`.
 */
export const settings = {
  reduceMotion: loadReduceMotion() ?? prefersReducedMotion(),
};

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Applique et memorise la preference.
 *
 * Deux classes pilotent le CSS du glitch de l'ecran de mort :
 *  - `reduce-motion` : le joueur veut moins de mouvement, on coupe l'animation.
 *  - `reduce-motion-off` : le joueur a explicitement refuse le mode reduit ;
 *    cette classe permet de reactiver l'animation meme quand le systeme
 *    demande globalement moins de mouvement.
 */
export function setReduceMotion(enabled: boolean): void {
  settings.reduceMotion = enabled;
  saveReduceMotion(enabled);
  document.body.classList.toggle('reduce-motion', enabled);
  document.body.classList.toggle('reduce-motion-off', !enabled);
}
