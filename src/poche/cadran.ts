/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          poche/cadran.ts   */
/*                                                                            */
/*   Le cadran d'etages, comme au-dessus des vieux ascenseurs : une           */
/*   demi-lune de trente crans et une aiguille. Il dit ou l'on en est a       */
/*   l'accueil, pendant la descente et a la fin.                              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { MAX_LEVEL } from '../config/constants';
import { settings } from '../core/settings';

const CX = 110;
const CY = 108;
const R = 92;

/** Angle d'un etage, en degres : le premier a gauche, le dernier a droite. */
function angle(etage: number): number {
  return -84 + ((etage - 1) / (MAX_LEVEL - 1)) * 168;
}

function point(degres: number, rayon: number): string {
  const a = (degres * Math.PI) / 180;
  return `${(CX + Math.sin(a) * rayon).toFixed(1)} ${(CY - Math.cos(a) * rayon).toFixed(1)}`;
}

const crans = Array.from({ length: MAX_LEVEL }, (_, i) => {
  const etage = i + 1;
  const grand = etage === 1 || etage % 5 === 0;
  const a = angle(etage);
  const trait = `<path d="M${point(a, R - 5)}L${point(a, R - (grand ? 17 : 11))}"`
    + `${grand ? ' class="cadran-grand"' : ''}/>`;
  if (!grand) return trait;
  const [x, y] = point(a, R - 28).split(' ');
  return `${trait}<text x="${x}" y="${(Number(y) + 5).toFixed(1)}">${etage}</text>`;
}).join('');

/**
 * Cree un cadran. `repere` marque l'etage de la meilleure descente ; l'aiguille
 * se deplace par `pointer`, et la transition est l'affaire du CSS.
 */
export function creerCadran(): {
  el: HTMLElement; pointer: (etage: number, repere?: number) => void;
} {
  const el = document.createElement('div');
  el.className = 'cadran';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<svg viewBox="0 0 220 122"><path class="cadran-fond" d="M${CX - R - 8} ${CY + 8}`
    + `V${CY}A${R + 8} ${R + 8} 0 0 1 ${CX + R + 8} ${CY}V${CY + 8}Z"/>${crans}`
    + `<path class="cadran-repere" d="M${CX} ${CY - R + 3}l-5 -9h10z"/>`
    + `<path class="cadran-aiguille" d="M${CX - 3.5} ${CY}L${CX} ${CY - R + 20}L${CX + 3.5} ${CY}Z"/>`
    + `<circle class="cadran-axe" cx="${CX}" cy="${CY}" r="8"/></svg>`;
  const aiguille = el.querySelector<SVGElement>('.cadran-aiguille')!;
  const marque = el.querySelector<SVGElement>('.cadran-repere')!;
  return {
    el,
    pointer(etage, repere = 0) {
      const borne = Math.min(MAX_LEVEL, Math.max(1, etage));
      aiguille.style.transition = settings.reduceMotion ? 'none' : '';
      aiguille.style.transform = `rotate(${angle(borne)}deg)`;
      marque.style.display = repere > 0 ? '' : 'none';
      if (repere > 0) marque.style.transform = `rotate(${angle(Math.min(MAX_LEVEL, repere))}deg)`;
    },
  };
}
