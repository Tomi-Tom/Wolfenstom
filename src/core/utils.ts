/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                             core/utils.ts  */
/*                                                                            */
/*   Petites fonctions partagees : aleatoire, formatage, amortissement et     */
/*   liberation des ressources GPU. Les angles vivent dans core/angles.ts,    */
/*   qui n'entraine pas le renderer avec lui.                                 */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { scene } from './renderer';
import { random } from './rng';

// Ces trois tirages passent par core/rng plutot que par Math.random : c'est ce
// qui rend l'habillage d'un etage reproductible sans avoir a toucher aux
// dizaines d'appels qui les utilisent. Hors construction, la source reste
// celle du systeme.

/** Entier aleatoire dans [lo, hi], bornes comprises. */
export function randomInt(lo: number, hi: number): number {
  return lo + Math.floor(random() * (hi - lo + 1));
}

/** Reel aleatoire dans [min, max[. */
export function randomRange(min: number, max: number): number {
  return min + random() * (max - min);
}

/** Element tire au hasard dans une liste non vide. */
export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(random() * items.length)];
}

/** Chrono au format mm:ss. */
export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Amortissement independant du framerate. `perFrame` est le facteur voulu a
 * 60 images par seconde ; le resultat donne le meme amortissement quel que
 * soit le taux de rafraichissement reel.
 */
export function damp(perFrame: number, dt: number): number {
  return Math.pow(perFrame, dt * 60);
}

/**
 * Libere toutes les ressources GPU d'un objet et le retire de la scene.
 * Un seul point de verite pour ennemis, pickups, projectiles et apercus
 * d'armes — chaque entite oubliait facilement une partie du menage.
 */
export function disposeObject3D(root: THREE.Object3D, removeFromScene = true): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    }
    const light = child as THREE.Light;
    if (light.isLight) light.dispose?.();
  });
  if (removeFromScene) scene.remove(root);
}
