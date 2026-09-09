/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    gameplay/weaponSwap.ts  */
/*                                                                            */
/*   Ecran d'echange d'arme : deux apercus 3D en rotation et une comparaison  */
/*   chiffree, pour trancher entre l'arme en main et celle trouvee au sol.    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG, WEAPONS } from '../config/constants';
import { DOM } from '../core/dom';
import { lockPointer, unlockPointer } from '../core/pointer';
import { playSound } from '../engine/audio/sfx';
import { consumeEntity, game, player, world } from '../core/state';
import { disposeObject3D } from '../core/utils';
import type { Pickup, WeaponDef } from '../core/types';
import { showMessage } from '../ui/messages';
import { buildPreviewModel } from '../weapons/models';
import { switchWeapon } from '../weapons/viewmodel';
import { disposePickup } from './pickups';

/** Taille des deux canevas d'apercu, en pixels. */
const PREVIEW_SIZE = 200;

/** Vitesse de rotation des apercus, en radians par seconde. */
const SPIN_SPEED = 1.5;

interface PreviewScene {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  model: THREE.Group;
}

interface SwapSession {
  pickup: Pickup;
  weaponId: number;
  previews: PreviewScene[];
  animationFrame: number;
  spin: number;
  lastTime: number;
}

let session: SwapSession | null = null;

/** Vrai tant que l'ecran d'echange est ouvert. */
export function isSwapping(): boolean {
  return session !== null;
}

/* ---------- Comparaison chiffree ---------- */

/** Classe CSS traduisant si la valeur est meilleure ou moins bonne. */
function compareClass(value: number, reference: number, higherIsBetter: boolean): string {
  if (value === reference) return '';
  const better = higherIsBetter ? value > reference : value < reference;
  return better ? 'better' : 'worse';
}

/** Tableau de statistiques d'une arme, colore par rapport a l'autre. */
function formatStats(weapon: WeaponDef, against: WeaponDef): string {
  const rof = 1 / weapon.fireRate;
  const otherRof = 1 / against.fireRate;
  return [
    `DÉGÂTS : <span class="${compareClass(weapon.damage, against.damage, true)}">${weapon.damage}</span>`,
    `CADENCE : <span class="${compareClass(rof, otherRof, true)}">${rof.toFixed(1)}/s</span>`,
    `MUNITIONS : <span class="${compareClass(weapon.ammoMax, against.ammoMax, true)}">${weapon.ammoMax}</span>`,
    `PORTÉE : <span class="${compareClass(weapon.range, against.range, true)}">${weapon.range}</span>`,
    // Une dispersion plus faible vaut mieux : le sens de comparaison s'inverse.
    `DISPERSION : <span class="${compareClass(weapon.spread, against.spread, false)}">${weapon.spread.toFixed(2)}</span>`,
    weapon.auto ? 'AUTOMATIQUE' : 'SEMI-AUTOMATIQUE',
  ].join('<br>');
}

/* ---------- Apercus 3D ---------- */

function createPreview(canvasId: string, weaponId: number): PreviewScene | null {
  const canvas = document.getElementById(canvasId) as HTMLCanvasElement | null;
  if (!canvas) return null;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setSize(PREVIEW_SIZE, PREVIEW_SIZE);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 3;

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffe0b0, 2));
  const keyLight = new THREE.PointLight(0xe8a030, 80, 10);
  keyLight.position.set(2, 3, 2);
  scene.add(keyLight);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10);
  camera.position.set(0, 0.2, 2);
  camera.lookAt(0, 0, 0);

  const model = buildPreviewModel(weaponId);
  scene.add(model);

  return { renderer, scene, camera, model };
}

/* ---------- Cycle de vie ---------- */

/** Ouvre l'ecran d'echange pour l'arme ramassee. */
export function showWeaponSwap(pickup: Pickup, weaponId: number): void {
  if (session) return;
  game.state = 'swapping';
  unlockPointer();
  DOM.hud.style.display = 'none';
  DOM.weaponSwap.style.display = 'flex';

  const current = WEAPONS[player.currentWeapon];
  const candidate = WEAPONS[weaponId];

  DOM.swapCurrentName.textContent = current.name;
  DOM.swapNewName.textContent = candidate.name;
  DOM.swapCurrentStats.innerHTML = formatStats(current, candidate);
  DOM.swapNewStats.innerHTML = formatStats(candidate, current);

  const previews = [
    createPreview('swap-preview-current', player.currentWeapon),
    createPreview('swap-preview-new', weaponId),
  ].filter((p): p is PreviewScene => p !== null);

  session = { pickup, weaponId, previews, animationFrame: 0, spin: 0, lastTime: performance.now() };
  animate();
}

function animate(): void {
  if (!session) return;
  session.animationFrame = requestAnimationFrame(animate);

  const now = performance.now();
  const dt = Math.min((now - session.lastTime) / 1000, 0.1);
  session.lastTime = now;
  session.spin += dt * SPIN_SPEED;

  for (const preview of session.previews) {
    preview.model.rotation.y = session.spin;
    preview.renderer.render(preview.scene, preview.camera);
  }
}

/**
 * Ferme l'ecran et libere ses ressources graphiques.
 *
 * Separe de la decision : la mort du joueur pendant l'echange doit pouvoir
 * fermer l'ecran sans jamais reactiver la partie.
 */
export function cleanupWeaponSwap(): void {
  if (!session) return;
  cancelAnimationFrame(session.animationFrame);

  for (const preview of session.previews) {
    disposeObject3D(preview.model, false);
    preview.scene.remove(preview.model);
    // Les lumieres de l'apercu appartiennent a sa scene, pas au modele.
    preview.scene.traverse((child) => {
      const light = child as THREE.Light;
      if (light.isLight) light.dispose?.();
    });
    preview.renderer.dispose();
  }

  session = null;
  DOM.weaponSwap.style.display = 'none';
}

/** Applique la decision du joueur : garder son arme ou prendre la nouvelle. */
export function closeWeaponSwap(takeNew: boolean): void {
  if (!session) return;

  // Le joueur a pu mourir pendant l'echange, une chaine d'explosions pouvant
  // se declencher a tout moment. On nettoie alors sans rien reactiver.
  if (game.state !== 'playing' && game.state !== 'swapping') {
    cleanupWeaponSwap();
    return;
  }

  const { pickup, weaponId } = session;

  if (takeNew) {
    // Ne recharger que si l'arme n'etait pas deja possedee : sans ce garde,
    // reprendre une arme deja larguee remplirait le chargeur gratuitement.
    if (!player.weapons[weaponId]) {
      player.weapons[weaponId] = true;
      if (!game.weaponsDropped.includes(weaponId)) game.weaponsDropped.push(weaponId);
      player.ammo[weaponId] = WEAPONS[weaponId].ammoMax;
    }
    switchWeapon(weaponId);
    showMessage(`ÉQUIPÉE : ${WEAPONS[weaponId].name}`);
  } else {
    showMessage(`GARDÉE : ${WEAPONS[player.currentWeapon].name}`);
  }

  // L'objet est consomme dans les deux cas — y compris pour la carte, sans quoi
  // la caisse d'armes repousse a chaque retour sur l'etage.
  pickup.collected = true;
  consumeEntity(pickup.origin);
  disposePickup(pickup);
  playSound('pickup');
  game.score += CFG.PICKUP_SCORE;

  cleanupWeaponSwap();
  DOM.hud.style.display = 'block';
  game.state = 'playing';
  world.pointerLockGrace = 1;
  lockPointer(DOM.canvas);
}
