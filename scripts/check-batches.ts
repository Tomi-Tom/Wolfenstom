/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    scripts/check-batches.ts */
/*                                                                            */
/*   Verifications de l'instanciation du decor, hors navigateur.              */
/*                                                                            */
/*   Un lot mal forme ne leve aucune erreur : le decor se decale, disparait   */
/*   ou survit d'un niveau a l'autre. Ces assertions couvrent les trois       */
/*   pieges — geometrie unite mise a l'echelle, matrices monde retenues, et   */
/*   isolation entre deux niveaux successifs.                                 */
/*                                                                            */
/*   Usage: npm run check:batches                                             */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import {
  absorbBatched, batched, batchedTinted, flushBatches, resetBatches,
} from '../src/world/decor/batcher';

let failures = 0;

function check(label: string, passed: boolean, detail = ''): void {
  if (!passed) failures++;
  const mark = passed ? 'ok  ' : 'ECHEC';
  console.log(`  ${mark} ${label}${detail ? ` — ${detail}` : ''}`);
}

/** Tirage uniforme, sans dependre du generateur du jeu. */
function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Ecart maximal entre les positions de deux geometries de meme topologie. */
function maxPositionDelta(a: THREE.BufferGeometry, b: THREE.BufferGeometry): number {
  const pa = a.attributes.position.array;
  const pb = b.attributes.position.array;
  if (pa.length !== pb.length) return Infinity;
  let worst = 0;
  for (let i = 0; i < pa.length; i++) worst = Math.max(worst, Math.abs(pa[i] - pb[i]));
  return worst;
}

/* ---------- 1. Equivalence unite + echelle ---------- */

console.log('\nEquivalence unite + echelle');

/** Une forme, sa version aux dimensions voulues et sa version unite + echelle. */
interface ShapeCase {
  name: string;
  /** Construit la geometrie aux dimensions tirees. */
  exact: () => THREE.BufferGeometry;
  /** Construit la geometrie unite. */
  unit: () => THREE.BufferGeometry;
  /** Echelle a appliquer a la version unite. */
  scale: () => [number, number, number];
}

const SHAPES: ShapeCase[] = (() => {
  const cases: ShapeCase[] = [];
  let w = 1;
  let h = 1;
  let d = 1;
  let r = 1;
  const draw = (): void => {
    w = rand(0.05, 2.4);
    h = rand(0.005, 3);
    d = rand(0.01, 2);
    r = rand(0.015, 0.7);
  };

  cases.push({
    name: 'Box',
    exact: () => { draw(); return new THREE.BoxGeometry(w, h, d); },
    unit: () => new THREE.BoxGeometry(1, 1, 1),
    scale: () => [w, h, d],
  });
  cases.push({
    name: 'Cylinder',
    exact: () => { draw(); return new THREE.CylinderGeometry(r, r, h, 8); },
    unit: () => new THREE.CylinderGeometry(1, 1, 1, 8),
    scale: () => [r, h, r],
  });
  cases.push({
    name: 'Cone',
    exact: () => { draw(); return new THREE.ConeGeometry(r, h, 5); },
    unit: () => new THREE.ConeGeometry(1, 1, 5),
    scale: () => [r, h, r],
  });
  cases.push({
    name: 'Sphere',
    exact: () => { draw(); return new THREE.SphereGeometry(r, 6, 6); },
    unit: () => new THREE.SphereGeometry(1, 6, 6),
    scale: () => [r, r, r],
  });
  cases.push({
    name: 'Circle',
    exact: () => { draw(); return new THREE.CircleGeometry(r, 8); },
    unit: () => new THREE.CircleGeometry(1, 8),
    scale: () => [r, r, 1],
  });
  cases.push({
    name: 'Plane',
    exact: () => { draw(); return new THREE.PlaneGeometry(w, h); },
    unit: () => new THREE.PlaneGeometry(1, 1),
    scale: () => [w, h, 1],
  });
  return cases;
})();

const scaleMatrix = new THREE.Matrix4();
for (const shape of SHAPES) {
  let worst = 0;
  for (let draw = 0; draw < 20; draw++) {
    const exact = shape.exact();
    const scaled = shape.unit();
    const [sx, sy, sz] = shape.scale();
    scaled.applyMatrix4(scaleMatrix.makeScale(sx, sy, sz));
    worst = Math.max(worst, maxPositionDelta(exact, scaled));
  }
  check(`${shape.name} : dimensions au constructeur = unite mise a l'echelle`,
    worst < 1e-6, `ecart max ${worst.toExponential(2)}`);
}

/* ---------- 2. Equivalence de matrice ---------- */

console.log('\nMatrice monde retenue');

const cubeRecipe = () => ({
  geometry: new THREE.BoxGeometry(1, 1, 1),
  material: new THREE.MeshBasicMaterial({ color: 0xffffff }),
});

/**
 * Pose un mesh marque sous un groupe aleatoire et renvoie la matrice attendue
 * face a celle que le lot a reellement retenue.
 */
function matrixRoundTrip(freezeGroup: boolean): { expected: THREE.Matrix4; got: THREE.Matrix4 } {
  resetBatches();
  const root = new THREE.Object3D();
  const group = new THREE.Group();
  group.position.set(rand(-20, 20), rand(0, 4), rand(-20, 20));
  group.rotation.y = rand(-Math.PI, Math.PI);

  const mesh = batched('matrice', cubeRecipe);
  mesh.position.set(rand(-1, 1), rand(0, 3), rand(-1, 1));
  mesh.rotation.set(rand(-1, 1), rand(-1, 1), rand(-1, 1));
  mesh.scale.set(rand(0.05, 2), rand(0.05, 2), rand(0.05, 2));
  group.add(mesh);
  root.add(group);

  if (freezeGroup) {
    group.updateMatrix();
    group.matrixAutoUpdate = false;
  }

  root.updateMatrixWorld(true);
  const expected = mesh.matrixWorld.clone();

  absorbBatched(root);
  const target = new THREE.Object3D();
  flushBatches(target);
  const instanced = target.children[0] as THREE.InstancedMesh;
  const got = new THREE.Matrix4();
  instanced.getMatrixAt(0, got);
  return { expected, got };
}

/**
 * Ecart maximal entre deux matrices, rapporte a l'amplitude de la valeur : le
 * tampon d'instances est en float32 et une translation de niveau se compte en
 * dizaines d'unites, ou l'erreur d'arrondi absolue n'a plus de sens.
 */
function matrixDelta(a: THREE.Matrix4, b: THREE.Matrix4): number {
  let worst = 0;
  for (let i = 0; i < 16; i++) {
    const magnitude = Math.max(1, Math.abs(a.elements[i]));
    worst = Math.max(worst, Math.abs(a.elements[i] - b.elements[i]) / magnitude);
  }
  return worst;
}

let worstLive = 0;
let worstFrozen = 0;
for (let i = 0; i < 20; i++) {
  const live = matrixRoundTrip(false);
  worstLive = Math.max(worstLive, matrixDelta(live.expected, live.got));
  const frozen = matrixRoundTrip(true);
  worstFrozen = Math.max(worstFrozen, matrixDelta(frozen.expected, frozen.got));
}
check('matrice retenue = matrixWorld du mesh', worstLive < 1e-6,
  `ecart max ${worstLive.toExponential(2)}`);
check('idem sous un groupe a matrixAutoUpdate = false', worstFrozen < 1e-6,
  `ecart max ${worstFrozen.toExponential(2)}`);

/* ---------- 3. Conservation ---------- */

console.log('\nConservation');

resetBatches();
const world = new THREE.Object3D();
const KEYS = ['a', 'b', 'c', 'd'];
const perKey = [7, 3, 11, 5];
let posed = 0;

KEYS.forEach((key, k) => {
  for (let i = 0; i < perKey[k]; i++) {
    const holder = new THREE.Group();
    const mesh = batched(key, cubeRecipe);
    // Aucune position nulle : une matrice identite doit rester detectable.
    mesh.position.set(i + 1, k + 1, 1);
    holder.add(mesh);
    world.add(holder);
    posed++;
  }
});

// Un groupe qui garde une lumiere : il ne doit pas etre demonte.
const lit = new THREE.Group();
lit.position.set(9, 1, 9);
lit.add(batched('a', cubeRecipe));
lit.add(new THREE.PointLight(0xffffff, 1, 1));
world.add(lit);
posed++;

const emptied = new THREE.Group();
emptied.position.set(-9, 1, -9);
emptied.add(batched('b', cubeRecipe));
world.add(emptied);
posed++;

absorbBatched(world);
const emitted = new THREE.Object3D();
flushBatches(emitted);

const instances = emitted.children.filter(
  (child) => (child as THREE.InstancedMesh).isInstancedMesh,
) as THREE.InstancedMesh[];
check('un InstancedMesh par cle', instances.length === KEYS.length,
  `${instances.length} pour ${KEYS.length} cles`);

const total = instances.reduce((sum, im) => sum + im.count, 0);
check('somme des counts = nombre de meshes poses', total === posed, `${total} pour ${posed}`);

// Une instance laissee a l'identite se verrait a sa translation nulle.
let identity = 0;
const probe = new THREE.Matrix4();
const untouched = new THREE.Matrix4();
for (const im of instances) {
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, probe);
    if (probe.equals(untouched)) identity++;
  }
}
check('aucune instance laissee a l\'identite', identity === 0, `${identity} trouvee(s)`);

let leftovers = 0;
world.traverse((object) => {
  if (typeof object.userData.batchKey === 'string') leftovers++;
});
check('aucun mesh marque ne subsiste dans l\'arbre', leftovers === 0, `${leftovers} restant(s)`);

check('groupe vide retire de son parent', emptied.parent === null);
check('groupe gardant une lumiere conserve', lit.parent === world && lit.children.length === 1);

/* ---------- 4. Isolation entre niveaux ---------- */

console.log('\nIsolation entre niveaux');

function cycle(): THREE.BufferGeometry {
  const root = new THREE.Object3D();
  root.add(batched('niveau', cubeRecipe));
  absorbBatched(root);
  const target = new THREE.Object3D();
  flushBatches(target);
  return (target.children[0] as THREE.InstancedMesh).geometry;
}

resetBatches();
const firstPass = cycle();
const secondPass = cycle();
check('deux niveaux d\'affilee ne partagent aucune geometrie', firstPass !== secondPass);

resetBatches();
batched('abandonne', cubeRecipe);
resetBatches();
const afterReset = new THREE.Object3D();
flushBatches(afterReset);
check('resetBatches suivi de flushBatches n\'emet rien', afterReset.children.length === 0,
  `${afterReset.children.length} objet(s)`);

/* ---------- 5. Teinte par instance ---------- */

console.log('\nTeinte par instance');

const HEX = 0x3a1a08;
resetBatches();
const tintRoot = new THREE.Object3D();
tintRoot.add(batchedTinted(
  'teinte',
  () => ({
    geometry: new THREE.BoxGeometry(1, 1, 1),
    material: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  }),
  new THREE.Color(HEX),
));
absorbBatched(tintRoot);
const tintTarget = new THREE.Object3D();
flushBatches(tintTarget);

const tinted = tintTarget.children[0] as THREE.InstancedMesh;
const readBack = new THREE.Color();
tinted.getColorAt(0, readBack);
const reference = new THREE.MeshBasicMaterial({ color: HEX }).color;
const colorDelta = Math.max(
  Math.abs(readBack.r - reference.r),
  Math.abs(readBack.g - reference.g),
  Math.abs(readBack.b - reference.b),
);
check('couleur relue = couleur du materiau construit du meme hex', colorDelta < 1e-6,
  `ecart max ${colorDelta.toExponential(2)}`);

resetBatches();
console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
