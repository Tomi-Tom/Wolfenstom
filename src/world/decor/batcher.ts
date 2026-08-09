/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                     world/decor/batcher.ts */
/*                                                                            */
/*   Fond les repetitions statiques d'un niveau en un maillage instancie par  */
/*   recette. Les modules de decor continuent de poser des meshes dans leurs  */
/*   groupes : une cle suffit, ils n'ont aucune liste a tenir.                */
/*                                                                            */
/*   L'accumulateur vit le temps d'un niveau — les geometries qu'il produit   */
/*   partent a la scene, que clearLevel libere avec le reste.                 */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';

/** Fabrique la geometrie et le materiau d'un lot, appelee une seule fois. */
export type BatchRecipe = () => { geometry: THREE.BufferGeometry; material: THREE.Material };

interface Batch {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Un lot teinte porte une couleur par instance ; les deux modes s'excluent. */
  tinted: boolean;
  matrices: THREE.Matrix4[];
  colors: THREE.Color[];
}

const batches = new Map<string, Batch>();

/**
 * Retrouve ou ouvre le lot d'une cle. La recette passe en fermeture pour
 * n'etre jouee qu'a la premiere demande : sans cela chaque appel allouerait
 * sa propre geometrie, exactement ce que le lot cherche a eviter.
 */
function openBatch(key: string, recipe: BatchRecipe, tinted: boolean): Batch {
  const existing = batches.get(key);
  if (existing) {
    // Melanger les deux modes sur une meme cle est une erreur de programmation :
    // le mode declare en premier fait foi, sinon le lot serait incoherent.
    if (existing.tinted !== tinted) {
      console.error(`[Wolfenstom3D] Cle de lot ${key} utilisee en mode teinte et non teinte.`);
    }
    return existing;
  }

  const { geometry, material } = recipe();
  const batch: Batch = { geometry, material, tinted, matrices: [], colors: [] };
  batches.set(key, batch);
  return batch;
}

/* ---------- Pose ---------- */

/** Mesh destine a etre fondu dans un lot. Il vit normalement dans son groupe. */
export function batched(key: string, recipe: BatchRecipe): THREE.Mesh {
  const batch = openBatch(key, recipe, false);
  const mesh = new THREE.Mesh(batch.geometry, batch.material);
  mesh.userData.batchKey = key;
  return mesh;
}

/** Variante teintee par instance : le materiau de la recette doit etre blanc. */
export function batchedTinted(key: string, recipe: BatchRecipe, tint: THREE.Color): THREE.Mesh {
  const batch = openBatch(key, recipe, true);
  const mesh = new THREE.Mesh(batch.geometry, batch.material);
  mesh.userData.batchKey = key;
  mesh.userData.batchTint = tint.clone();
  return mesh;
}

/* ---------- Absorption ---------- */

/** Detache du sous-arbre les meshes marques et retient leur matrice monde. */
export function absorbBatched(root: THREE.Object3D): void {
  // Le drapeau force est indispensable : mobilier et structure posent
  // matrixAutoUpdate = false sur leurs groupes apres avoir appele
  // updateMatrix(), et un parent fige stoppe la descente sans lui.
  root.updateMatrixWorld(true);

  // Collecte d'abord, detachement ensuite : retirer un enfant depuis le
  // callback de traverse ferait sauter des noeuds sans le moindre signe.
  const marked: THREE.Mesh[] = [];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && typeof mesh.userData.batchKey === 'string') marked.push(mesh);
  });

  const parents = new Set<THREE.Object3D>();
  for (const mesh of marked) {
    const batch = batches.get(mesh.userData.batchKey as string);
    if (!batch) continue;

    batch.matrices.push(mesh.matrixWorld.clone());
    if (batch.tinted) {
      const tint = mesh.userData.batchTint as THREE.Color | undefined;
      batch.colors.push(tint ? tint.clone() : new THREE.Color(0xffffff));
    }

    if (mesh.parent) parents.add(mesh.parent);
    mesh.removeFromParent();
  }

  // Un groupe vide ne coute rien mais alourdit chaque traversee. Un groupe
  // encore peuple ne bouge pas : cristaux et bouches d'aeration y gardent leur
  // lumiere, la conduite y garde sa particule de vapeur.
  for (const parent of parents) {
    if (!(parent as THREE.Group).isGroup) continue;
    if (parent.children.length > 0) continue;
    parent.removeFromParent();
  }
}

/* ---------- Emission ---------- */

/** Emet un InstancedMesh par cle dans `target`, puis vide l'accumulateur. */
export function flushBatches(target: THREE.Object3D): void {
  for (const batch of batches.values()) {
    const count = batch.matrices.length;
    if (count === 0) continue;

    // Le compte doit valoir exactement le nombre de matrices : une instance
    // laissee a l'identite etirerait la boundingSphere jusqu'a l'origine.
    const im = new THREE.InstancedMesh(batch.geometry, batch.material, count);
    for (let i = 0; i < count; i++) im.setMatrixAt(i, batch.matrices[i]);
    im.instanceMatrix.needsUpdate = true;

    if (batch.tinted) {
      for (let i = 0; i < count; i++) im.setColorAt(i, batch.colors[i]);
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }

    im.matrixAutoUpdate = false;
    im.updateMatrix();
    target.add(im);
  }

  batches.clear();
}

/**
 * Abandonne le lot en cours sans rien emettre.
 *
 * Rien a liberer : un lot deja emis appartient a la scene, que clearLevel
 * demonte, et un lot jamais emis n'a jamais ete televerse.
 */
export function resetBatches(): void {
  batches.clear();
}
