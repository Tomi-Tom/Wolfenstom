/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    gameplay/enemyBatch.ts  */
/*                                                                            */
/*   Rendu instancie du bestiaire. Un maillage par forme unite, une instance  */
/*   par piece d'automate : dix maillages par ennemi et jusqu'a quatre-vingts */
/*   ennemis aux niveaux profonds tenaient le premier poste d'appels de       */
/*   rendu, ils tiennent desormais en six.                                    */
/*                                                                            */
/*   Trois details empechaient l'instanciation, et sont traites ici :         */
/*                                                                            */
/*   - la livree d'archetype et la teinte de l'oeil passent par la couleur    */
/*     d'instance, ce qui evite un lot par archetype ;                        */
/*   - le flash de degats voyage dans un attribut d'instance greffe au        */
/*     nuanceur : `material.emissive` est global au lot, et blanchir tout le  */
/*     bestiaire a chaque balle n'aurait rien signale du tout ;               */
/*   - la barre de vie ne suit pas le cap de l'automate mais la camera : sa   */
/*     matrice est composee a part, et seules les barres visibles sont        */
/*     emises.                                                                */
/*                                                                            */
/*   Contrairement au decor, ces instances bougent : leurs matrices sont      */
/*   reecrites a chaque image, et l'elagage par tronc est coupe puisque la    */
/*   sphere englobante d'un lot ne veut plus rien dire.                       */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { ENEMY_TYPES } from '../config/enemies';
import { camera, scene } from '../core/renderer';
import { enemies } from '../core/state';
import type { Enemy } from '../core/types';
import {
  SHAPE_GEOMETRY, enemyMatrix, pieceMatrix, piecesOf,
  type EnemyPiece, type ShapeKey,
} from './enemyModel';

/** Formes eclairees, seules a porter un flash de degats. */
const LIT_SHAPES: ShapeKey[] = ['box', 'cylinder', 'taper', 'cone'];

/** Capacite initiale d'un lot, doublee des qu'un niveau en demande plus. */
const INITIAL_CAPACITY = 64;

interface Batch {
  shape: ShapeKey;
  mesh: THREE.InstancedMesh;
  /** Attribut d'instance du flash, absent des formes non eclairees. */
  emissive: THREE.InstancedBufferAttribute | null;
  capacity: number;
  /** Instances remplies pour l'image en cours. */
  used: number;
}

const batches = new Map<ShapeKey, Batch>();

/* ---------- Materiaux ---------- */

/**
 * Greffe un flash par instance sur un materiau eclaire.
 *
 * Le nuanceur Lambert additionne un uniforme `emissive` commun a tout le lot.
 * On lui ajoute un attribut d'instance : le seul automate touche blanchit,
 * les autres gardent leur livree. La cle de cache est fixe — le patch est le
 * meme partout, sans quoi Three recompilerait un programme par materiau.
 */
function withInstanceEmissive<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec3 instanceEmissive;
varying vec3 vInstanceEmissive;
${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n\tvInstanceEmissive = instanceEmissive;',
    );
    shader.fragmentShader = `varying vec3 vInstanceEmissive;
${shader.fragmentShader}`.replace(
      'vec3 totalEmissiveRadiance = emissive;',
      'vec3 totalEmissiveRadiance = emissive + vInstanceEmissive;',
    );
  };
  material.customProgramCacheKey = () => 'enemyInstanceEmissive';
  return material;
}

/**
 * Materiau d'une forme. Toujours blanc : c'est la couleur d'instance qui
 * porte la livree, et un materiau deja teinte la multiplierait une seconde
 * fois — le piege qui avait eteint les murs (voir core/tint.ts).
 */
function createMaterial(shape: ShapeKey): THREE.Material {
  // La cape est le seul element translucide du bestiaire. Un lot transparent
  // est trie comme un tout : deux capes qui se recouvrent peuvent passer dans
  // le desordre, ce qui ne se voit pas a 0,7 d'opacite.
  if (shape === 'cone') {
    return withInstanceEmissive(new THREE.MeshLambertMaterial({
      color: 0xffffff, transparent: true, opacity: 0.7,
    }));
  }
  // L'oeil et la barre de vie ne recoivent pas de lumiere : ils restent
  // lisibles dans le noir, et le flash de degats ne les atteint pas.
  if (shape === 'sphere' || shape === 'plane') {
    return new THREE.MeshBasicMaterial({ color: 0xffffff });
  }
  return withInstanceEmissive(new THREE.MeshLambertMaterial({ color: 0xffffff }));
}

/* ---------- Lots ---------- */

function createBatch(shape: ShapeKey, capacity: number): Batch {
  const geometry = SHAPE_GEOMETRY[shape]();
  const mesh = new THREE.InstancedMesh(geometry, createMaterial(shape), capacity);
  // Les instances bougent a chaque image : la sphere englobante calculee a la
  // construction ne decrirait plus rien, et l'elagage ferait disparaitre le
  // bestiaire entier des que le lot sortirait de son ancienne emprise.
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

  let emissive: THREE.InstancedBufferAttribute | null = null;
  if (LIT_SHAPES.includes(shape)) {
    emissive = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    emissive.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('instanceEmissive', emissive);
  }

  scene.add(mesh);
  return { shape, mesh, emissive, capacity, used: 0 };
}

/** Retrouve le lot d'une forme, en l'ouvrant a la premiere demande. */
function batchOf(shape: ShapeKey): Batch {
  const existing = batches.get(shape);
  if (existing) return existing;
  const batch = createBatch(shape, INITIAL_CAPACITY);
  batches.set(shape, batch);
  return batch;
}

/**
 * Garantit qu'un lot peut recevoir `needed` instances. Le tampon d'instances
 * a une taille figee : depasser sa capacite demande un nouveau maillage.
 */
function ensureCapacity(batch: Batch, needed: number): Batch {
  if (needed <= batch.capacity) return batch;

  let capacity = batch.capacity;
  while (capacity < needed) capacity *= 2;

  scene.remove(batch.mesh);
  batch.mesh.dispose();
  batch.mesh.geometry.dispose();
  (batch.mesh.material as THREE.Material).dispose();

  const grown = createBatch(batch.shape, capacity);
  batches.set(batch.shape, grown);
  return grown;
}

/* ---------- Silhouettes ---------- */

/** Pieces par archetype, assemblees une fois pour toutes. */
const piecesCache = new Map<number, EnemyPiece[]>();

function piecesFor(subtype: number): EnemyPiece[] {
  const cached = piecesCache.get(subtype);
  if (cached) return cached;
  const pieces = piecesOf(ENEMY_TYPES[subtype]);
  piecesCache.set(subtype, pieces);
  return pieces;
}

/* ---------- Mise a jour ---------- */

const modelMatrix = new THREE.Matrix4();
const localMatrix = new THREE.Matrix4();
const instanceMatrix = new THREE.Matrix4();
const barMatrix = new THREE.Matrix4();
const barLocalMatrix = new THREE.Matrix4();
const barPosition = new THREE.Vector3();
const barQuaternion = new THREE.Quaternion();
const barScale = new THREE.Vector3();
const lookMatrix = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const pieceTint = new THREE.Color();

/** Fond de la barre de vie, sur lequel le remplissage se detache. */
const HEALTH_BAR_BACK = new THREE.Color(0x1a1208);

/** Couleur d'une piece pour un automate donne. */
function colorOf(piece: EnemyPiece, enemy: Enemy): THREE.Color {
  if (piece.color === 'eye') return enemy.eyeColor;
  if (piece.color === 'archetype') return enemy.bodyColor;
  return pieceTint.setHex(piece.color);
}

/**
 * Barre de vie : au-dessus de la tete, tournee vers la camera.
 *
 * `depth` separe le remplissage de son fond. Appliquer le meme decalage aux
 * deux les laissait coplanaires, et le remplissage disparaissait par
 * intermittence selon l'angle de vue.
 */
function barMatrixOf(
  enemy: Enemy, width: number, offsetX: number, depth: number,
): THREE.Matrix4 {
  barPosition.set(enemy.x, enemy.y + 2.6 * enemy.scale, enemy.z);
  // La barre regarde la camera : son +Z local, la face avant du plan, pointe
  // vers elle. L'ordre des deux premiers arguments est celui qu'`Object3D`
  // emploie pour un objet ordinaire — l'ordre camera, inverse, retournerait la
  // barre et l'elagage des faces arriere la rendrait invisible.
  lookMatrix.lookAt(camera.position, barPosition, UP);
  barQuaternion.setFromRotationMatrix(lookMatrix);
  barMatrix.compose(
    barPosition,
    barQuaternion,
    barScale.set(enemy.scale, enemy.scale, enemy.scale),
  );
  // Largeur et decalage se posent dans le repere de la barre, apres l'avoir
  // orientee : le remplissage se vide vers la gauche, pas vers la camera.
  return barMatrix.multiply(
    barLocalMatrix.compose(
      barPosition.set(offsetX, 0, depth),
      barQuaternion.identity(),
      barScale.set(width, 0.1, 1),
    ),
  );
}

/** Vrai si la barre de vie de cet automate doit etre dessinee. */
function showsHealthBar(enemy: Enemy): boolean {
  return enemy.hbShowTimer > 0 && enemy.state !== 'dead';
}

/** Compte les instances necessaires par forme pour l'image en cours. */
function countInstances(): Map<ShapeKey, number> {
  const counts = new Map<ShapeKey, number>();
  const add = (shape: ShapeKey, n: number) => counts.set(shape, (counts.get(shape) ?? 0) + n);

  for (const enemy of enemies) {
    for (const piece of piecesFor(enemy.subtype)) add(piece.shape, 1);
    // Fond et remplissage : deux plans par barre affichee.
    if (showsHealthBar(enemy)) add('plane', 2);
  }
  return counts;
}

/** Ecrit une instance dans un lot. */
function push(batch: Batch, matrix: THREE.Matrix4, color: THREE.Color, emissive: THREE.Color | null): void {
  const index = batch.used++;
  batch.mesh.setMatrixAt(index, matrix);
  batch.mesh.setColorAt(index, color);
  if (!batch.emissive) return;
  const e = emissive;
  batch.emissive.setXYZ(index, e ? e.r : 0, e ? e.g : 0, e ? e.b : 0);
}

/**
 * Reporte l'etat des automates dans les lots. Appelee une fois par image,
 * apres que tout le monde a bouge.
 */
export function syncEnemyBatches(): void {
  const counts = countInstances();
  for (const [shape, needed] of counts) ensureCapacity(batchOf(shape), needed);
  for (const batch of batches.values()) batch.used = 0;

  for (const enemy of enemies) {
    enemyMatrix(enemy.x, enemy.y, enemy.z, enemy.facing, enemy.tilt, enemy.scale, modelMatrix);

    for (const piece of piecesFor(enemy.subtype)) {
      const batch = batchOf(piece.shape);
      pieceMatrix(piece, localMatrix);
      instanceMatrix.multiplyMatrices(modelMatrix, localMatrix);
      // L'oeil est en materiau non eclaire : le flash ne l'atteint pas, ce qui
      // le laisse lisible comme temoin d'etat au moment du tir.
      push(batch, instanceMatrix, colorOf(piece, enemy), enemy.flash);
    }

    if (!showsHealthBar(enemy)) continue;
    const bar = batchOf('plane');
    push(bar, barMatrixOf(enemy, 1, 0, 0), HEALTH_BAR_BACK, null);
    const pct = Math.max(0, Math.min(1, enemy.health / enemy.maxHealth));
    push(bar, barMatrixOf(enemy, pct, -(1 - pct) * 0.5, 0.002), enemy.hbColor, null);
  }

  for (const batch of batches.values()) {
    batch.mesh.count = batch.used;
    // Un lot vide couterait quand meme son appel de rendu : entre deux vagues
    // d'arene, ou quand aucune barre de vie n'est affichee, c'est tout ce qui
    // resterait du bestiaire.
    batch.mesh.visible = batch.used > 0;
    batch.mesh.instanceMatrix.needsUpdate = true;
    if (batch.mesh.instanceColor) batch.mesh.instanceColor.needsUpdate = true;
    if (batch.emissive) batch.emissive.needsUpdate = true;
  }
}

/**
 * Oublie les lots au demontage d'un niveau.
 *
 * Rien a liberer ici : les maillages appartiennent a la scene, que clearLevel
 * vide et dont il libere geometries et materiaux.
 */
export function clearEnemyBatches(): void {
  batches.clear();
}
