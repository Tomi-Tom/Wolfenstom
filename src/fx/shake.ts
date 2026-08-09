/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                              fx/shake.ts   */
/*                                                                            */
/*   Tremblement de camera : une composante d'horreur permanente qui          */
/*   s'intensifie quand le joueur est blesse, et des secousses ponctuelles    */
/*   sur les impacts. Les deux passent par un filtre passe-bas pour respirer  */
/*   autour de 3 Hz au lieu de vibrer a la frequence d'affichage.             */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG } from '../config/constants';
import { settings } from '../core/settings';
import { player } from '../core/state';
import type { ScreenShake } from '../core/types';

export const screenShake: ScreenShake = { intensity: 0, duration: 0, timer: 0 };

/**
 * Etat du filtre. `trem*` doit survivre d'une image a l'autre : c'est la
 * valeur lissee elle-meme. La declarer dans la boucle reduirait le filtre a
 * une simple attenuation et rendrait l'amplitude dependante du framerate.
 */
let tremX = 0;
let tremY = 0;
let targetX = 0;
let targetY = 0;
let retimer = 0;

/** Periode de retirage de la cible : ~12 Hz, lisse ensuite vers ~3 Hz. */
const RETARGET_PERIOD = 0.08;

/** Amplitude du tremblement d'horreur a pleine sante. */
const HORROR_AMPLITUDE = 0.0018;

/** Vitesse de convergence du filtre passe-bas. */
const SMOOTHING = 18;

/**
 * Declenche une secousse. Les demandes concurrentes ne s'additionnent pas :
 * la plus forte et la plus longue l'emportent, ce qui evite qu'une chaine
 * d'explosions ne sature l'ecran.
 */
export function triggerShake(intensity: number, duration: number): void {
  if (settings.reduceMotion) return;
  screenShake.intensity = Math.max(screenShake.intensity, intensity);
  screenShake.duration = Math.max(screenShake.duration, duration);
  screenShake.timer = screenShake.duration;
}

/** Remet le tremblement a plat, aux frontieres de niveau et de partie. */
export function resetShake(): void {
  screenShake.intensity = 0;
  screenShake.duration = 0;
  screenShake.timer = 0;
  tremX = 0;
  tremY = 0;
  targetX = 0;
  targetY = 0;
  retimer = 0;
}

/**
 * Fait avancer le tremblement et renvoie le decalage angulaire a appliquer a
 * la camera cette image.
 */
export function updateShake(dt: number): { x: number; y: number } {
  if (settings.reduceMotion) return { x: 0, y: 0 };

  retimer -= dt;
  if (retimer <= 0) {
    retimer = RETARGET_PERIOD;
    // Plus le joueur est bas en vie, plus le sol semble trembler.
    const fear = 1 + (1 - player.health / CFG.MAX_HEALTH) * 2;
    targetX = (Math.random() - 0.5) * HORROR_AMPLITUDE * fear;
    targetY = (Math.random() - 0.5) * HORROR_AMPLITUDE * fear;

    if (screenShake.timer > 0) {
      // Decroissance exponentielle : coup sec a l'impact, extinction douce.
      const remaining = screenShake.timer / screenShake.duration;
      const amount = screenShake.intensity * Math.exp(-3 * (1 - remaining));
      targetX += (Math.random() - 0.5) * amount;
      targetY += (Math.random() - 0.5) * amount;
    }
  }

  const k = 1 - Math.exp(-dt * SMOOTHING);
  tremX += (targetX - tremX) * k;
  tremY += (targetY - tremY) * k;

  if (screenShake.timer > 0) {
    screenShake.timer -= dt;
    if (screenShake.timer <= 0) {
      screenShake.intensity = 0;
      screenShake.duration = 0;
      targetX = 0;
      targetY = 0;
    }
  }

  return { x: tremX, y: tremY };
}
