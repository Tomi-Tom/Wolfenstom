/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        weapons/models.ts   */
/*                                                                            */
/*   Modeles 3D des armes et leurs animations. Un seul modele par arme sert   */
/*   a la fois a la vue subjective et a l'apercu de l'ecran d'echange, ou il  */
/*   est simplement agrandi.                                                  */
/*                                                                            */
/*   Ajouter une arme = ajouter une entree dans WEAPON_MODELS, dans le meme   */
/*   ordre que WEAPONS.                                                       */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { damp } from '../core/utils';

/** Grossissement applique au modele dans l'apercu de l'ecran d'echange. */
export const PREVIEW_SCALE = 1.4;

/** Contexte fourni aux animations par image. */
export interface WeaponAnimContext {
  /** Vrai tant que le joueur maintient la detente. */
  firing: boolean;
}

export interface WeaponModel {
  /** Construit le modele, a l'echelle de la vue subjective. */
  build: () => THREE.Group;
  /** Reaction ponctuelle au tir. */
  onFire?: (group: THREE.Group) => void;
  /** Animation continue. */
  onFrame?: (group: THREE.Group, dt: number, ctx: WeaponAnimContext) => void;
}

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
const basic = (color: number) => new THREE.MeshBasicMaterial({ color });

/** Nombre de canons du barillet du repeteur. */
const REPEATER_BARRELS = 4;
const REPEATER_RADIUS = 0.06;

/** Dispose les canons du barillet a l'angle courant. */
function layoutRepeaterBarrels(group: THREE.Group, angle: number): void {
  for (let i = 0; i < REPEATER_BARRELS; i++) {
    const barrel = group.children[i];
    if (!barrel) return;
    const a = angle + (i / REPEATER_BARRELS) * Math.PI * 2;
    barrel.position.x = Math.cos(a) * REPEATER_RADIUS;
    barrel.position.y = Math.sin(a) * REPEATER_RADIUS;
  }
}

export const WEAPON_MODELS: WeaponModel[] = [
  /* -- Aether Pistol : le chien se releve a chaque tir. -- */
  {
    build: () => {
      const group = new THREE.Group();

      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.5), lambert(CFG.COLORS.brass));
      barrel.position.z = -0.15;
      group.add(barrel);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.35), lambert(0x2a1a08));
      body.position.set(0, -0.05, 0.05);
      group.add(body);

      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, 0.12), lambert(0x1a1008));
      grip.position.set(0, -0.22, 0.12);
      grip.rotation.x = 0.3;
      group.add(grip);

      const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.04), lambert(CFG.COLORS.copper));
      hammer.position.set(0, 0.08, 0.2);
      group.add(hammer);
      group.userData.hammer = hammer;

      return group;
    },
    onFire: (group) => {
      const hammer = group.userData.hammer as THREE.Mesh | undefined;
      if (hammer) hammer.rotation.x = -0.5;
    },
    onFrame: (group, dt) => {
      const hammer = group.userData.hammer as THREE.Mesh | undefined;
      // Retour progressif du chien vers sa position de repos.
      if (hammer) hammer.rotation.x *= damp(0.9, dt);
    },
  },

  /* -- Steam Repeater : barillet qui tourne pendant le tir. -- */
  {
    build: () => {
      const group = new THREE.Group();

      for (let i = 0; i < REPEATER_BARRELS; i++) {
        const barrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), lambert(CFG.COLORS.brass),
        );
        barrel.rotation.x = Math.PI / 2;
        barrel.position.z = -0.2;
        group.add(barrel);
      }
      layoutRepeaterBarrels(group, 0);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.4), lambert(0x2a1a08));
      body.position.set(0, -0.05, 0.1);
      group.add(body);

      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.1), lambert(0x1a1008));
      grip.position.set(0, -0.2, 0.15);
      group.add(grip);

      group.userData.spinAngle = 0;
      return group;
    },
    onFire: (group) => {
      group.userData.spinAngle = (group.userData.spinAngle as number) + 0.8;
    },
    onFrame: (group, dt, ctx) => {
      if (ctx.firing) group.userData.spinAngle = (group.userData.spinAngle as number) + dt * 20;
      layoutRepeaterBarrels(group, group.userData.spinAngle as number);
    },
  },

  /* -- Void Cannon : masse inerte, aucune piece mobile. -- */
  {
    build: () => {
      const group = new THREE.Group();

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.12, 0.7, 8), lambert(0x1a1a20),
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = -0.15;
      group.add(barrel);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.2, 0.4), lambert(0x15100a));
      body.position.set(0, -0.05, 0.2);
      group.add(body);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.1, 0.015, 8, 16), basic(CFG.COLORS.ember),
      );
      ring.position.z = -0.45;
      group.add(ring);

      return group;
    },
  },
];

/** Construit le modele d'apercu d'une arme, agrandi pour l'ecran d'echange. */
export function buildPreviewModel(weaponId: number): THREE.Group {
  const model = WEAPON_MODELS[weaponId] ?? WEAPON_MODELS[0];
  const group = model.build();
  group.scale.setScalar(PREVIEW_SCALE);
  return group;
}
