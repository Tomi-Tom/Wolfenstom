/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       fx/damageNumbers.ts  */
/*                                                                            */
/*   Chiffres de degats flottants. Les textures de texte sont mises en cache  */
/*   par libelle : au fusil a repetition, le meme nombre revient des dizaines */
/*   de fois par seconde et n'a aucune raison d'etre rasterise a chaque coup. */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { scene } from '../core/renderer';
import { shareGeometry, shareTexture, unshareTexture } from '../core/sharedResources';

interface FloatingNumber {
  sprite: THREE.Sprite;
  vy: number;
  life: number;
  maxLife: number;
}

const active: FloatingNumber[] = [];

/** Textures de texte deja rasterisees, indexees par libelle. */
const textureCache = new Map<string, THREE.CanvasTexture>();

/** Au-dela, on purge le cache : les valeurs de degats varient avec les upgrades. */
const MAX_CACHED = 64;

/** Canvas de travail reutilise pour toutes les rasterisations. */
const workCanvas = document.createElement('canvas');
workCanvas.width = 256;
workCanvas.height = 64;

/**
 * Vide le cache des textures dont plus aucun chiffre affiche ne se sert.
 * Liberer une texture encore montee laisserait un sprite blanc a l'ecran, ce
 * qui arrive des que les degats changent souvent (ameliorations, tirs a la
 * tete) et font tourner les libelles.
 */
function purgeCache(): void {
  const inUse = new Set<THREE.Texture>();
  for (const entry of active) {
    const map = entry.sprite.material.map;
    if (map) inUse.add(map);
  }

  for (const [key, texture] of textureCache) {
    if (inUse.has(texture)) continue;
    // Le cache est le seul proprietaire legitime : on la retire du registre des
    // ressources partagees juste avant de la liberer.
    unshareTexture(texture);
    texture.dispose();
    textureCache.delete(key);
    if (textureCache.size <= MAX_CACHED / 2) return;
  }
}

function renderTexture(text: string, headshot: boolean): THREE.CanvasTexture {
  const key = `${headshot ? 'h' : 'b'}:${text}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  if (textureCache.size >= MAX_CACHED) purgeCache();

  const ctx = workCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, workCanvas.width, workCanvas.height);
  ctx.font = headshot ? 'bold 44px "Space Mono", monospace' : 'bold 48px "Space Mono", monospace';
  ctx.fillStyle = headshot ? '#f5d07a' : '#ff4400';
  ctx.strokeStyle = headshot ? '#aa4400' : '#000000';
  ctx.lineWidth = headshot ? 5 : 4;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(text, 128, 32);
  ctx.fillText(text, 128, 32);

  // La texture doit posseder sa propre copie : le canvas de travail sera reutilise.
  const snapshot = document.createElement('canvas');
  snapshot.width = workCanvas.width;
  snapshot.height = workCanvas.height;
  snapshot.getContext('2d')!.drawImage(workCanvas, 0, 0);

  // Partagee entre niveaux : le cache lui survit, et le demontage d'un etage
  // libererait sinon une texture encore referencee — les chiffres suivants
  // sortiraient blancs.
  const texture = shareTexture(new THREE.CanvasTexture(snapshot));
  textureCache.set(key, texture);
  return texture;
}

/** Fait apparaitre un chiffre de degats au-dessus de la cible touchee. */
export function spawnDamageNumber(
  x: number, y: number, z: number, amount: number, headshot: boolean,
): void {
  const text = headshot ? `HEADSHOT -${amount}` : `-${amount}`;
  const material = new THREE.SpriteMaterial({
    map: renderTexture(text, headshot),
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  // Three.js donne la meme geometrie a tous les sprites du programme : la
  // liberer avec l'etage casserait tous les chiffres suivants.
  shareGeometry(sprite.geometry);
  sprite.scale.set(headshot ? 2.4 : 1.2, headshot ? 0.8 : 0.6, 1);
  // Leger eparpillement pour que deux touches simultanees restent lisibles.
  sprite.position.set(x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5);
  scene.add(sprite);

  const life = headshot ? 1.2 : 0.8;
  active.push({ sprite, vy: headshot ? 3.5 : 2.5, life, maxLife: life });
}

export function updateDamageNumbers(dt: number): void {
  for (let i = active.length - 1; i >= 0; i--) {
    const d = active[i];
    d.life -= dt;
    d.sprite.position.y += d.vy * dt;
    // Le chiffre ralentit en montant, comme s'il perdait son elan.
    d.vy *= Math.pow(0.95, dt * 60);
    d.sprite.material.opacity = d.life / d.maxLife;
    if (d.life <= 0) {
      scene.remove(d.sprite);
      // La texture vient du cache et reste partagee : seul le materiau est libere.
      d.sprite.material.dispose();
      active.splice(i, 1);
    }
  }
}

/** Retire tous les chiffres en vol, au changement de niveau. */
export function clearDamageNumbers(): void {
  for (const d of active) {
    scene.remove(d.sprite);
    d.sprite.material.dispose();
  }
  active.length = 0;
}
