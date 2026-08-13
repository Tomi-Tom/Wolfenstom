/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       fx/ambientPoints.ts  */
/*                                                                            */
/*   Rendu des particules d'ambiance en nuages de points.                     */
/*                                                                            */
/*   Braises, spores, poussieres et filets de vapeur animent une opacite et   */
/*   une position par particule, ce qu'un maillage instancie ne sait pas      */
/*   faire sans nuanceur maison : chacune tenait donc son propre maillage et  */
/*   son propre materiau, soit une quarantaine d'appels de rendu par etage.   */
/*   Un THREE.Points les rassemble par famille.                              */
/*                                                                            */
/*   Deux consequences a connaitre :                                          */
/*                                                                            */
/*   - un point n'a pas d'opacite propre, seulement une couleur. Le melange   */
/*     est donc additif et la couleur porte l'opacite — ce qui convient a des */
/*     braises et a des poussieres eclairees, sur les fonds sombres du jeu ;  */
/*   - la taille est commune a tout un nuage. Elle est arrondie par paliers,  */
/*     ce qui laisse coexister quelques nuages par famille et preserve la     */
/*     variete des tailles.                                                   */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { scene } from '../core/renderer';
import { shareTexture } from '../core/sharedResources';

/**
 * Halo d'un point : un disque dont l'opacite s'eteint vers le bord. Sans lui,
 * un point est un carre net, et une braise ressemble a un pixel mort.
 *
 * Partagee entre niveaux comme les textures du decor — la liberer laisserait
 * les nuages du niveau suivant sans halo.
 */
const HALO = shareTexture((() => {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
})());

/**
 * Poignee rendue aux particules. Elle expose exactement ce que les animations
 * d'ambiance manipulent d'un maillage — sa position et l'opacite de son
 * materiau — sans en etre un.
 */
export interface PointSprite {
  position: THREE.Vector3;
  material: { opacity: number };
  /** Teinte de la particule, multipliee par son opacite a l'affichage. */
  color: THREE.Color;
}

/** Pas de quantification des tailles, en unites monde. */
const SIZE_STEP = 0.02;

/** Capacite initiale d'un nuage, doublee au besoin. */
const INITIAL_CAPACITY = 64;

interface Cloud {
  key: string;
  size: number;
  points: THREE.Points;
  positions: THREE.BufferAttribute;
  colors: THREE.BufferAttribute;
  capacity: number;
  sprites: PointSprite[];
}

const clouds = new Map<string, Cloud>();

function createCloud(key: string, size: number, capacity: number): Cloud {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  colors.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);

  const material = new THREE.PointsMaterial({
    size,
    map: HALO,
    vertexColors: true,
    transparent: true,
    // Additif : sans lui, une couleur assombrie pour simuler la transparence
    // resterait un carre opaque et sombre pose sur le decor.
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geometry, material);
  // Les particules bougent a chaque image, et la sphere englobante calculee au
  // depart ne decrirait plus rien.
  points.frustumCulled = false;
  scene.add(points);

  return { key, size, points, positions, colors, capacity, sprites: [] };
}

/** Double la capacite d'un nuage, en conservant ses particules. */
function grow(cloud: Cloud): void {
  scene.remove(cloud.points);
  cloud.points.geometry.dispose();
  (cloud.points.material as THREE.Material).dispose();

  const grown = createCloud(cloud.key, cloud.size, cloud.capacity * 2);
  grown.sprites = cloud.sprites;
  clouds.set(cloud.key, grown);
}

/**
 * Ouvre une particule d'ambiance et renvoie sa poignee. La taille demandee
 * est arrondie au palier le plus proche : c'est elle qui decide du nuage.
 */
export function createPoint(
  family: string, size: number, color: THREE.Color, opacity: number,
): PointSprite {
  const quantized = Math.max(SIZE_STEP, Math.round(size / SIZE_STEP) * SIZE_STEP);
  const key = `${family}:${quantized.toFixed(2)}`;

  let cloud = clouds.get(key);
  if (!cloud) {
    cloud = createCloud(key, quantized, INITIAL_CAPACITY);
    clouds.set(key, cloud);
  }
  if (cloud.sprites.length >= cloud.capacity) {
    grow(cloud);
    cloud = clouds.get(key)!;
  }

  const sprite: PointSprite = {
    position: new THREE.Vector3(),
    material: { opacity },
    color: color.clone(),
  };
  cloud.sprites.push(sprite);
  return sprite;
}

/**
 * Reporte positions et couleurs dans les nuages. Appelee une fois par image,
 * apres l'animation des particules.
 */
export function syncAmbientPoints(): void {
  for (const cloud of clouds.values()) {
    const { positions, colors, sprites } = cloud;
    for (let i = 0; i < sprites.length; i++) {
      const sprite = sprites[i];
      positions.setXYZ(i, sprite.position.x, sprite.position.y, sprite.position.z);
      // L'opacite passe dans la couleur : c'est le melange additif qui la rend.
      const a = Math.max(0, sprite.material.opacity);
      colors.setXYZ(i, sprite.color.r * a, sprite.color.g * a, sprite.color.b * a);
    }
    cloud.points.geometry.setDrawRange(0, sprites.length);
    positions.needsUpdate = true;
    colors.needsUpdate = true;
    cloud.points.visible = sprites.length > 0;
  }
}

/**
 * Oublie les nuages au demontage d'un niveau.
 *
 * Les geometries et materiaux sont liberes par clearLevel, qui traverse tout
 * ce qui porte une geometrie — un nuage de points n'etant pas un maillage, s'en
 * remettre a un demontage limite aux maillages les laisserait fuir. La texture
 * de halo, elle, est partagee et survit au niveau.
 */
export function clearAmbientPoints(): void {
  clouds.clear();
}

/** Nombre de nuages vivants — sert aux verifications. */
export function ambientCloudCount(): number {
  return clouds.size;
}
