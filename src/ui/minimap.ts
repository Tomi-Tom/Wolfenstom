/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                            ui/minimap.ts   */
/*                                                                            */
/*   Minicarte circulaire centree sur le joueur. Redessinee a cadence         */
/*   reduite : elle n'a pas besoin des soixante images par seconde du jeu,    */
/*   et redimensionner son canvas a chaque image reinitialisait le contexte.  */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG } from '../config/constants';
import { DOM } from '../core/dom';
import { barrels, doorGrid, enemies, player, world } from '../core/state';
import { CELL } from '../core/types';

const SIZE = 180;
/** Pixels par case — echelle fixe, la minicarte ne zoome jamais. */
const TILE_PX = 7;
const HALF = SIZE / 2;

/** Cadence de rafraichissement de la minicarte, en images par seconde. */
const REFRESH_HZ = 25;

const canvas = DOM.minimap;
const ctx = canvas.getContext('2d');

let accumulator = 0;

/** Dimensionne le canvas une seule fois, au chargement du niveau. */
export function initMinimap(): void {
  canvas.width = SIZE;
  canvas.height = SIZE;
  canvas.style.width = `${SIZE}px`;
  canvas.style.height = `${SIZE}px`;
}

/** Teinte statique d'une case ; les cases animees sont traitees a part. */
const STATIC_CELL_COLORS: Record<number, string> = {
  [CELL.WALL]: 'rgba(200,146,42,0.5)',
  [CELL.STAIR_UP]: '#44cc88',
  [CELL.STAIR_DOWN]: '#cc8844',
  [CELL.SECRET_WALL]: 'rgba(180,130,40,0.4)',
};

/** Dessine la porte : contour vert si ouverte, plein si fermee. */
function drawDoor(
  gx: number, gy: number, sx: number, sy: number, mapWidth: number, locked: boolean,
): void {
  if (!ctx) return;
  const door = doorGrid.get(gy * mapWidth + gx);
  if (door?.open) {
    ctx.strokeStyle = 'rgba(68,204,100,0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx, sy, TILE_PX, TILE_PX);
    return;
  }
  if (locked) {
    // Une porte verrouillee pulse en rouge pour attirer l'oeil.
    const pulse = 0.5 + Math.sin(world.frameNow * 0.004) * 0.3;
    ctx.fillStyle = `rgba(255,80,20,${pulse})`;
  } else {
    ctx.fillStyle = 'rgba(155,94,42,0.8)';
  }
  ctx.fillRect(sx, sy, TILE_PX, TILE_PX);
}

/**
 * Les cases deja approchees du niveau courant. Sans elle, la minimap livrait
 * le plan entier des le premier pas : l'exploration n'avait plus d'objet, et
 * la carte etait plus lisible que le jeu.
 */
let visited = new Set<number>();

/** Efface le brouillard. Appele au demontage d'un niveau, pas ici. */
export function resetMinimapFog(): void {
  visited = new Set<number>();
}

export function updateMinimap(dt: number): void {
  const map = world.currentMap;
  if (!ctx || !map) return;

  accumulator += dt;
  if (accumulator < 1 / REFRESH_HZ) return;
  accumulator = 0;

  const { width, height } = map;
  const playerTileX = player.x / CFG.TILE;
  const playerTileY = player.z / CFG.TILE;

  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.save();
  ctx.beginPath();
  ctx.arc(HALF, HALF, HALF - 2, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = 'rgba(8,5,3,0.9)';
  ctx.fillRect(0, 0, SIZE, SIZE);

  /* -- Grille, centree sur le joueur -- */
  const viewRadius = Math.ceil(HALF / TILE_PX) + 1;
  const originX = Math.floor(playerTileX);
  const originY = Math.floor(playerTileY);

  for (let dy = -viewRadius; dy <= viewRadius; dy++) {
    for (let dx = -viewRadius; dx <= viewRadius; dx++) {
      const gx = originX + dx;
      const gy = originY + dy;
      if (gx < 0 || gx >= width || gy < 0 || gy >= height) continue;

      // Le brouillard se leve a 70 % du rayon de la carte : une case entrevue
      // au bord du disque reste noire tant qu'on ne s'en approche pas.
      const key = gy * width + gx;
      const distSq = (gx - playerTileX) ** 2 + (gy - playerTileY) ** 2;
      if (distSq < (viewRadius * 0.7) ** 2) visited.add(key);
      if (!visited.has(key)) continue;

      const cell = map.grid[key];
      if (cell === CELL.EMPTY) continue;

      const sx = HALF + (gx - playerTileX) * TILE_PX;
      const sy = HALF + (gy - playerTileY) * TILE_PX;

      if (cell === CELL.DOOR || cell === CELL.LOCKED_DOOR) {
        drawDoor(gx, gy, sx, sy, width, cell === CELL.LOCKED_DOOR);
        continue;
      }
      if (cell === CELL.SECRET_WALL) {
        // Un passage secret deja ouvert disparait de la carte.
        if (doorGrid.get(gy * width + gx)?.open) continue;
      }
      if (cell === CELL.EXIT) {
        const pulse = 0.6 + Math.sin(world.frameNow * 0.003) * 0.4;
        ctx.fillStyle = `rgba(245,208,122,${pulse})`;
        ctx.fillRect(sx, sy, TILE_PX, TILE_PX);
        continue;
      }

      const color = STATIC_CELL_COLORS[cell];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(sx, sy, TILE_PX, TILE_PX);
    }
  }

  /* -- Cone de vision -- */
  const fovHalf = 0.65;
  const fovLen = 22;
  ctx.fillStyle = 'rgba(245,208,122,0.08)';
  ctx.beginPath();
  ctx.moveTo(HALF, HALF);
  ctx.lineTo(HALF + Math.sin(player.angle - fovHalf) * fovLen, HALF - Math.cos(player.angle - fovHalf) * fovLen);
  ctx.lineTo(HALF + Math.sin(player.angle + fovHalf) * fovLen, HALF - Math.cos(player.angle + fovHalf) * fovLen);
  ctx.closePath();
  ctx.fill();

  /* -- Ennemis et barils -- */
  const insideDisc = (x: number, y: number) => (x - HALF) ** 2 + (y - HALF) ** 2 <= (HALF - 5) ** 2;
  const pulse = 0.6 + Math.sin(world.frameNow * 0.005) * 0.4;

  // La minimap ne montre plus que les automates qui ont deja repere le joueur.
  // Elle les montrait tous, a travers les murs : le cone de vision — la
  // meilleure idee du jeu — ne servait plus a rien, puisque la carte disait
  // deja ou ils etaient et le radar etait plus lisible que le monde. Celui qui
  // patrouille ou enquete redevient invisible, comme dans le monde.
  ctx.fillStyle = `rgba(196,71,44,${pulse})`;
  for (const enemy of enemies) {
    if (enemy.state !== 'chase' && enemy.state !== 'attack') continue;
    const ex = HALF + (enemy.x / CFG.TILE - playerTileX) * TILE_PX;
    const ez = HALF + (enemy.z / CFG.TILE - playerTileY) * TILE_PX;
    if (!insideDisc(ex, ez)) continue;
    ctx.beginPath();
    ctx.arc(ex, ez, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(200,80,20,0.6)';
  for (const barrel of barrels) {
    if (barrel.exploded) continue;
    const bx = HALF + (barrel.x / CFG.TILE - playerTileX) * TILE_PX;
    const bz = HALF + (barrel.z / CFG.TILE - playerTileY) * TILE_PX;
    if (!insideDisc(bx, bz)) continue;
    ctx.beginPath();
    ctx.arc(bx, bz, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  /* -- Joueur, toujours au centre -- */
  ctx.fillStyle = '#e8b84b';
  ctx.beginPath();
  ctx.arc(HALF, HALF, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f5d07a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(HALF, HALF);
  ctx.lineTo(HALF + Math.sin(player.angle) * 10, HALF - Math.cos(player.angle) * 10);
  ctx.stroke();

  ctx.restore();

  /* -- Cadre en laiton -- */
  ctx.strokeStyle = '#c8922a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(HALF, HALF, HALF - 1, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#c8922a';
  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    ctx.beginPath();
    ctx.arc(HALF + Math.cos(angle) * (HALF - 1), HALF + Math.sin(angle) * (HALF - 1), 3, 0, Math.PI * 2);
    ctx.fill();
  }
}
