/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                            world/level.ts  */
/*                                                                            */
/*   Construction et demontage d'un etage. buildLevel enchaine des passes     */
/*   nommees — geometrie, relief, eclairage, decor, mobilier, entites — que   */
/*   l'on peut lire, reordonner ou desactiver independamment.                 */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { BIOME_DECOR_CONFIG, getBiome } from '../config/biomes';
import { CFG } from '../config/constants';
import { getMap } from '../config/maps';
import { camera, scene } from '../core/renderer';
import { random, setDecorSeed } from '../core/rng';
import { deriveSeed, getRunSeed } from '../core/seed';
import {
  addFurnitureObstacle, clearEntities, clearGameTimeouts, furnitureObstacles,
  player, registerDoor, resetArenaState, world,
} from '../core/state';
import { normalizeTint } from '../core/tint';
import { CELL, type BiomeDef, type CurrentFloor } from '../core/types';
import { randomInt } from '../core/utils';
import { ceilingTexture, doorMat, exitMat, floorTexture, wallMat } from '../engine/textures';
import {
  SHARED_GEOMETRIES, SHARED_MATERIALS, SHARED_TEXTURES,
} from '../core/sharedResources';
import { clearAmbientPoints } from '../fx/ambientPoints';
import { clearDamageNumbers } from '../fx/damageNumbers';
import { clearImpactDecals, forgetMuzzleLight, initMuzzleLight } from '../fx/decals';
import { spawnBiomeParticle } from '../fx/particles';
import { spawnBarrel } from '../gameplay/barrels';
import { spawnEnemy } from '../gameplay/enemies';
import { clearEnemyBatches } from '../gameplay/enemyBatch';
import { spawnPickup } from '../gameplay/pickups';
import { forgetProjectileLight, initProjectileLight } from '../gameplay/projectiles';
import { clearDamageIndicators } from '../ui/damageIndicators';
import { clearKillFeed } from '../ui/killFeed';
import { initMinimap, resetMinimapFog } from '../ui/minimap';
import { clearAnimatedDecor } from './animatedDecor';
import { absorbBatched, flushBatches, resetBatches } from './decor/batcher';
import { pickFurniture } from './decor/furniture';
import { buildGroundDecor } from './decor/groundFx';
import { clearLamps, placeLamps, resetBlackout } from './decor/lamps';
import { buildStructuralDecor } from './decor/structure';
import { WALL_PROPS } from './decor/wallProps';

/* ---------- Demontage ---------- */

/**
 * Vide la scene et libere ses ressources graphiques.
 *
 * Les materiaux et textures partages entre niveaux sont epargnes : les
 * liberer rendrait murs et portes invisibles au niveau suivant.
 */
export function clearLevel(): void {
  // Le brouillard de la minimap appartient au niveau qu'on quitte.
  resetMinimapFog();

  // Un lot commence n'a plus de niveau ou aller : le garder retiendrait les
  // matrices d'un etage detruit jusqu'au prochain flush.
  resetBatches();

  scene.traverse((child) => {
    // Tout ce qui porte une geometrie, et pas seulement les maillages : les
    // nuages de particules et les cadres de la sortie n'en sont pas, et s'en
    // tenir a `isMesh` laissait fuir une poignee de geometries par niveau.
    const drawable = child as THREE.Mesh;
    if (!drawable.geometry) return;
    // Un maillage instancie detient en plus son tampon de matrices.
    const instanced = child as THREE.InstancedMesh;
    if (instanced.isInstancedMesh) instanced.dispose();
    if (!SHARED_GEOMETRIES.has(drawable.geometry)) drawable.geometry.dispose();
    const material = drawable.material as THREE.MeshLambertMaterial | undefined;
    if (!material || SHARED_MATERIALS.has(material)) return;
    if (material.map && !SHARED_TEXTURES.has(material.map)) material.map.dispose();
    material.dispose();
  });
  scene.clear();

  clearEntities();
  clearEnemyBatches();
  clearAmbientPoints();
  clearLamps();
  resetBlackout();
  clearAnimatedDecor();
  clearImpactDecals();
  clearDamageNumbers();
  clearDamageIndicators();
  clearKillFeed();
  forgetMuzzleLight();
  forgetProjectileLight();

  // Annule les vagues d'arene, chaines d'explosions et fondus encore en vol :
  // ils s'executeraient contre un niveau qui n'existe plus.
  clearGameTimeouts();
}

/* ---------- Passes de construction ---------- */

/**
 * Couleur a poser sur un materiau texture pour l'habiller aux couleurs du
 * biome.
 *
 * Les teintes de BIOMES sont ecrites comme des couleurs de mur absolues, et
 * les textures procedurales sont deja peintes dans ces memes tons : les poser
 * telles quelles multipliait deux fois la meme obscurite et ramenait le mur
 * sous le pour-cent de reflectance — le niveau devenait noir. `normalizeTint`
 * n'en retient que la chromaticite ; `scripts/check-tint.ts` verrouille le
 * plancher de luminosite.
 */
function biomeTint(hex: string): THREE.Color {
  const [r, g, b] = normalizeTint(hex);
  return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
}

/** Applique brouillard, lumiere ambiante et teintes du biome. */
function applyBiome(biome: BiomeDef): { wall: THREE.MeshLambertMaterial; ceiling: THREE.Color } {
  scene.fog = new THREE.FogExp2(biome.fog, biome.fogDensity);
  scene.background = new THREE.Color(biome.fog);
  scene.add(new THREE.AmbientLight(biome.ambient, biome.ambientI));

  // Le materiau Lambert multiplie la texture par sa couleur : un simple clone
  // teinte suffit a donner six palettes distinctes a partir d'une texture.
  const wall = wallMat.clone();
  wall.color = biomeTint(biome.wallTint);
  return { wall, ceiling: biomeTint(biome.floorTint) };
}

/** Pose le sol et le plafond, deux grands plans textures. */
function buildFloorAndCeiling(map: CurrentFloor, biome: BiomeDef, ceilingTint: THREE.Color): void {
  const T = CFG.TILE;
  const spanX = map.width * T;
  const spanZ = map.height * T;

  const floorGeo = new THREE.PlaneGeometry(spanX, spanZ);
  floorGeo.rotateX(-Math.PI / 2);
  const floorTex = floorTexture.clone();
  floorTex.repeat.set(map.width * 2, map.height * 2);
  floorTex.needsUpdate = true;
  const floor = new THREE.Mesh(
    floorGeo,
    new THREE.MeshLambertMaterial({ map: floorTex, color: biomeTint(biome.floorTint) }),
  );
  floor.position.set(spanX / 2, 0, spanZ / 2);
  scene.add(floor);

  const ceilGeo = new THREE.PlaneGeometry(spanX, spanZ);
  ceilGeo.rotateX(Math.PI / 2);
  const ceilTex = ceilingTexture.clone();
  ceilTex.repeat.set(map.width * 2, map.height * 2);
  ceilTex.needsUpdate = true;
  const ceiling = new THREE.Mesh(
    ceilGeo, new THREE.MeshLambertMaterial({ map: ceilTex, color: ceilingTint }),
  );
  ceiling.position.set(spanX / 2, T, spanZ / 2);
  scene.add(ceiling);
}

/**
 * Vrai si le mur borde au moins une case ouverte, et merite donc d'exister.
 * Les blocs entierement entoures de murs sont invisibles depuis n'importe
 * quelle position atteignable : les instancier coute cher pour rien.
 *
 * Exportee pour le decor du menu, qui pose la meme grille.
 */
export function isWallExposed(map: CurrentFloor, x: number, y: number): boolean {
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const nx = x + dx;
    const ny = y + dy;
    // Hors carte compte comme plein : la bordure exterieure reste enterree.
    if (nx < 0 || nx >= map.width || ny < 0 || ny >= map.height) continue;
    if (map.grid[ny * map.width + nx] !== CELL.WALL) return true;
  }
  return false;
}

/** Matrice de travail, reutilisee pour positionner chaque instance de mur. */
const wallMatrix = new THREE.Matrix4();

/** Construit murs, portes, sortie, escaliers et passages secrets. */
function buildGeometry(map: CurrentFloor, wallMaterial: THREE.MeshLambertMaterial): void {
  const T = CFG.TILE;
  const wallGeo = new THREE.BoxGeometry(T, T, T);

  // Les murs visibles sont tous identiques : meme cube, meme materiau, seule
  // leur position change. Un maillage instancie les rend en un seul appel au
  // lieu de plusieurs milliers.
  const wallPositions: [number, number][] = [];
  const doorCells: { x: number; y: number; locked: boolean }[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const cell = map.grid[y * map.width + x];
      if (cell === CELL.DOOR || cell === CELL.LOCKED_DOOR) {
        doorCells.push({ x, y, locked: cell === CELL.LOCKED_DOOR });
        continue;
      }
      if (cell !== CELL.WALL) continue;
      if (!isWallExposed(map, x, y)) continue;
      wallPositions.push([x * T + T / 2, y * T + T / 2]);
    }
  }

  if (wallPositions.length > 0) {
    const walls = new THREE.InstancedMesh(wallGeo, wallMaterial, wallPositions.length);
    wallPositions.forEach(([wx, wz], i) => {
      wallMatrix.makeTranslation(wx, T / 2, wz);
      walls.setMatrixAt(i, wallMatrix);
    });
    walls.instanceMatrix.needsUpdate = true;
    // Aucune instance ne bouge ensuite.
    walls.matrixAutoUpdate = false;
    walls.updateMatrix();
    scene.add(walls);
  }

  // Les portes partagent le cube et la texture des murs : un seul lot suffit,
  // chacune n'y occupant qu'une matrice que updateDoors fera monter.
  if (doorCells.length > 0) {
    const doorBatch = new THREE.InstancedMesh(wallGeo, doorMat, doorCells.length);
    // La sphere englobante est calculee une fois, avant que les portes ne
    // montent de quatre unites : couper l'elagage evite qu'elles disparaissent.
    doorBatch.frustumCulled = false;
    doorCells.forEach((cell, index) => {
      wallMatrix.makeTranslation(cell.x * T + T / 2, T / 2, cell.y * T + T / 2);
      doorBatch.setMatrixAt(index, wallMatrix);
      registerDoor({
        slab: { kind: 'instance', batch: doorBatch, index },
        x: cell.x, y: cell.y, locked: cell.locked,
        open: false, openTimer: 0, origY: T / 2,
      }, map.width);
    });
    doorBatch.instanceMatrix.needsUpdate = true;
    doorBatch.matrixAutoUpdate = false;
    doorBatch.updateMatrix();
    scene.add(doorBatch);
  }

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const cell = map.grid[y * map.width + x];
      if (cell === CELL.EMPTY || cell === CELL.WALL) continue;
      if (cell === CELL.DOOR || cell === CELL.LOCKED_DOOR) continue;

      const wx = x * T + T / 2;
      const wz = y * T + T / 2;

      if (cell === CELL.EXIT) {
        const exitGeo = new THREE.BoxGeometry(T, T, T);
        const exit = new THREE.Mesh(exitGeo, exitMat);
        exit.position.set(wx, T / 2, wz);
        scene.add(exit);

        const frame = new THREE.LineSegments(
          new THREE.EdgesGeometry(exitGeo),
          new THREE.LineBasicMaterial({ color: CFG.COLORS.burnished }),
        );
        frame.position.copy(exit.position);
        scene.add(frame);

        const light = new THREE.PointLight(CFG.COLORS.gold, 150, T * 5);
        light.position.set(wx, T * 0.8, wz);
        scene.add(light);
      } else if (cell === CELL.STAIR_UP || cell === CELL.STAIR_DOWN) {
        buildStairs(wx, wz, cell === CELL.STAIR_UP);
      } else if (cell === CELL.SECRET_WALL) {
        // Un passage secret ressemble a un mur ordinaire mais s'ouvre comme
        // une porte : il lui faut son propre materiau, qui sera libere.
        const secret = new THREE.Mesh(wallGeo, wallMaterial.clone());
        secret.position.set(wx, T / 2, wz);
        scene.add(secret);
        registerDoor({
          slab: { kind: 'mesh', mesh: secret }, x, y, locked: false,
          open: false, openTimer: 0, origY: T / 2, secret: true,
        }, map.width);
      }
    }
  }
}

/** Plateforme lumineuse marquant un escalier. */
function buildStairs(wx: number, wz: number, goingUp: boolean): void {
  const T = CFG.TILE;
  const color = goingUp ? 0x44cc88 : 0xcc8844;

  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(T * 0.8, 0.15, T * 0.8),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6 }),
  );
  platform.position.set(wx, 0.08, wz);
  scene.add(platform);

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, T, 8),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.15 }),
  );
  pillar.position.set(wx, T / 2, wz);
  scene.add(pillar);

  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.5, 4), new THREE.MeshBasicMaterial({ color }),
  );
  arrow.position.set(wx, goingUp ? T * 0.75 : T * 0.25, wz);
  if (!goingUp) arrow.rotation.x = Math.PI;
  scene.add(arrow);

  const light = new THREE.PointLight(color, 60, T * 4);
  light.position.set(wx, T * 0.5, wz);
  scene.add(light);
}

/** Accroche des accessoires sur les faces de mur donnant sur un espace libre. */
function buildWallProps(map: CurrentFloor, biome: BiomeDef): void {
  const config = BIOME_DECOR_CONFIG[biome.name];
  if (!config) {
    console.error(`[Wolfenstom3D] Aucun decor configure pour le biome ${biome.name}.`);
    return;
  }

  const T = CFG.TILE;
  const target = Math.min(Math.floor(map.width * map.height * config.density), config.maxDecor);
  // Orientation du groupe selon le mur choisi : [dx, dy, rotation].
  const facings: [number, number, number][] = [
    [0, -1, Math.PI], [0, 1, 0], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2],
  ];

  let placed = 0;
  for (let attempt = 0; attempt < target * 4 && placed < target; attempt++) {
    const gx = randomInt(1, map.width - 2);
    const gy = randomInt(1, map.height - 2);
    if (map.grid[gy * map.width + gx] !== CELL.EMPTY) continue;

    for (const [dx, dy, rotation] of facings) {
      if (map.grid[(gy + dy) * map.width + (gx + dx)] !== CELL.WALL) continue;

      const worldX = gx * T + T / 2 + dx * T * 0.48;
      const worldZ = gy * T + T / 2 + dy * T * 0.48;

      const group = new THREE.Group();
      group.position.set(worldX, 0, worldZ);
      group.rotation.y = rotation;

      const type = config.decorTypes[Math.floor(random() * config.decorTypes.length)];
      const prop = WALL_PROPS[type];
      if (prop) prop.build(group, { biome, worldX, worldZ });
      else console.error(`[Wolfenstom3D] Accessoire mural inconnu : ${type}`);

      scene.add(group);
      placed++;
      // Une seule decoration par case, meme si plusieurs murs la bordent.
      break;
    }
  }
}

/** Meuble les salles suffisamment grandes. */
function buildFurniture(map: CurrentFloor): void {
  if (!map.rooms) return;
  const T = CFG.TILE;

  for (const room of map.rooms) {
    // Les couloirs et reduits restent nus.
    if (room.w < 4 || room.h < 4) continue;

    const count = Math.min(Math.floor(room.w * room.h * 0.05), 4);
    for (let i = 0; i < count; i++) {
      const fx = randomInt(room.x + 1, room.x + room.w - 2);
      const fy = randomInt(room.y + 1, room.y + room.h - 2);
      if (map.grid[fy * map.width + fx] !== CELL.EMPTY) continue;
      // Ne jamais bloquer le point d'apparition du joueur.
      if (fx === map.playerStart.x && fy === map.playerStart.y) continue;

      const wx = fx * T + T / 2;
      const wz = fy * T + T / 2;
      const crowded = furnitureObstacles.some((obstacle) => {
        const dx = obstacle.x - wx;
        const dz = obstacle.z - wz;
        return Math.sqrt(dx * dx + dz * dz) < T * 1.2;
      });
      if (crowded) continue;

      const group = new THREE.Group();
      group.position.set(wx, 0, wz);
      group.rotation.y = random() * Math.PI * 2;
      const radius = pickFurniture().build(group);
      group.matrixAutoUpdate = false;
      group.updateMatrix();
      scene.add(group);

      addFurnitureObstacle(wx, wz, radius);
    }
  }
}

/** Ecarte une position des meubles pour ne rien faire apparaitre dedans. */
function nudgeFromFurniture(x: number, z: number): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (const obstacle of furnitureObstacles) {
    const dx = px - obstacle.x;
    const dz = pz - obstacle.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist >= obstacle.radius + 0.6) continue;
    const clearance = obstacle.radius + 0.8;
    if (dist < 0.01) px += clearance;
    else {
      const push = clearance - dist;
      px += (dx / dist) * push;
      pz += (dz / dist) * push;
    }
  }
  return { x: px, z: pz };
}

/**
 * Fait apparaitre les ennemis, objets et barils decrits par la carte.
 *
 * Ce qui a deja ete consomme ne revient pas : un etage revisite garde ses
 * morts et ses coffres vides. Sans cela, un aller-retour d'escalier rendait
 * soins, munitions, cles et points a volonte.
 */
function spawnEntities(map: CurrentFloor): void {
  const T = CFG.TILE;
  const consumed = map._consumed;
  map.entities.forEach((entity, origin) => {
    if (consumed?.has(origin)) return;
    const spot = nudgeFromFurniture(entity.x * T + T / 2, entity.y * T + T / 2);
    switch (entity.type) {
      case 'enemy': spawnEnemy(entity.subtype ?? 0, spot.x, spot.z, false, origin); break;
      case 'health': spawnPickup('health', spot.x, spot.z, undefined, origin); break;
      case 'ammo': spawnPickup('ammo', spot.x, spot.z, undefined, origin); break;
      case 'weapon': spawnPickup('weapon', spot.x, spot.z, entity.weaponId, origin); break;
      case 'key': spawnPickup('key', spot.x, spot.z, undefined, origin); break;
      case 'barrel': spawnBarrel(spot.x, spot.z, origin); break;
      default: console.error(`[Wolfenstom3D] Type d'entite inconnu : ${entity.type}`);
    }
  });
}

/** Sement les particules en suspension propres au biome. */
function buildAmbientParticles(map: CurrentFloor, biome: BiomeDef): void {
  const config = BIOME_DECOR_CONFIG[biome.name];
  if (!config) return;

  const T = CFG.TILE;
  for (let i = 0; i < biome.particleCount; i++) {
    const x = (random() * (map.width - 2) + 1) * T;
    const z = (random() * (map.height - 2) + 1) * T;
    const gx = Math.floor(x / T);
    const gz = Math.floor(z / T);
    if (map.grid[gz * map.width + gx] !== CELL.EMPTY) continue;
    spawnBiomeParticle(x, z, config.particleType, config.particleColor);
  }
}

/* ---------- Point d'entree ---------- */

/**
 * Graine de l'habillage d'un etage.
 *
 * Distincte de celle de la carte : le plan et le decor tirent dans deux
 * suites separees, sinon poser un meuble de plus decalerait toute la
 * generation. Le domaine est melange a la graine de partie avant derivation,
 * et l'etage derive une seconde fois — deux etages d'un meme niveau n'ont
 * aucune raison de se ressembler.
 */
const DECOR_DOMAIN = 0x5D2C0B;

function decorSeed(levelIdx: number, floorIdx: number): number {
  return deriveSeed(deriveSeed(getRunSeed() ^ DECOR_DOMAIN, levelIdx), floorIdx);
}

/**
 * Construit un etage complet. La carte multi-etages est conservee entre les
 * changements d'etage d'un meme niveau, pour qu'un aller-retour retrouve les
 * lieux tels qu'ils ont ete generes.
 */
export function buildLevel(levelIdx: number, floorIdx = 0): void {
  clearLevel();

  if (!world.currentMapData || world.currentMapData._levelIdx !== levelIdx) {
    const mapData = getMap(levelIdx);
    mapData._levelIdx = levelIdx;
    world.currentMapData = mapData;
  }

  world.currentFloor = floorIdx;
  const map = world.currentMapData.floors[floorIdx] as CurrentFloor;
  map._rooms = map.rooms ?? [];
  world.currentMap = map;
  resetArenaState();

  const biome = getBiome(levelIdx);
  const { wall, ceiling } = applyBiome(biome);

  // Tout ce qui suit tire son hasard de la graine de partie : deux descentes
  // de meme code trouvent le meme habillage, et donc les memes collisions de
  // mobilier. La graine est relachee dans le `finally` — la garder posee
  // figerait ensuite les lampes et les etincelles en boucles identiques.
  setDecorSeed(decorSeed(levelIdx, floorIdx));
  try {
    buildFloorAndCeiling(map, biome, ceiling);
    buildGeometry(map, wall);
    buildStructuralDecor(map);
    placeLamps(map, biome);
    buildWallProps(map, biome);
    buildGroundDecor(map, biome, levelIdx);
    buildFurniture(map);

    // Une seule traversee couvre les groupes de props muraux, ceux du mobilier,
    // celui de la structure et les meshes poses directement au monde. Entites et
    // particules ne portent pas de cle : elles sont ignorees sans liste noire.
    absorbBatched(scene);
    flushBatches(scene);

    // Les lueurs d'effet sont creees ici, eteintes : le moteur recompile tous
    // ses programmes des que le nombre de lumieres change, et les allumer au
    // premier tir faisait payer ce prix en plein combat.
    initMuzzleLight();
    initProjectileLight();

    spawnEntities(map);
    buildAmbientParticles(map, biome);
  } finally {
    setDecorSeed(null);
  }

  // Mise en place du joueur au point de depart de l'etage.
  const T = CFG.TILE;
  player.x = map.playerStart.x * T + T / 2;
  player.z = map.playerStart.y * T + T / 2;
  player.angle = map.playerStart.angle || 0;
  player.pitch = 0;
  // Cadre la camera des la premiere image, avant meme que la boucle ne tourne.
  camera.position.set(player.x, CFG.PLAYER_HEIGHT, player.z);
  camera.rotation.set(0, -player.angle, 0, 'YXZ');

  initMinimap();
}
