/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       gameplay/pickups.ts  */
/*                                                                            */
/*   Objets a ramasser. Chaque type est decrit dans PICKUPS : sa silhouette,  */
/*   sa hauteur de flottaison et son effet. En ajouter un = ajouter une       */
/*   entree, sans toucher au reste du jeu.                                    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG, WEAPONS } from '../config/constants';
import { playSound } from '../engine/audio/sfx';
import { scene } from '../core/renderer';
import { consumeEntity, game, pickups, player, world } from '../core/state';
import { disposeObject3D } from '../core/utils';
import type { Pickup, PickupType } from '../core/types';
import { showMessage } from '../ui/messages';

interface PickupDef {
  /** Construit la silhouette de l'objet. */
  build: () => THREE.Object3D;
  /** Altitude autour de laquelle l'objet flotte. */
  hoverY: number;
  /**
   * Applique l'effet. Renvoie `false` pour laisser l'objet au sol — utile
   * quand le joueur est deja au maximum et n'en tirerait aucun benefice.
   * Renvoie `'deferred'` quand une interface doit trancher avant la collecte.
   */
  collect: (pickup: Pickup) => boolean | 'deferred';
}

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
const basic = (color: number) => new THREE.MeshBasicMaterial({ color });

export const PICKUPS: Record<PickupType, PickupDef> = {
  /** Trousse de soin : caisse de laiton frappee d'une croix rouge. */
  health: {
    hoverY: 0.3,
    build: () => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6), lambert(CFG.COLORS.brass));
      const horizontal = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.1), basic(0xcc2200));
      horizontal.position.y = 0.21;
      crate.add(horizontal);
      const vertical = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.3), basic(0xcc2200));
      vertical.position.y = 0.21;
      crate.add(vertical);
      return crate;
    },
    collect: () => {
      if (player.health >= CFG.MAX_HEALTH) return false;
      player.health = Math.min(CFG.MAX_HEALTH, player.health + CFG.HEALTH_PICKUP_AMOUNT);
      showMessage(`+${CFG.HEALTH_PICKUP_AMOUNT} PV`);
      return true;
    },
  },

  /** Caisse de munitions : recharge l'arme en main. */
  ammo: {
    hoverY: 0.3,
    build: () => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.5), lambert(0x2a2018));
      for (let i = -1; i <= 1; i++) {
        const round = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 0.15, 6), lambert(CFG.COLORS.brass),
        );
        round.position.set(i * 0.1, 0.25, 0);
        crate.add(round);
      }
      return crate;
    },
    collect: () => {
      const index = player.currentWeapon;
      const max = WEAPONS[index].ammoMax;
      if (player.ammo[index] >= max) return false;
      player.ammo[index] = Math.min(
        max, player.ammo[index] + Math.ceil(max / CFG.AMMO_PICKUP_DIVISOR),
      );
      showMessage('+MUNITIONS');
      return true;
    },
  },

  /** Arme au sol : ouvre l'ecran de comparaison avant de trancher. */
  weapon: {
    hoverY: 0.3,
    build: () => new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.3, 0.4),
      new THREE.MeshLambertMaterial({
        color: CFG.COLORS.copper,
        emissive: CFG.COLORS.brass,
        emissiveIntensity: 0.2,
      }),
    ),
    collect: (pickup) => {
      world.pendingWeaponSwap = { pickup, weaponId: pickup.extra ?? 0 };
      return 'deferred';
    },
  },

  /** Cle de laiton : ouvre les grilles verrouillees. */
  key: {
    hoverY: 1.2,
    build: () => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 16), basic(CFG.COLORS.gold));
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), basic(CFG.COLORS.brass));
      shaft.position.y = -0.2;
      ring.add(shaft);
      return ring;
    },
    collect: () => {
      player.keys++;
      showMessage('CLÉ DE LAITON RÉCUPÉRÉE');
      return true;
    },
  },
};

/** Fait apparaitre un objet a ramasser. `extra` porte l'arme pour le type weapon. */
export function spawnPickup(
  type: PickupType, x: number, z: number, extra?: number, origin?: number,
): void {
  const def = PICKUPS[type];
  if (!def) {
    console.error(`[Wolfenstom3D] Type de ramassage inconnu : ${type}`);
    return;
  }

  const group = new THREE.Group();
  group.add(def.build());
  group.position.set(x, def.hoverY, z);
  scene.add(group);

  // La lueur de la cle vit dans la scene, pas dans le groupe : la retirer au
  // ramassage ferait varier le nombre de lumieres, et le moteur recompilerait
  // tous ses programmes en plein jeu. Elle s'eteint sur place.
  let glow: THREE.PointLight | null = null;
  if (type === 'key') {
    glow = new THREE.PointLight(CFG.COLORS.gold, 40, 6);
    glow.position.set(x, def.hoverY, z);
    scene.add(glow);
  }

  pickups.push({
    mesh: group,
    type,
    extra,
    x,
    z,
    // Dephasage initial pour que les objets ne flottent pas a l'unisson.
    bobPhase: Math.random() * Math.PI * 2,
    collected: false,
    ...(glow ? { glow } : {}),
    ...(origin === undefined ? {} : { origin }),
  });
}

export function disposePickup(pickup: Pickup): void {
  disposeObject3D(pickup.mesh);
  // La lueur reste en scene, eteinte : c'est son retrait qui couterait cher.
  if (pickup.glow) pickup.glow.intensity = 0;
}

/** Applique l'effet d'un objet et le retire du niveau. */
export function collectPickup(pickup: Pickup): void {
  const result = PICKUPS[pickup.type].collect(pickup);
  if (result === false) return;
  if (result === 'deferred') return;

  pickup.collected = true;
  // Un objet ramasse ne se repose pas sur l'etage quand on y revient.
  consumeEntity(pickup.origin);
  disposePickup(pickup);
  playSound('pickup');
  game.score += CFG.PICKUP_SCORE;
}

/** Fait flotter les objets et declenche le ramassage au contact. */
export function updatePickups(dt: number): void {
  for (const pickup of pickups) {
    if (pickup.collected) continue;
    pickup.bobPhase += dt * 2;
    pickup.mesh.position.y = PICKUPS[pickup.type].hoverY + Math.sin(pickup.bobPhase) * 0.1;
    pickup.mesh.rotation.y += dt;

    const dx = pickup.x - player.x;
    const dz = pickup.z - player.z;
    if (dx * dx + dz * dz < CFG.PICKUP_RADIUS_SQ) collectPickup(pickup);
  }
}
