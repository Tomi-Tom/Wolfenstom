/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    world/decor/groundFx.ts */
/*                                                                            */
/*   Habillage du sol : taches, debris, ossements et signatures de biome      */
/*   (fissures de lave, flaques, cercles runiques).                           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../../config/constants';
import { scene } from '../../core/renderer';
import { CELL, type BiomeDef, type CurrentFloor, type GroundFx } from '../../core/types';
import { randomInt, randomRange } from '../../core/utils';

/** Marque un mesh comme statique : sa matrice n'a plus a etre recalculee. */
function freeze(object: THREE.Object3D): void {
  object.matrixAutoUpdate = false;
  object.updateMatrix();
}

/** Position monde aleatoire sur une case vide, ou `null` apres echec. */
function randomFloorTile(map: CurrentFloor): { gx: number; gy: number } | null {
  const gx = randomInt(2, map.width - 3);
  const gy = randomInt(2, map.height - 3);
  if (map.grid[gy * map.width + gx] !== CELL.EMPTY) return null;
  return { gx, gy };
}

/** Taches d'huile, marques de brulure et coulees de rouille. */
function addFloorStains(map: CurrentFloor): void {
  const count = Math.min(Math.floor(map.width * map.height * 0.005), 25);
  for (let i = 0; i < count; i++) {
    const tile = randomFloorTile(map);
    if (!tile) continue;

    const roll = Math.random();
    let color: number;
    let radius: number;
    let opacity: number;
    if (roll < 0.4) {
      color = 0x0a0806; radius = randomRange(0.3, 0.7); opacity = 0.4;
    } else if (roll < 0.7) {
      color = 0x111111; radius = randomRange(0.2, 0.5); opacity = 0.35;
    } else {
      color = 0x3a1a08; radius = randomRange(0.2, 0.7); opacity = 0.25;
    }

    const stain = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 8),
      new THREE.MeshLambertMaterial({ color, transparent: true, opacity }),
    );
    stain.rotation.x = -Math.PI / 2;
    stain.position.set(
      tile.gx * CFG.TILE + CFG.TILE / 2 + (Math.random() - 0.5) * CFG.TILE * 0.6,
      0.01,
      tile.gy * CFG.TILE + CFG.TILE / 2 + (Math.random() - 0.5) * CFG.TILE * 0.6,
    );
    freeze(stain);
    scene.add(stain);
  }
}

/** Petits fragments de metal eparpilles. */
function addDebris(map: CurrentFloor): void {
  const count = Math.min(Math.floor(map.width * map.height * 0.003), 15);
  for (let i = 0; i < count; i++) {
    const tile = randomFloorTile(map);
    if (!tile) continue;

    const debris = new THREE.Mesh(
      new THREE.BoxGeometry(randomRange(0.05, 0.2), randomRange(0.02, 0.06), randomRange(0.05, 0.15)),
      new THREE.MeshLambertMaterial({ color: 0x222222 }),
    );
    debris.position.set(
      tile.gx * CFG.TILE + CFG.TILE / 2 + (Math.random() - 0.5) * CFG.TILE * 0.8,
      randomRange(0.01, 0.03),
      tile.gy * CFG.TILE + CFG.TILE / 2 + (Math.random() - 0.5) * CFG.TILE * 0.8,
    );
    debris.rotation.set(Math.random() * 0.3, Math.random() * Math.PI * 2, Math.random() * 0.3);
    freeze(debris);
    scene.add(debris);
  }
}

/** Restes des precedents explorateurs, a partir des niveaux profonds. */
function addSkeletons(map: CurrentFloor): void {
  const count = Math.min(Math.floor(map.width * map.height * 0.002), 8);
  for (let i = 0; i < count; i++) {
    const tile = randomFloorTile(map);
    if (!tile) continue;

    const group = new THREE.Group();

    const ribs = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.08, 0.4),
      new THREE.MeshLambertMaterial({ color: 0xc8b888 }),
    );
    ribs.position.y = 0.04;
    group.add(ribs);

    const skull = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 6, 6),
      new THREE.MeshLambertMaterial({ color: 0xd4c8a0 }),
    );
    skull.position.set(0.25, 0.08, 0);
    skull.scale.set(1, 0.9, 0.8);
    group.add(skull);

    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.012, 0.3, 4),
      new THREE.MeshLambertMaterial({ color: 0xc8b888 }),
    );
    arm.rotation.z = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    arm.position.set(-0.15, 0.03, 0.15);
    group.add(arm);

    group.position.set(
      tile.gx * CFG.TILE + CFG.TILE / 2 + (Math.random() - 0.5) * CFG.TILE * 0.4,
      0,
      tile.gy * CFG.TILE + CFG.TILE / 2 + (Math.random() - 0.5) * CFG.TILE * 0.4,
    );
    group.rotation.y = Math.random() * Math.PI * 2;
    freeze(group);
    scene.add(group);
  }
}

/* ---------- Signatures de biome ---------- */

type GroundFxBuilder = (map: CurrentFloor, biome: BiomeDef) => void;

const GROUND_FX: Record<GroundFx, GroundFxBuilder> = {
  /** Fissures incandescentes qui eclairent le sol. */
  lava_cracks: (map) => {
    const count = Math.min(Math.floor(map.width * map.height * 0.004), 15);
    for (let i = 0; i < count; i++) {
      const tile = randomFloorTile(map);
      if (!tile) continue;

      const crack = new THREE.Mesh(
        new THREE.BoxGeometry(randomRange(0.05, 0.08), 0.005, randomRange(0.8, 2)),
        new THREE.MeshBasicMaterial({ color: 0xff2200, transparent: true, opacity: 0.4 }),
      );
      crack.position.set(tile.gx * CFG.TILE + CFG.TILE / 2, 0.02, tile.gy * CFG.TILE + CFG.TILE / 2);
      crack.rotation.y = Math.random() * Math.PI;
      freeze(crack);
      scene.add(crack);

      const glow = new THREE.PointLight(0xff2200, 5, 3);
      glow.position.set(crack.position.x, 0.05, crack.position.z);
      scene.add(glow);
    }
  },

  /** Flaques stagnantes. */
  puddles: (map) => {
    const count = Math.min(Math.floor(map.width * map.height * 0.005), 12);
    for (let i = 0; i < count; i++) {
      const tile = randomFloorTile(map);
      if (!tile) continue;

      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(randomRange(0.3, 0.7), 12),
        new THREE.MeshBasicMaterial({ color: 0x1a2a1a, transparent: true, opacity: 0.5 }),
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(
        tile.gx * CFG.TILE + CFG.TILE / 2 + (Math.random() - 0.5) * CFG.TILE * 0.5,
        0.015,
        tile.gy * CFG.TILE + CFG.TILE / 2 + (Math.random() - 0.5) * CFG.TILE * 0.5,
      );
      freeze(puddle);
      scene.add(puddle);
    }
  },

  /** Cercles runiques concentriques, faiblement lumineux. */
  runes: (map, biome) => {
    const count = Math.min(Math.floor(map.width * map.height * 0.003), 8);
    for (let i = 0; i < count; i++) {
      const tile = randomFloorTile(map);
      if (!tile) continue;

      const x = tile.gx * CFG.TILE + CFG.TILE / 2;
      const z = tile.gy * CFG.TILE + CFG.TILE / 2;

      for (const [radius, thickness, opacity, y] of [[0.4, 0.02, 0.2, 0.02], [0.2, 0.015, 0.15, 0.025]]) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(radius, thickness, 6, 16),
          new THREE.MeshBasicMaterial({ color: biome.lamp, transparent: true, opacity }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, y, z);
        freeze(ring);
        scene.add(ring);
      }

      const glow = new THREE.PointLight(biome.lamp, 4, 4);
      glow.position.set(x, 0.1, z);
      scene.add(glow);
    }
  },
};

/** Pose tout l'habillage de sol du niveau. */
export function buildGroundDecor(map: CurrentFloor, biome: BiomeDef, level: number): void {
  addFloorStains(map);
  addDebris(map);
  // Les ossements n'apparaissent qu'une fois la descente bien entamee.
  if (level >= 5) addSkeletons(map);
  if (biome.groundFx) GROUND_FX[biome.groundFx](map, biome);
}
