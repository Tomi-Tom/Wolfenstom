/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                             core/utils.ts  */
/*                                                                            */
/*   Petites fonctions partagees : aleatoire, angles, formatage et liberation */
/*   des ressources GPU.                                                      */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { scene } from './renderer';

/** Entier aleatoire dans [lo, hi], bornes comprises. */
export function randomInt(lo: number, hi: number): number {
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

/** Reel aleatoire dans [min, max[. */
export function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Element tire au hasard dans une liste non vide. */
export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** Ramene un ecart d'angle dans ]-PI, PI] pour tourner par le plus court chemin. */
export function shortestAngle(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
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
