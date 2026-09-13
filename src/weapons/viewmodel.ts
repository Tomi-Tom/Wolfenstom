/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                     weapons/viewmodel.ts   */
/*                                                                            */
/*   Arme vue a la premiere personne : modele accroche a la camera, recul,    */
/*   balancement de la marche et lueur de bouche de canon.                    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG, WEAPONS } from '../config/constants';
import { camera, scene } from '../core/renderer';
import { input, player, world } from '../core/state';
import { disposeObject3D } from '../core/utils';
import { DOM } from '../core/dom';
import { WEAPON_MODELS } from './models';

/** Position de repos de l'arme dans le repere de la camera. */
const REST_POSITION = { x: 0.35, y: -0.3, z: -0.5 };

/** Recul applique au tir, puis vitesse de retour a la position de repos. */
const RECOIL_KICK = 0.08;

/**
 * La temperature de la lampe, de 0 (laiton, en haut de la forteresse) a 1
 * (veilleuse, tout en bas). Elle glisse au lieu de sauter : la descente doit
 * se sentir, pas se lire.
 */
const LAITON = new THREE.Color(0xD9903C);
const VEILLEUSE = new THREE.Color(0x5FA8C7);
/** Constante de temps du glissement, en secondes. */
const TEMPERATURE_TAU = 3;
let temperatureCible = 0;
let temperatureActuelle = 0;
const RECOIL_RECOVERY = 0.5;

/** Vitesse d'extinction du flash de bouche. */
const MUZZLE_FADE = 12;

/* Lampe portee par le joueur, accrochee a l'arme. Elle part de l'epaule (donc
 * en arriere et au-dessus du canon, cf. LIGHT_POSITION exprime dans le repere
 * du groupe d'arme) pour eclairer a la fois le couloir et l'arme tenue :
 * placee sur le canon, elle ne montrait que le dessus de l'arme et laissait la
 * face vue par le joueur dans le noir. */
const WEAPON_LIGHT_INTENSITY = 50;
const WEAPON_LIGHT_DISTANCE = 24;
const WEAPON_LIGHT_ANGLE = Math.PI / 2.5;
const WEAPON_LIGHT_PENUMBRA = 0.8;
const WEAPON_LIGHT_DECAY = 1;
const WEAPON_LIGHT_POSITION = { x: -0.35, y: 0.5, z: 0.4 };
const WEAPON_LIGHT_TARGET = { x: 0, y: -0.2, z: -3 };

let weaponGroup = new THREE.Group();
let weaponMeshes: THREE.Group[] = [];
let muzzleFlash: THREE.Mesh | null = null;
let weaponLight: THREE.SpotLight | null = null;
let recoil = 0;

/**
 * (Re)construit les modeles d'armes et les rattache a la camera.
 *
 * A appeler apres chaque construction de niveau : clearLevel vide la scene,
 * camera comprise, et emporte donc l'arme avec elle.
 */
export function buildWeaponModels(): void {
  if (weaponGroup.parent) weaponGroup.parent.remove(weaponGroup);
  for (const mesh of weaponMeshes) disposeObject3D(mesh, false);

  weaponGroup = new THREE.Group();
  weaponMeshes = WEAPON_MODELS.map((model) => model.build());

  muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 8, 8),
    new THREE.MeshBasicMaterial({
      color: CFG.COLORS.burnished, transparent: true, opacity: 0,
    }),
  );
  muzzleFlash.position.z = -0.5;

  weaponLight = new THREE.SpotLight(
    CFG.COLORS.brass, WEAPON_LIGHT_INTENSITY, WEAPON_LIGHT_DISTANCE,
    WEAPON_LIGHT_ANGLE, WEAPON_LIGHT_PENUMBRA, WEAPON_LIGHT_DECAY,
  );
  weaponLight.position.set(
    WEAPON_LIGHT_POSITION.x, WEAPON_LIGHT_POSITION.y, WEAPON_LIGHT_POSITION.z,
  );
  weaponLight.target.position.set(
    WEAPON_LIGHT_TARGET.x, WEAPON_LIGHT_TARGET.y, WEAPON_LIGHT_TARGET.z,
  );

  weaponMeshes.forEach((mesh, i) => {
    mesh.visible = i === player.currentWeapon;
    weaponGroup.add(mesh);
  });
  weaponGroup.add(muzzleFlash);
  weaponGroup.add(weaponLight);
  weaponGroup.add(weaponLight.target);
  weaponGroup.position.set(REST_POSITION.x, REST_POSITION.y, REST_POSITION.z);

  camera.add(weaponGroup);
  // La camera doit appartenir a la scene pour que ses enfants soient rendus.
  scene.add(camera);
}

/**
 * Cible vers laquelle la couleur de la lampe glisse, de 0 (laiton) a 1
 * (veilleuse). Appelee a chaque changement d'etage.
 */
export function setLampTemperature(t: number): void {
  temperatureCible = Math.max(0, Math.min(1, t));
}

/** Remet la lampe au laiton, sans glissement : une partie commence en haut. */
export function resetLampTemperature(): void {
  temperatureCible = 0;
  temperatureActuelle = 0;
}

/** Change d'arme si le joueur la possede deja. */
export function switchWeapon(index: number): void {
  if (!player.weapons[index] || index === player.currentWeapon) return;
  player.currentWeapon = index;
  showOnly(index);
  DOM.weaponName.textContent = WEAPONS[index].name;
  // Court delai avant de pouvoir tirer : on ne degaine pas instantanement.
  player.shootTimer = 0.3;
}

/** Force l'affichage d'une arme sans passer par les regles de changement. */
export function showOnly(index: number): void {
  weaponMeshes.forEach((mesh, i) => { mesh.visible = i === index; });
}

/** Declenche le retour visuel du tir : recul, flash et animation propre a l'arme. */
export function playFireAnimation(): void {
  recoil = RECOIL_KICK;
  if (muzzleFlash) (muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0.9;
  WEAPON_MODELS[player.currentWeapon]?.onFire?.(weaponMeshes[player.currentWeapon]);
}

export function resetWeaponView(): void {
  recoil = 0;
  if (muzzleFlash) (muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
}

/** Anime l'arme : recul, balancement de la marche et pieces mobiles. */
export function updateWeaponView(dt: number): void {
  if (recoil > 0) recoil = Math.max(0, recoil - dt * RECOIL_RECOVERY);

  if (muzzleFlash) {
    const material = muzzleFlash.material as THREE.MeshBasicMaterial;
    if (material.opacity > 0) material.opacity = Math.max(0, material.opacity - dt * MUZZLE_FADE);
  }

  // Balancement lateral et vertical, cale sur le rythme des pas.
  const bobX = player.bobActive ? Math.sin(player.bobPhase) * 0.015 : 0;
  const bobY = player.bobActive ? Math.abs(Math.cos(player.bobPhase)) * 0.01 : 0;
  weaponGroup.position.set(
    REST_POSITION.x + bobX,
    REST_POSITION.y + bobY - recoil,
    REST_POSITION.z + recoil * 0.5,
  );

  // La lampe respire — 3 % a 0,7 Hz — et vacille de 15 % le temps que le recul
  // retombe. Le vacillement se cale sur `recoil`, deja anime par le tir : une
  // minuterie separee finirait par deriver du geste qu'elle accompagne.
  temperatureActuelle += (temperatureCible - temperatureActuelle)
    * Math.min(1, dt / TEMPERATURE_TAU);
  if (weaponLight) {
    weaponLight.color.copy(LAITON).lerp(VEILLEUSE, temperatureActuelle);
    const breathe = 1 + Math.sin(world.frameNow * 0.0044) * 0.03;
    const muzzleKick = recoil > 0 ? 1 + (recoil / RECOIL_KICK) * 0.15 : 1;
    weaponLight.intensity = WEAPON_LIGHT_INTENSITY * breathe * muzzleKick;
  }

  const context = { firing: input.mouseDown };
  for (let i = 0; i < weaponMeshes.length; i++) {
    const model = WEAPON_MODELS[i];
    if (!model.onFrame) continue;
    // Le barillet du repeteur continue de tourner meme rengaine : on anime
    // toutes les armes, pas seulement celle en main.
    model.onFrame(weaponMeshes[i], dt, i === player.currentWeapon ? context : { firing: false });
  }
}
