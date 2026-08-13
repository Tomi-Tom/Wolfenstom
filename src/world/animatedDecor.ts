/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    world/animatedDecor.ts  */
/*                                                                            */
/*   Registre unique du decor anime. Chaque element declare son type a la     */
/*   construction, et une seule boucle les anime tous — la ou coexistaient    */
/*   quatre tableaux paralleles a declarer, remplir, vider et animer          */
/*   separement.                                                              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import type * as THREE from 'three';
import { random } from '../core/rng';
import { settings } from '../core/settings';
import { world } from '../core/state';

/** Engrenage mural qui tourne a vitesse constante. */
interface GearHandle {
  kind: 'gear';
  mesh: THREE.Mesh;
  speed: number;
}

/** Aiguille de manometre qui oscille autour de son axe. */
interface GaugeHandle {
  kind: 'gauge';
  needle: THREE.Mesh;
  speed: number;
  range: number;
}

/** Ecran cathodique qui gresille par intermittence. */
interface ScreenHandle {
  kind: 'screen';
  line: THREE.Mesh;
  face: THREE.Mesh;
  height: number;
  timer: number;
}

/** Chaine suspendue dont les maillons ondulent. */
interface ChainHandle {
  kind: 'chain';
  links: THREE.Mesh[];
  phase: number;
}

export type DecorHandle = GearHandle | GaugeHandle | ScreenHandle | ChainHandle;

const animated: DecorHandle[] = [];

/** Enregistre un element de decor a animer chaque image. */
export function registerAnimatedDecor(handle: DecorHandle): void {
  animated.push(handle);
}

/** Vide le registre : les meshes sont liberes avec le reste de la scene. */
export function clearAnimatedDecor(): void {
  animated.length = 0;
}

/** Opacite de repos d'un ecran allume. */
const SCREEN_IDLE_OPACITY = 0.9;

function updateScreen(handle: ScreenHandle, dt: number): void {
  const material = handle.face.material as THREE.MeshBasicMaterial;

  // Un grésillement rapide clignote au-dela de 3 Hz : on fige l'ecran quand
  // le joueur a demande moins de mouvement.
  if (settings.reduceMotion) {
    material.opacity = SCREEN_IDLE_OPACITY;
    return;
  }

  if (handle.timer > 0) {
    handle.timer -= dt;
    if (handle.timer <= 0) material.opacity = SCREEN_IDLE_OPACITY;
    return;
  }

  // Declenchement rare et duree franche : l'ecran cligne, il ne stroboscope pas.
  if (random() >= 0.01) return;
  material.opacity = 0.6 + random() * 0.3;
  handle.line.position.y += (random() - 0.5) * handle.height * 0.8;
  handle.timer = 0.4 + random() * 0.5;
}

/** Anime tout le decor mobile du niveau. */
export function updateAnimatedDecor(dt: number): void {
  const t = world.frameNow;

  for (const handle of animated) {
    switch (handle.kind) {
      case 'gear':
        handle.mesh.rotation.z += handle.speed * dt;
        break;

      case 'gauge':
        handle.needle.rotation.z = Math.sin(t * 0.001 * handle.speed) * handle.range;
        break;

      case 'screen':
        updateScreen(handle, dt);
        break;

      case 'chain':
        // L'amplitude croit vers le bas de la chaine, comme un pendule.
        handle.links.forEach((link, i) => {
          link.position.x = Math.sin(t * 0.001 + handle.phase + i * 0.5) * 0.01 * (i + 1);
        });
        break;
    }
  }
}
