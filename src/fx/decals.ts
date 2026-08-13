/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                             fx/decals.ts   */
/*                                                                            */
/*   Traces d'impact sur les murs et lueur de bouche de canon. Les impacts    */
/*   sont plafonnes : les plus anciens s'effacent pour laisser la place.      */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { scene } from '../core/renderer';
import { player } from '../core/state';

/* ---------- Lueur de bouche de canon ---------- */

let muzzleLight: THREE.PointLight | null = null;

/** Intensite de depart du flash, puis vitesse d'extinction par seconde. */
const MUZZLE_INTENSITY = 120;
const MUZZLE_FADE = 800;

/**
 * Cree la lueur de bouche, eteinte, au moment ou le niveau se construit.
 *
 * Le moteur recompile tous ses programmes des que le nombre de lumieres de la
 * scene change — mesure : six programmes de plus et 88 ms de gel. L'allumer
 * paresseusement au premier tir faisait donc payer ce prix en plein combat.
 */
export function initMuzzleLight(): void {
  muzzleLight = new THREE.PointLight(0xffaa44, 0, 8);
  scene.add(muzzleLight);
}

/** Allume brievement la position du joueur au moment du tir. */
export function flashMuzzleLight(): void {
  if (!muzzleLight) return;
  muzzleLight.position.set(player.x, CFG.PLAYER_HEIGHT, player.z);
  muzzleLight.intensity = MUZZLE_INTENSITY;
}

export function updateMuzzleLight(dt: number): void {
  if (!muzzleLight || muzzleLight.intensity <= 0) return;
  muzzleLight.intensity = Math.max(0, muzzleLight.intensity - MUZZLE_FADE * dt);
}

/** Intensite courante du flash, lue par l'animation des lampes. */
export function muzzleIntensity(): number {
  return muzzleLight?.intensity ?? 0;
}

/** La lumiere appartient a la scene : clearLevel l'emporte avec le reste. */
export function forgetMuzzleLight(): void {
  muzzleLight = null;
}

/* ---------- Impacts ---------- */

interface Decal {
  mesh: THREE.Mesh;
  timer: number;
}

const decals: Decal[] = [];

/** Duree de vie d'un impact, et debut de son effacement. */
const DECAL_LIFE = 8;
const DECAL_FADE = 2;
const DECAL_OPACITY = 0.6;

function removeDecal(decal: Decal): void {
  scene.remove(decal.mesh);
  decal.mesh.geometry.dispose();
  (decal.mesh.material as THREE.Material).dispose();
}

/** Marque un impact de projectile sur une surface. */
export function spawnImpactDecal(x: number, y: number, z: number): void {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.1 + Math.random() * 0.1, 6),
    new THREE.MeshBasicMaterial({
      color: 0x111111, transparent: true, opacity: DECAL_OPACITY, side: THREE.DoubleSide,
    }),
  );
  mesh.position.set(x + (Math.random() - 0.5) * 0.1, y, z + (Math.random() - 0.5) * 0.1);
  mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
  scene.add(mesh);
  decals.push({ mesh, timer: DECAL_LIFE });

  while (decals.length > CFG.MAX_DECALS) removeDecal(decals.shift()!);
}

export function updateImpactDecals(dt: number): void {
  for (let i = decals.length - 1; i >= 0; i--) {
    const decal = decals[i];
    decal.timer -= dt;
    if (decal.timer < DECAL_FADE) {
      const material = decal.mesh.material as THREE.MeshBasicMaterial;
      material.opacity = decal.timer / DECAL_FADE * DECAL_OPACITY;
    }
    if (decal.timer <= 0) {
      removeDecal(decal);
      decals.splice(i, 1);
    }
  }
}

/** Efface tous les impacts, au changement de niveau. */
export function clearImpactDecals(): void {
  for (const decal of decals) removeDecal(decal);
  decals.length = 0;
}
