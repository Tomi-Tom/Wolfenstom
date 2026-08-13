/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    scripts/check-enemies.ts */
/*                                                                            */
/*   Verifications du bestiaire instancie, hors navigateur.                   */
/*                                                                            */
/*   Passer d'un assemblage de maillages a des pieces posees par matrice ne   */
/*   leve aucune erreur quand il derape : l'automate garde sa place mais      */
/*   perd un bras, grandit d'un dixieme ou regarde a l'oppose de ce qu'il     */
/*   vise. La reference ci-dessous reconstruit la silhouette a l'ancienne,    */
/*   maillage par maillage, et chaque piece doit occuper exactement le meme   */
/*   volume.                                                                  */
/*                                                                            */
/*   Usage: npm run check:enemies                                             */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../src/config/constants';
import { ENEMY_TYPES, type EnemyArchetype } from '../src/config/enemies';
import { SHAPE_GEOMETRY, enemyMatrix, pieceMatrix, piecesOf } from '../src/gameplay/enemyModel';

let failures = 0;

function check(label: string, passed: boolean, detail = ''): void {
  if (!passed) failures++;
  const mark = passed ? 'ok  ' : 'ECHEC';
  console.log(`  ${mark} ${label}${detail ? ` — ${detail}` : ''}`);
}

/* ---------- Silhouette de reference ---------- */

/**
 * Le modele tel qu'il etait assemble avant l'instanciation : un maillage par
 * piece, dans un groupe. Recopie ici volontairement — une reference qui
 * importerait le code teste ne prouverait rien.
 */
function referenceModel(type: EnemyArchetype): THREE.Group {
  const group = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, place: (m: THREE.Mesh) => void): void => {
    const mesh = new THREE.Mesh(geometry);
    place(mesh);
    group.add(mesh);
  };

  add(new THREE.BoxGeometry(0.8, 1.4, 0.6), (m) => { m.position.y = 0.9; });
  add(new THREE.BoxGeometry(0.5, 0.5, 0.5), (m) => { m.position.y = type.headOffsetY; });
  add(new THREE.SphereGeometry(0.08, 6, 6), (m) => m.position.set(0, type.headOffsetY, 0.26));

  if (type.parts.includes('hat')) {
    add(new THREE.CylinderGeometry(0.2, 0.25, 0.4, 8), (m) => { m.position.y = 2.3; });
    add(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 8), (m) => { m.position.y = 2.1; });
  }
  if (type.parts.includes('cloak')) {
    add(new THREE.ConeGeometry(0.7, 1.8, 6), (m) => { m.position.y = 0.9; });
  }
  for (const offset of [-0.15, 0.15]) {
    add(new THREE.BoxGeometry(0.25, 0.5, 0.25), (m) => m.position.set(offset, 0.25, 0));
  }

  const arm = new THREE.Group();
  arm.position.set(0.45, 0.7, 0.2);
  const armAdd = (geometry: THREE.BufferGeometry, place: (m: THREE.Mesh) => void): void => {
    const mesh = new THREE.Mesh(geometry);
    place(mesh);
    arm.add(mesh);
  };
  if (type.weapon === 'club') {
    armAdd(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), (m) => { m.rotation.x = Math.PI / 4; });
  } else if (type.weapon === 'repeater') {
    armAdd(new THREE.BoxGeometry(0.06, 0.06, 0.4), (m) => { m.position.z = 0.15; });
    armAdd(new THREE.BoxGeometry(0.08, 0.1, 0.2), (m) => { m.position.z = -0.05; });
  } else {
    armAdd(new THREE.CylinderGeometry(0.02, 0.025, 0.7, 6), (m) => {
      m.rotation.x = Math.PI / 2;
      m.position.z = 0.25;
    });
    armAdd(new THREE.BoxGeometry(0.06, 0.08, 0.25), (m) => { m.position.z = -0.1; });
    armAdd(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 6), (m) => m.position.set(0, 0.05, 0.2));
  }
  group.add(arm);

  group.scale.setScalar(type.scale);
  group.updateMatrixWorld(true);
  return group;
}

/** Volume occupe par une geometrie, une fois placee dans le monde. */
function worldBox(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.Box3 {
  const moved = geometry.clone().applyMatrix4(matrix);
  moved.computeBoundingBox();
  return moved.boundingBox!;
}

/** Ecart maximal entre deux volumes, coin par coin. */
function boxDelta(a: THREE.Box3, b: THREE.Box3): number {
  return Math.max(
    Math.abs(a.min.x - b.min.x), Math.abs(a.min.y - b.min.y), Math.abs(a.min.z - b.min.z),
    Math.abs(a.max.x - b.max.x), Math.abs(a.max.y - b.max.y), Math.abs(a.max.z - b.max.z),
  );
}

console.log('\nSilhouette identique a l\'ancien assemblage');

const local = new THREE.Matrix4();
for (const type of ENEMY_TYPES) {
  const reference = referenceModel(type);
  const referenceMeshes: THREE.Mesh[] = [];
  reference.traverse((o) => { if ((o as THREE.Mesh).isMesh) referenceMeshes.push(o as THREE.Mesh); });

  const pieces = piecesOf(type);
  check(`${type.name} : autant de pieces que de maillages`,
    pieces.length === referenceMeshes.length, `${pieces.length} pour ${referenceMeshes.length}`);

  // Le modele est pris a l'origine, sans rotation : le cap PI est celui que
  // `facingToRotationY` annule, ce qui laisse la reference libre de toute
  // convention d'orientation — elle est verifiee a part, plus bas.
  const model = enemyMatrix(0, 0, 0, Math.PI, 0, type.scale);

  // Chaque piece doit retrouver un maillage de reference au meme endroit ; on
  // apparie par volume plutot que par ordre, qui n'a aucune importance.
  const unmatched = [...referenceMeshes];
  let worst = 0;
  for (const piece of pieces) {
    const box = worldBox(
      SHAPE_GEOMETRY[piece.shape](),
      local.multiplyMatrices(model, pieceMatrix(piece)),
    );
    let bestIndex = -1;
    let bestDelta = Infinity;
    unmatched.forEach((mesh, index) => {
      const delta = boxDelta(box, worldBox(mesh.geometry, mesh.matrixWorld));
      if (delta < bestDelta) { bestDelta = delta; bestIndex = index; }
    });
    worst = Math.max(worst, bestDelta);
    if (bestIndex >= 0) unmatched.splice(bestIndex, 1);
  }
  // Le seuil laisse passer les arrondis d'un tampon en float32, et le demi
  // degre de decalage des pieces rondes ramenees de six a huit segments — un
  // canon de fusil de deux centiemes d'unite de rayon.
  check(`${type.name} : chaque piece occupe le volume de son maillage`,
    worst < 0.01, `ecart max ${worst.toExponential(2)}`);
  check(`${type.name} : aucun maillage sans piece`, unmatched.length === 0,
    `${unmatched.length} orphelin(s)`);
}

/* ---------- Nombre de lots ---------- */

console.log('\nNombre de lots');
{
  const shapes = new Set(ENEMY_TYPES.flatMap((type) => piecesOf(type).map((p) => p.shape)));
  // Le decompte ne doit dependre ni du nombre d'automates ni du nombre
  // d'archetypes : c'est tout l'interet du lot par forme.
  check('le bestiaire entier tient en peu de formes', shapes.size <= 6, `${shapes.size} formes`);
  const pieceCount = ENEMY_TYPES.reduce((sum, type) => sum + piecesOf(type).length, 0);
  check('plus de pieces que de formes — le regroupement sert a quelque chose',
    pieceCount > shapes.size * 2, `${pieceCount} pieces pour ${shapes.size} formes`);
}

/* ---------- Orientation ---------- */

console.log('\nOrientation du modele');
// Meme convention que le cone de vision : l'avant du modele doit suivre
// (sin, -cos), sans quoi l'automate montre son dos a ce qu'il vise.
{
  const forward = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  let worst = 0;
  for (const facing of [0, 1.2, -2.4, Math.PI, 6.5]) {
    enemyMatrix(3, 0, -7, facing, 0, 1, matrix);
    // Colonne Z de la matrice : l'avant local +Z, exprime dans le monde.
    forward.set(matrix.elements[8], matrix.elements[9], matrix.elements[10]).normalize();
    worst = Math.max(worst,
      Math.abs(forward.x - Math.sin(facing)), Math.abs(forward.z - -Math.cos(facing)));
  }
  check('l\'avant du modele suit (sin, -cos)', worst < 1e-12, `ecart max ${worst.toExponential(1)}`);
}

console.log('\nPlacement dans le monde');
{
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  enemyMatrix(12.5, 0, -3.25, 1, 0, 0.85, matrix).decompose(position, quaternion, scale);
  check('la translation est celle de l\'automate',
    Math.abs(position.x - 12.5) < 1e-9 && Math.abs(position.z + 3.25) < 1e-9);
  check('l\'echelle est celle de l\'archetype', Math.abs(scale.x - 0.85) < 1e-9);

  // La tete sert de cible aux tirs a la tete : sa hauteur monde doit rester
  // celle que `headY` annonce, mise a l'echelle comprise.
  for (const type of ENEMY_TYPES) {
    const head = piecesOf(type)[1];
    const box = worldBox(
      SHAPE_GEOMETRY[head.shape](),
      local.multiplyMatrices(enemyMatrix(0, 0, 0, Math.PI, 0, type.scale, matrix), pieceMatrix(head)),
    );
    const center = (box.min.y + box.max.y) / 2;
    const headY = type.headOffsetY * type.scale;
    check(`${type.name} : la tete est a la hauteur annoncee par headY`,
      Math.abs(center - headY) < 1e-6, `${center.toFixed(4)} pour ${headY.toFixed(4)}`);
  }
}

console.log('\nEffondrement');
{
  // L'epave s'enfonce et bascule. La reference est un Object3D pose comme le
  // faisait l'ancien groupe : c'est bien le meme empilement T . Rx . Ry . S
  // qu'il faut retrouver, et non un triplet d'angles, qu'une decomposition
  // peut rendre sur une autre branche.
  const wreck = new THREE.Object3D();
  wreck.position.set(4, -1.2, -2);
  wreck.rotation.x = 0.5;
  wreck.rotation.y = Math.PI - 0.4;
  wreck.scale.setScalar(0.9);
  wreck.updateMatrix();

  const matrix = enemyMatrix(4, -1.2, -2, 0.4, 0.5, 0.9);
  let worst = 0;
  for (let i = 0; i < 16; i++) {
    worst = Math.max(worst, Math.abs(matrix.elements[i] - wreck.matrix.elements[i]));
  }
  check('la matrice d\'une epave est celle de l\'ancien groupe', worst < 1e-12,
    `ecart max ${worst.toExponential(1)}`);
}

console.log('\nCoherence du bestiaire');
// Le corps mesure 1,4 unite a partir de 0,2 : la tete doit rester dessus.
for (const type of ENEMY_TYPES) {
  check(`${type.name} : la tete surmonte le corps`,
    type.headOffsetY > 1.6, `${type.headOffsetY}`);
  check(`${type.name} : la livree et l'oeil se distinguent`,
    type.color !== type.eyeColor);
}
check('le laiton du jeu reste la couleur de reference des barres de vie',
  typeof CFG.COLORS.brass === 'number');

console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
