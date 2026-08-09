/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        engine/textures.ts  */
/*                                                                            */
/*   Textures procedurales dessinees au canvas 2D — aucune ressource externe  */
/*   n'est chargee. Ces textures et les materiaux qui en decoulent sont       */
/*   partages par tous les niveaux : ils ne doivent jamais etre liberes.      */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { renderer } from '../core/renderer';

type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/** Peint une texture repetable de `size` pixels de cote. */
function createTexture(draw: DrawFn, size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

/** Mur : appareillage de briques, conduite de cuivre horizontale et rivets. */
export const wallTexture = createTexture((ctx, w, h) => {
  ctx.fillStyle = '#1e1610';
  ctx.fillRect(0, 0, w, h);

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const bw = w / 4;
      const bh = h / 8;
      // Une rangee sur deux est decalee d'une demi-brique.
      const x = col * bw + (row % 2) * bw * 0.5;
      const y = row * bh;
      ctx.strokeStyle = '#15100a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, bw, bh);
      // Grain : petites taches sombres reparties dans la brique.
      for (let i = 0; i < 20; i++) {
        const r = Math.random() > 0.5 ? 40 : 20;
        const g = Math.random() > 0.5 ? 30 : 15;
        const b = Math.random() > 0.5 ? 20 : 10;
        ctx.fillStyle = `rgba(${r},${g},${b},0.3)`;
        ctx.fillRect(x + Math.random() * bw, y + Math.random() * bh, 2, 2);
      }
    }
  }

  const pipeY = h * 0.5;
  ctx.fillStyle = '#9b5e2a';
  ctx.fillRect(0, pipeY - 4, w, 8);
  ctx.fillStyle = '#c8922a';
  ctx.fillRect(0, pipeY - 3, w, 2);

  const rivets: [number, number][] = [
    [w * 0.1, h * 0.15], [w * 0.9, h * 0.15],
    [w * 0.1, h * 0.85], [w * 0.9, h * 0.85],
    [w * 0.5, h * 0.5 - 12], [w * 0.5, h * 0.5 + 12],
  ];
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#c8922a';
    ctx.fill();
    // Reflet decale en haut a gauche.
    ctx.beginPath();
    ctx.arc(rx - 1, ry - 1, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f5d07a';
    ctx.fill();
  }
});

/** Sol : pavage hexagonal aux nuances irregulieres, liseres de laiton. */
export const floorTexture = createTexture((ctx, w, h) => {
  ctx.fillStyle = '#15100a';
  ctx.fillRect(0, 0, w, h);

  const size = 20;
  const rowHeight = size * Math.sqrt(3);
  for (let row = -1; row < h / rowHeight + 1; row++) {
    for (let col = -1; col < w / (size * 1.5) + 1; col++) {
      const cx = col * size * 1.5;
      const cy = row * rowHeight + (col % 2) * rowHeight / 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 180) * (60 * i - 30);
        const px = cx + size * Math.cos(angle);
        const py = cy + size * Math.sin(angle);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const shade = 18 + Math.random() * 8;
      ctx.fillStyle = `rgb(${shade + 4},${shade},${shade - 4})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,146,42,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
});

/** Plafond : engrenages en filigrane, a peine visibles dans la penombre. */
export const ceilingTexture = createTexture((ctx, w, h) => {
  ctx.fillStyle = '#120e08';
  ctx.fillRect(0, 0, w, h);

  const drawGear = (cx: number, cy: number, outerR: number, innerR: number, teeth: number) => {
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i * Math.PI) / teeth;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = cx + r * Math.cos(a);
      const py = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(155,94,42,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 0.4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(200,146,42,0.15)';
    ctx.stroke();
  };

  const spacing = 64;
  for (let y = 0; y < h + spacing; y += spacing) {
    for (let x = 0; x < w + spacing; x += spacing) drawGear(x, y, 25, 18, 12);
  }
});

/** Porte : double panneau cercle de laiton avec bouton central. */
export const doorTexture = createTexture((ctx, w, h) => {
  ctx.fillStyle = '#1a1208';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#c8922a';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.strokeStyle = '#9b5e2a';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h / 2 - 30);
  ctx.strokeRect(20, h / 2 + 10, w - 40, h / 2 - 30);

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#e8b84b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#f5d07a';
  ctx.fill();

  for (const [rx, ry] of [[16, 16], [w - 16, 16], [16, h - 16], [w - 16, h - 16]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#c8922a';
    ctx.fill();
  }
});

/* ---------- Materiaux partages ---------- */

export const wallMat = new THREE.MeshLambertMaterial({ map: wallTexture });
export const doorMat = new THREE.MeshLambertMaterial({ map: doorTexture });
export const exitMat = new THREE.MeshLambertMaterial({
  color: CFG.COLORS.brass,
  emissive: CFG.COLORS.brass,
  emissiveIntensity: 0.5,
});

/**
 * Ressources partagees entre niveaux. clearLevel les reconnait pour les
 * epargner : les liberer rendrait murs et portes invisibles au niveau suivant.
 */
export const SHARED_MATERIALS: ReadonlySet<THREE.Material> = new Set([wallMat, doorMat, exitMat]);
export const SHARED_TEXTURES: ReadonlySet<THREE.Texture> = new Set([
  wallTexture, doorTexture, floorTexture, ceilingTexture,
]);
