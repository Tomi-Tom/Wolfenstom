/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        world/menuScene.ts  */
/*                                                                            */
/*   Decor de l'ecran titre : un niveau genere au hasard, parcouru par une    */
/*   camera qui derive lentement d'un point a un autre.                       */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { getBiome } from '../config/biomes';
import { CFG } from '../config/constants';
import { camera, scene } from '../core/renderer';
import { CELL } from '../core/types';
import { ceilingTexture, floorTexture, wallMat } from '../engine/textures';
import { generateMap } from '../mapgen';
import { clearLevel, isWallExposed } from './level';

/** Profondeur maximale piochee pour le decor de fond. */
const MENU_LEVEL_RANGE = 20;

/** Nombre de lampes du decor de menu — bien moins qu'en jeu. */
const MENU_LAMPS = 12;

/** Le brouillard du menu est plus dense : la salle doit rester mysterieuse. */
const MENU_FOG_MULT = 1.3;

/** Points de passage possibles pour la camera. */
let waypoints: { x: number; z: number }[] = [];

const cameraPath = {
  from: new THREE.Vector3(),
  to: new THREE.Vector3(),
  lookFrom: new THREE.Vector3(),
  lookTo: new THREE.Vector3(),
  /** Avancement sur le segment courant, de 0 a 1. */
  progress: 1,
  speed: 0.15,
};

/** Construit le decor de fond de l'ecran titre. */
export function buildMenuScene(): void {
  clearLevel();

  const level = Math.floor(Math.random() * MENU_LEVEL_RANGE);
  const map = generateMap(level, []).floors[0];
  const biome = getBiome(level);
  const T = CFG.TILE;
  const spanX = map.width * T;
  const spanZ = map.height * T;

  scene.fog = new THREE.FogExp2(biome.fog, biome.fogDensity * MENU_FOG_MULT);
  scene.background = new THREE.Color(biome.fog);
  scene.add(new THREE.AmbientLight(biome.ambient, biome.ambientI * 0.7));

  const floorGeo = new THREE.PlaneGeometry(spanX, spanZ);
  floorGeo.rotateX(-Math.PI / 2);
  const floorTex = floorTexture.clone();
  floorTex.repeat.set(map.width * 2, map.height * 2);
  floorTex.needsUpdate = true;
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshLambertMaterial({ map: floorTex }));
  floor.position.set(spanX / 2, 0, spanZ / 2);
  scene.add(floor);

  const ceilGeo = new THREE.PlaneGeometry(spanX, spanZ);
  ceilGeo.rotateX(Math.PI / 2);
  const ceilTex = ceilingTexture.clone();
  ceilTex.repeat.set(map.width * 2, map.height * 2);
  ceilTex.needsUpdate = true;
  const ceiling = new THREE.Mesh(ceilGeo, new THREE.MeshLambertMaterial({ map: ceilTex }));
  ceiling.position.set(spanX / 2, T, spanZ / 2);
  scene.add(ceiling);

  // Memes regles que le niveau de jeu : les murs entierement enterres ne se
  // voient depuis aucune position, et le reste tient dans un seul maillage
  // instancie. Un maillage par case coutait jusqu'a dix mille objets et autant
  // d'appels de rendu, sur un ecran titre qui ne montre qu'un couloir.
  const wallGeo = new THREE.BoxGeometry(T, T, T);
  const wallSpots: [number, number][] = [];
  waypoints = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const cell = map.grid[y * map.width + x];
      if (cell === CELL.WALL) {
        if (isWallExposed(map, x, y)) wallSpots.push([x * T + T / 2, y * T + T / 2]);
      } else if (cell === CELL.EMPTY) {
        waypoints.push({ x: x * T + T / 2, z: y * T + T / 2 });
      }
    }
  }

  if (wallSpots.length > 0) {
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, wallSpots.length);
    const matrix = new THREE.Matrix4();
    wallSpots.forEach(([wx, wz], i) => {
      walls.setMatrixAt(i, matrix.makeTranslation(wx, T / 2, wz));
    });
    walls.instanceMatrix.needsUpdate = true;
    walls.matrixAutoUpdate = false;
    walls.updateMatrix();
    scene.add(walls);
  }

  // Quelques lampes eparses, sans les comportements du jeu.
  let placed = 0;
  for (let y = 1; y < map.height - 1 && placed < MENU_LAMPS; y++) {
    for (let x = 1; x < map.width - 1 && placed < MENU_LAMPS; x++) {
      if (map.grid[y * map.width + x] !== CELL.EMPTY) continue;
      if ((x + y * 3) % 10 !== 0) continue;

      const light = new THREE.PointLight(biome.lamp, 40, T * 5);
      light.position.set(x * T + T / 2, T * 0.75, y * T + T / 2);
      scene.add(light);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 6, 6),
        new THREE.MeshBasicMaterial({ color: CFG.COLORS.burnished }),
      );
      bulb.position.copy(light.position);
      scene.add(bulb);
      placed++;
    }
  }

  if (waypoints.length === 0) return;

  const start = waypoints[Math.floor(Math.random() * waypoints.length)];
  const target = waypoints[Math.floor(Math.random() * waypoints.length)];
  cameraPath.from.set(start.x, 1.6, start.z);
  cameraPath.to.copy(cameraPath.from);
  cameraPath.lookFrom.set(target.x, 1.4, target.z);
  cameraPath.lookTo.copy(cameraPath.lookFrom);
  // Force le choix d'une nouvelle destination des la premiere image.
  cameraPath.progress = 1;

  camera.position.copy(cameraPath.from);
  camera.lookAt(cameraPath.lookFrom);
}

/** Vecteur de travail reutilise, pour ne rien allouer par image. */
const lookTarget = new THREE.Vector3();

/** Fait deriver la camera de l'ecran titre entre deux points de passage. */
export function updateMenuCamera(dt: number): void {
  if (waypoints.length === 0) return;

  if (cameraPath.progress >= 1) {
    cameraPath.from.copy(cameraPath.to);
    cameraPath.lookFrom.copy(cameraPath.lookTo);

    // On privilegie une destination a moyenne distance : trop pres le
    // mouvement ne se voit pas, trop loin il traverse la carte.
    let best = waypoints[Math.floor(Math.random() * waypoints.length)];
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = waypoints[Math.floor(Math.random() * waypoints.length)];
      const dx = candidate.x - cameraPath.from.x;
      const dz = candidate.z - cameraPath.from.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > CFG.TILE * 3 && dist < CFG.TILE * 8) {
        best = candidate;
        break;
      }
    }

    cameraPath.to.set(best.x, 1.4 + Math.random() * 0.4, best.z);
    const lookAt = waypoints[Math.floor(Math.random() * waypoints.length)];
    cameraPath.lookTo.set(lookAt.x, 1.2 + Math.random() * 0.6, lookAt.z);

    cameraPath.progress = 0;
    cameraPath.speed = 0.08 + Math.random() * 0.1;
  }

  cameraPath.progress = Math.min(1, cameraPath.progress + cameraPath.speed * dt);

  // Lissage aux extremites : depart et arrivee sans a-coup.
  const t = cameraPath.progress * cameraPath.progress * (3 - 2 * cameraPath.progress);
  camera.position.lerpVectors(cameraPath.from, cameraPath.to, t);
  lookTarget.lerpVectors(cameraPath.lookFrom, cameraPath.lookTo, t);
  camera.lookAt(lookTarget);
}
