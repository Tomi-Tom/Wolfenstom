/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                   ui/damageIndicators.ts   */
/*                                                                            */
/*   Fleches directionnelles indiquant d'ou vient un tir. Positionnees sur    */
/*   un cercle autour du reticule, en coordonnees relatives au regard.        */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { DOM } from '../core/dom';
import { player } from '../core/state';
import { angleTo, shortestAngle } from '../core/angles';
import { cadre } from '../core/renderer';

interface Indicator {
  el: HTMLElement;
  timer: number;
}

const indicators: Indicator[] = [];

/** Duree de vie d'une fleche, et instant ou elle commence a s'effacer. */
const LIFE = 1;
const FADE = 0.5;

/** Fraction du plus petit cote de l'ecran ou se place le cercle des fleches. */
const RING_RATIO = 0.7;

/** Affiche une fleche pointant vers l'agresseur. */
export function showDamageDirection(sourceX: number, sourceZ: number): void {
  const relAngle = shortestAngle(
    angleTo(sourceX - player.x, sourceZ - player.z) - player.angle,
  );

  const el = document.createElement('div');
  el.className = 'dmg-indicator';

  // Le centre de la vue, qui n'est pas celui de l'ecran sur un telephone debout.
  const { largeur, hauteur } = cadre.mesurer();
  const cx = largeur / 2;
  const cy = hauteur / 2;
  const radius = Math.min(cx, cy) * RING_RATIO;
  // Repere ecran : l'angle nul pointe vers le haut, d'ou le quart de tour.
  const screenAngle = -relAngle + Math.PI / 2;
  el.style.left = `${cx + Math.cos(screenAngle) * radius - 40}px`;
  el.style.top = `${cy - Math.sin(screenAngle) * radius - 5}px`;
  el.style.transform = `rotate(${-relAngle}rad)`;

  DOM.damageIndicators.appendChild(el);
  indicators.push({ el, timer: LIFE });
}

export function updateDamageIndicators(dt: number): void {
  for (let i = indicators.length - 1; i >= 0; i--) {
    const indicator = indicators[i];
    indicator.timer -= dt;
    if (indicator.timer < FADE) indicator.el.style.opacity = String(indicator.timer * 2);
    if (indicator.timer <= 0) {
      indicator.el.remove();
      indicators.splice(i, 1);
    }
  }
}

/** Retire toutes les fleches, au changement de niveau. */
export function clearDamageIndicators(): void {
  for (const indicator of indicators) indicator.el.remove();
  indicators.length = 0;
}
