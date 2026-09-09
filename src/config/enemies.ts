/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          config/enemies.ts */
/*                                                                            */
/*   Bestiaire. Ajouter un automate = ajouter une entree ici : silhouette,    */
/*   armement et valeur en points sont declaratifs.                          */
/*                                                                            */
/*   L'ordre du tableau fait foi : l'index sert de `subtype` dans les cartes  */
/*   generees comme dessinees. Toujours ajouter en fin de liste.              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG } from './constants';
import type { EnemyType } from '../core/types';

/** Pieces de silhouette optionnelles, montees par createEnemyMesh. */
export type BodyPart = 'hat' | 'cloak';

/** Armes portees en main par les automates. */
export type EnemyWeapon = 'club' | 'repeater' | 'rifle';

export interface EnemyArchetype extends EnemyType {
  parts: BodyPart[];
  weapon: EnemyWeapon;
  /** Hauteur du centre de la tete avant mise a l'echelle du corps. */
  headOffsetY: number;
}

/** Hauteur nominale de la tete sur le modele de base. */
const HEAD_Y = 1.85;

export const ENEMY_TYPES: EnemyArchetype[] = [
  {
    name: 'Automate à rouages',
    health: 80, speed: 2.5, damage: 8, attackRate: 1.5,
    color: 0xb87333, eyeColor: 0xffaa00, scale: 1,
    // Lourd et borne, mais il voit plus loin qu'il ne frappe.
    fovDeg: 140, sightRange: 13,
    score: 100, parts: [], weapon: 'club', headOffsetY: HEAD_Y,
  },
  {
    name: 'Hussard à vapeur',
    health: 50, speed: 4.5, damage: 12, attackRate: 1,
    color: CFG.COLORS.brass, eyeColor: CFG.COLORS.ember, scale: 0.9,
    // Soldat entraine : ne laisse qu'un cone mort dans le dos.
    fovDeg: 160, sightRange: 15,
    score: 200, parts: ['hat'], weapon: 'repeater', headOffsetY: HEAD_Y,
  },
  {
    name: 'Tireur d\'éther',
    health: 35, speed: 5.5, damage: 20, attackRate: 2,
    color: 0x808090, eyeColor: 0x44aaff, scale: 0.85,
    // Cone etroit, portee longue : il reste la menace de loin. Plafonne a
    // CFG.SHOT_ALERT_RANGE, le bruit doit toujours porter au moins aussi loin
    // que la meilleure vue du bestiaire.
    fovDeg: 120, sightRange: 20,
    score: 300, parts: ['cloak'], weapon: 'rifle', headOffsetY: HEAD_Y,
  },
];
