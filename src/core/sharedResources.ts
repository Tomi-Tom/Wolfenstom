/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                   core/sharedResources.ts  */
/*                                                                            */
/*   Registre des ressources graphiques qui survivent aux changements de      */
/*   niveau. Le demontage d'un etage libere tout ce qu'il trouve dans la      */
/*   scene : ce qui est inscrit ici en est explicitement exempte.             */
/*                                                                            */
/*   Y inscrire toute geometrie, tout materiau ou toute texture cree une      */
/*   seule fois et reutilise ensuite — les liberer rendrait invisible ce      */
/*   qui s'en sert au niveau suivant.                                         */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import type * as THREE from 'three';

export const SHARED_MATERIALS = new Set<THREE.Material>();
export const SHARED_TEXTURES = new Set<THREE.Texture>();
export const SHARED_GEOMETRIES = new Set<THREE.BufferGeometry>();

/** Declare un materiau comme partage entre niveaux. */
export function shareMaterial<T extends THREE.Material>(material: T): T {
  SHARED_MATERIALS.add(material);
  return material;
}

/** Declare une texture comme partagee entre niveaux. */
export function shareTexture<T extends THREE.Texture>(texture: T): T {
  SHARED_TEXTURES.add(texture);
  return texture;
}

/**
 * Retire une texture du registre, juste avant que son proprietaire ne la
 * libere. Sans cela, le registre garderait indefiniment des references vers des
 * textures deja liberees — le cas des libelles de degats, dont le cache tourne
 * en cours de partie.
 */
export function unshareTexture(texture: THREE.Texture): void {
  SHARED_TEXTURES.delete(texture);
}

/** Declare une geometrie comme partagee entre niveaux. */
export function shareGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
  SHARED_GEOMETRIES.add(geometry);
  return geometry;
}
