/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    gameplay/enemyModel.ts  */
/*                                                                            */
/*   Silhouette des automates, decrite en pieces plutot qu'assemblee en       */
/*   maillages. Chaque piece nomme une forme unite, une matrice locale et une */
/*   couleur : gameplay/enemyBatch.ts en tire un maillage instancie par forme */
/*   et le bestiaire entier tient en six appels de rendu.                     */
/*                                                                            */
/*   Aucune dependance a la scene : la geometrie des pieces et la composition */
/*   des matrices se verifient hors navigateur (scripts/check-enemies.ts).    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import type { EnemyArchetype } from '../config/enemies';
import { facingToRotationY } from '../core/angles';

/**
 * Formes unite dont tout le bestiaire est fait. Une piece n'existe que comme
 * l'une d'elles mise a l'echelle : deux boites de tailles differentes
 * partagent le meme lot, ce que `scripts/check-batches.ts` verifie deja pour
 * le decor.
 *
 * `taper` est le tronc de cone des couvre-chefs et des canons de fusil, dont
 * le rayon haut vaut huit dixiemes du rayon bas.
 */
export type ShapeKey = 'box' | 'cylinder' | 'taper' | 'cone' | 'sphere' | 'plane';

/** Rapport des rayons du tronc de cone, commun a toutes les pieces coniques. */
export const TAPER_RATIO = 0.8;

/** Construit la geometrie unite d'une forme. */
export const SHAPE_GEOMETRY: Record<ShapeKey, () => THREE.BufferGeometry> = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  cylinder: () => new THREE.CylinderGeometry(1, 1, 1, 8),
  taper: () => new THREE.CylinderGeometry(TAPER_RATIO, 1, 1, 8),
  cone: () => new THREE.ConeGeometry(1, 1, 6),
  sphere: () => new THREE.SphereGeometry(1, 6, 6),
  plane: () => new THREE.PlaneGeometry(1, 1),
};

/**
 * D'ou une piece tire sa couleur. Les teintes fixes sont posees une fois pour
 * toutes ; `archetype` suit la livree de l'automate, et `eye` est reecrite a
 * chaque image — c'est le temoin d'etat.
 */
export type PieceColor = number | 'archetype' | 'eye';

/** Une piece de silhouette, dans le repere du modele avant mise a l'echelle. */
export interface EnemyPiece {
  shape: ShapeKey;
  offset: [number, number, number];
  /** Rotation locale en Euler XYZ ; absente vaut aucune rotation. */
  rotation?: [number, number, number];
  scale: [number, number, number];
  color: PieceColor;
}

/** Point d'attache de l'arme, sur l'epaule droite. */
const ARM: [number, number, number] = [0.45, 0.7, 0.2];

/** Decale une position par rapport au point d'attache de l'arme. */
function onArm(dx: number, dy: number, dz: number): [number, number, number] {
  return [ARM[0] + dx, ARM[1] + dy, ARM[2] + dz];
}

/** Pieces de l'arme tenue en main. */
function weaponPieces(weapon: EnemyArchetype['weapon']): EnemyPiece[] {
  if (weapon === 'club') {
    return [{
      shape: 'cylinder',
      offset: onArm(0, 0, 0),
      rotation: [Math.PI / 4, 0, 0],
      scale: [0.03, 0.5, 0.03],
      color: CFG.COLORS.brass,
    }];
  }
  if (weapon === 'repeater') {
    return [
      { shape: 'box', offset: onArm(0, 0, 0.15), scale: [0.06, 0.06, 0.4], color: CFG.COLORS.brass },
      { shape: 'box', offset: onArm(0, 0, -0.05), scale: [0.08, 0.1, 0.2], color: 0x2a1a08 },
    ];
  }
  return [
    {
      shape: 'taper',
      offset: onArm(0, 0, 0.25),
      rotation: [Math.PI / 2, 0, 0],
      scale: [0.025, 0.7, 0.025],
      color: 0x808090,
    },
    { shape: 'box', offset: onArm(0, 0, -0.1), scale: [0.06, 0.08, 0.25], color: 0x1a1208 },
    { shape: 'cylinder', offset: onArm(0, 0.05, 0.2), scale: [0.02, 0.12, 0.02], color: CFG.COLORS.copper },
  ];
}

/**
 * Silhouette complete d'un archetype.
 *
 * L'ordre n'a pas d'importance au rendu — chaque piece porte sa matrice — mais
 * il suit celui de l'ancien assemblage, pour que la lecture reste la meme.
 */
export function piecesOf(type: EnemyArchetype): EnemyPiece[] {
  const pieces: EnemyPiece[] = [
    { shape: 'box', offset: [0, 0.9, 0], scale: [0.8, 1.4, 0.6], color: 'archetype' },
    { shape: 'box', offset: [0, type.headOffsetY, 0], scale: [0.5, 0.5, 0.5], color: 'archetype' },
    // L'oeil reste en materiau non eclaire : il rougeoie sans coûter de
    // lumiere, et echappe au flash de degats — c'est ce qui le garde lisible.
    { shape: 'sphere', offset: [0, type.headOffsetY, 0.26], scale: [0.08, 0.08, 0.08], color: 'eye' },
  ];

  if (type.parts.includes('hat')) {
    pieces.push(
      { shape: 'taper', offset: [0, 2.3, 0], scale: [0.25, 0.4, 0.25], color: 0x1a1a1a },
      { shape: 'cylinder', offset: [0, 2.1, 0], scale: [0.35, 0.05, 0.35], color: 0x1a1a1a },
    );
  }
  if (type.parts.includes('cloak')) {
    pieces.push({ shape: 'cone', offset: [0, 0.9, 0], scale: [0.7, 1.8, 0.7], color: 0x303035 });
  }

  for (const side of [-0.15, 0.15]) {
    pieces.push({ shape: 'box', offset: [side, 0.25, 0], scale: [0.25, 0.5, 0.25], color: 0x1a1208 });
  }

  pieces.push(...weaponPieces(type.weapon));
  return pieces;
}

/* ---------- Composition des matrices ---------- */

const piecePosition = new THREE.Vector3();
const pieceQuaternion = new THREE.Quaternion();
const pieceScale = new THREE.Vector3();
const pieceEuler = new THREE.Euler();

/** Matrice locale d'une piece, dans le repere du modele. */
export function pieceMatrix(piece: EnemyPiece, out = new THREE.Matrix4()): THREE.Matrix4 {
  const [rx, ry, rz] = piece.rotation ?? [0, 0, 0];
  pieceEuler.set(rx, ry, rz);
  return out.compose(
    piecePosition.set(...piece.offset),
    pieceQuaternion.setFromEuler(pieceEuler),
    pieceScale.set(...piece.scale),
  );
}

const modelEuler = new THREE.Euler();
const modelPosition = new THREE.Vector3();
const modelQuaternion = new THREE.Quaternion();
const modelScale = new THREE.Vector3();

/**
 * Matrice monde d'un automate : c'est elle que chaque piece prolonge.
 *
 * `facing` est le cap logique, en convention (sin, -cos) ; l'avant du modele
 * etant +Z, il passe par `facingToRotationY`. `tilt` est la bascule de la
 * chute, appliquee avant le cap comme le faisait l'Euler XYZ du groupe.
 */
export function enemyMatrix(
  x: number, y: number, z: number, facing: number, tilt: number, scale: number,
  out = new THREE.Matrix4(),
): THREE.Matrix4 {
  modelEuler.set(tilt, facingToRotationY(facing), 0, 'XYZ');
  return out.compose(
    modelPosition.set(x, y, z),
    modelQuaternion.setFromEuler(modelEuler),
    modelScale.setScalar(scale),
  );
}
