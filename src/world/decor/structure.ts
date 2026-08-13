/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                   world/decor/structure.ts */
/*                                                                            */
/*   Relief architectural : colonnes de tuyauterie dans les angles, poutrelles */
/*   au centre des grandes salles et bouches d'aeration au plafond. De quoi   */
/*   donner du volume a des couloirs autrement parfaitement lisses.           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../../config/constants';
import { random } from '../../core/rng';
import { scene } from '../../core/renderer';
import { CELL, type CurrentFloor } from '../../core/types';
import { createPoint } from '../../fx/ambientPoints';
import { addAmbientParticle } from '../../fx/particles';
import { batched } from './batcher';

/** Proportion d'angles interieurs recevant une colonne. */
const CORNER_FILL_RATIO = 0.33;

/** Ecart de la colonne par rapport au centre de la case, vers l'angle. */
const CORNER_OFFSET = 0.42;

/** Une salle merite une poutrelle centrale au-dela de cette taille. */
const PILLAR_MIN_SIZE = 5;

/** Nombre de bouches d'aeration par niveau. */
const VENT_MIN = 3;
const VENT_MAX = 5;

/**
 * Ajoute le relief structurel du niveau.
 *
 * Tout part au lot : un niveau profond compte plusieurs centaines de colliers,
 * qui se rendent alors en un seul appel.
 */
export function buildStructuralDecor(map: CurrentFloor): void {
  const T = CFG.TILE;
  const { width, height } = map;
  const group = new THREE.Group();

  const pipeRecipe = () => ({
    geometry: new THREE.CylinderGeometry(0.06, 0.06, T, 8),
    material: new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass }),
  });
  const jointRecipe = () => ({
    geometry: new THREE.CylinderGeometry(0.08, 0.08, 0.06, 6),
    material: new THREE.MeshLambertMaterial({ color: CFG.COLORS.copper }),
  });
  const beamRecipe = () => ({
    geometry: new THREE.BoxGeometry(0.15, T, 0.15),
    material: new THREE.MeshLambertMaterial({ color: 0x333333 }),
  });

  /* -- Colonnes dans les angles interieurs -- */
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (map.grid[y * width + x] !== CELL.EMPTY) continue;

      const north = map.grid[(y - 1) * width + x] === CELL.WALL;
      const south = map.grid[(y + 1) * width + x] === CELL.WALL;
      const east = map.grid[y * width + (x + 1)] === CELL.WALL;
      const west = map.grid[y * width + (x - 1)] === CELL.WALL;

      // Un angle se forme quand deux murs perpendiculaires se rencontrent.
      let offsetX = 0;
      let offsetZ = 0;
      if (north && east) { offsetX = CORNER_OFFSET; offsetZ = -CORNER_OFFSET; }
      else if (north && west) { offsetX = -CORNER_OFFSET; offsetZ = -CORNER_OFFSET; }
      else if (south && east) { offsetX = CORNER_OFFSET; offsetZ = CORNER_OFFSET; }
      else if (south && west) { offsetX = -CORNER_OFFSET; offsetZ = CORNER_OFFSET; }
      else continue;

      if (random() > CORNER_FILL_RATIO) continue;

      const px = x * T + T / 2 + offsetX * T;
      const pz = y * T + T / 2 + offsetZ * T;

      const pipe = batched('struct_pipe', pipeRecipe);
      pipe.position.set(px, T / 2, pz);
      group.add(pipe);

      // Colliers repartis sur toute la hauteur.
      for (let jointY = 0.25; jointY < T; jointY += 0.5) {
        const joint = batched('struct_joint', jointRecipe);
        joint.position.set(px, jointY, pz);
        group.add(joint);
      }
    }
  }

  /* -- Poutrelle centrale des grandes salles -- */
  for (const room of map._rooms ?? []) {
    if (room.w <= PILLAR_MIN_SIZE || room.h <= PILLAR_MIN_SIZE) continue;
    const beam = batched('struct_beam', beamRecipe);
    beam.position.set((room.x + room.w * 0.5) * T, T / 2, (room.y + room.h * 0.5) * T);
    group.add(beam);
  }

  // Tout ce relief est immobile : inutile de recalculer ses matrices.
  group.matrixAutoUpdate = false;
  group.updateMatrix();
  scene.add(group);

  buildCeilingVents(map);
}

/** Bouches d'aeration au plafond, crachant un filet de vapeur vers le bas. */
function buildCeilingVents(map: CurrentFloor): void {
  const T = CFG.TILE;
  const target = VENT_MIN + Math.floor(random() * (VENT_MAX - VENT_MIN + 1));

  const ventRecipe = () => ({
    geometry: new THREE.CylinderGeometry(0.15, 0.15, 0.1, 8),
    material: new THREE.MeshLambertMaterial({ color: 0x444444 }),
  });
  /** Teinte du filet de vapeur, commune a toutes les bouches de l'etage. */
  const ventSteamColor = new THREE.Color(0xeeddcc);

  let placed = 0;
  // Nombre d'essais borne : sur une carte tres cloisonnee, les cases vides
  // tirees au hasard peuvent manquer.
  for (let attempt = 0; attempt < 40 && placed < target; attempt++) {
    const x = 1 + Math.floor(random() * (map.width - 2));
    const y = 1 + Math.floor(random() * (map.height - 2));
    if (map.grid[y * map.width + x] !== CELL.EMPTY) continue;

    const px = x * T + T / 2;
    const pz = y * T + T / 2;

    const vent = batched('struct_vent', ventRecipe);
    vent.position.set(px, T - 0.05, pz);
    scene.add(vent);

    // Le filet de vapeur est un point : il change d'opacite a chaque image, ce
    // qu'un lot instancie ne sait pas rendre, et il vit en coordonnees monde.
    const wisp = createPoint('vent_steam', 0.24, ventSteamColor, 0.18);
    wisp.position.set(px, T - 0.1, pz);

    addAmbientParticle({
      mesh: wisp, type: 'ambient', subtype: 'vent_steam',
      baseX: px, baseZ: pz,
      vx: (random() - 0.5) * 0.02, vy: -0.05, vz: (random() - 0.5) * 0.02,
      life: Infinity, baseY: T - 0.1,
    });

    placed++;
  }
}
