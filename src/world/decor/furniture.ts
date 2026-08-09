/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                   world/decor/furniture.ts */
/*                                                                            */
/*   Mobilier des salles. Chaque meuble declare son poids de tirage et le     */
/*   rayon d'obstacle qu'il oppose au joueur — la ou six seuils numeriques    */
/*   devaient etre recalcules a la main a chaque ajout.                       */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../../config/constants';
import { randomRange } from '../../core/utils';
import { batched, batchedTinted, type BatchRecipe } from './batcher';

export interface FurnitureDef {
  id: string;
  /** Poids relatif dans le tirage ; les poids n'ont pas a totaliser 100. */
  weight: number;
  /** Construit le meuble et renvoie le rayon qu'il bloque. */
  build: (group: THREE.Group) => number;
}

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });

/* ---------- Recettes de lot ---------- */

/**
 * Les dimensions tirees au hasard passent par `mesh.scale` sur une geometrie
 * unite : c'est ce qui permet a des meubles de tailles differentes de partager
 * un meme lot. Aucune de ces geometries ne survit au niveau.
 */
const unitBox = (color: number): BatchRecipe => () => ({
  geometry: new THREE.BoxGeometry(1, 1, 1),
  material: lambert(color),
});

const unitLeg = (color: number): BatchRecipe => () => ({
  geometry: new THREE.CylinderGeometry(1, 1, 1, 4),
  material: lambert(color),
});

/** Bois clair : plateaux, assises, dossiers, etageres. */
const WOOD = 'furn_wood';
const woodRecipe = unitBox(0x2a1a0a);

/** Bois sombre : montants d'etagere. */
const DARK = 'furn_dark';
const darkRecipe = unitBox(0x1a1208);

/** Pied tourne, commun aux tables et aux chaises. */
const LEG = 'furn_leg';
const legRecipe = unitLeg(0x1a1208);

/** Caisses, plateaux d'etabli et planches clouees. */
const CRATE = 'furn_crate';
const crateRecipe = unitBox(0x3a2818);
const PLANK = 'furn_plank';
const plankRecipe = unitBox(0x2a1a08);

/** Bibelot de laiton oublie sur une table. */
const TRINKET = 'furn_trinket';
const trinketRecipe = unitBox(CFG.COLORS.brass);

/** Quatre pieds identiques aux coins d'un plateau. */
function addLegs(
  group: THREE.Group, key: string, recipe: BatchRecipe,
  spreadX: number, spreadZ: number, height: number, radius: number,
): void {
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = batched(key, recipe);
    leg.scale.set(radius, height, radius);
    leg.position.set(sx * spreadX, height / 2, sz * spreadZ);
    group.add(leg);
  }
}

export const FURNITURE: FurnitureDef[] = [
  {
    id: 'table',
    weight: 25,
    build: (group) => {
      const width = randomRange(0.8, 1.4);
      const depth = randomRange(0.6, 1);
      const height = randomRange(0.75, 0.85);

      const top = batched(WOOD, woodRecipe);
      top.scale.set(width, 0.05, depth);
      top.position.y = height;
      group.add(top);

      addLegs(group, LEG, legRecipe, width / 2 - 0.05, depth / 2 - 0.05, height, 0.03);

      // Un objet oublie sur la table, une fois sur deux.
      if (Math.random() < 0.5) {
        const item = batched(TRINKET, trinketRecipe);
        item.scale.set(0.15, 0.1, 0.1);
        item.position.set(
          (Math.random() - 0.5) * width * 0.5, height + 0.07, (Math.random() - 0.5) * depth * 0.3,
        );
        group.add(item);
      }

      return Math.max(width, depth) * 0.6;
    },
  },

  {
    id: 'chair',
    weight: 15,
    build: (group) => {
      const seatHeight = 0.45;

      const seat = batched(WOOD, woodRecipe);
      seat.scale.set(0.4, 0.04, 0.4);
      seat.position.y = seatHeight;
      group.add(seat);

      const back = batched(WOOD, woodRecipe);
      back.scale.set(0.4, 0.45, 0.04);
      back.position.set(0, seatHeight + 0.24, -0.18);
      group.add(back);

      addLegs(group, LEG, legRecipe, 0.16, 0.16, seatHeight, 0.02);

      return 0.4;
    },
  },

  {
    id: 'crates',
    weight: 20,
    build: (group) => {
      const count = 1 + Math.floor(Math.random() * 2);
      let stackY = 0;
      for (let i = 0; i < count; i++) {
        const size = randomRange(0.4, 0.7);
        const crate = batched(CRATE, crateRecipe);
        crate.scale.set(size, size, size);
        crate.position.y = stackY + size / 2;
        crate.rotation.y = Math.random() * 0.3;
        group.add(crate);

        // Planche clouee en travers d'une face.
        const plank = batched(PLANK, plankRecipe);
        plank.scale.set(size * 0.9, 0.02, 0.04);
        plank.position.set(0, crate.position.y, size / 2 + 0.01);
        plank.rotation.z = 0.7;
        group.add(plank);

        stackY += size;
      }
      return 0.5;
    },
  },

  {
    id: 'shelf',
    weight: 15,
    build: (group) => {
      const height = randomRange(1.5, 2.3);
      const width = randomRange(0.8, 1.2);

      const back = batched(DARK, darkRecipe);
      back.scale.set(width, height, 0.04);
      back.position.y = height / 2;
      group.add(back);

      const shelves = 3 + Math.floor(Math.random() * 2);
      for (let i = 0; i < shelves; i++) {
        const y = (i + 1) * height / (shelves + 1);
        const board = batched(WOOD, woodRecipe);
        board.scale.set(width, 0.03, 0.25);
        board.position.set(0, y, 0.12);
        group.add(board);

        if (Math.random() >= 0.6) continue;
        // Teinte libre : elle voyage par instance, le materiau reste blanc.
        const item = batchedTinted(
          'furn_shelf_item', unitBox(0xffffff),
          new THREE.Color().setHSL(Math.random() * 0.1 + 0.05, 0.3, 0.15),
        );
        item.scale.set(randomRange(0.08, 0.18), randomRange(0.12, 0.2), 0.08);
        item.position.set((Math.random() - 0.5) * width * 0.6, y + 0.08, 0.12);
        group.add(item);
      }

      return 0.5;
    },
  },

  {
    id: 'workbench',
    weight: 13,
    build: (group) => {
      const width = randomRange(1.2, 1.6);
      const depth = 0.6;
      const height = 0.85;

      const top = batched(CRATE, crateRecipe);
      top.scale.set(width, 0.06, depth);
      top.position.y = height;
      group.add(top);

      // Pieds carres : la meme cle que les plateaux, a l'echelle d'un montant.
      addLegs(group, WOOD, woodRecipe, width / 2 - 0.06, depth / 2 - 0.06, height, 0.08);

      const wrench = batched('furn_wrench', () => ({
        geometry: new THREE.CylinderGeometry(0.015, 0.015, 0.3, 4),
        material: lambert(0x555555),
      }));
      wrench.rotation.z = Math.PI / 2;
      wrench.position.set(0.2, height + 0.04, 0);
      group.add(wrench);

      // Engrenage a dimensions fixes et parfaitement immobile : il part au lot.
      const gear = batched('furn_gear', () => ({
        geometry: new THREE.TorusGeometry(0.06, 0.015, 6, 8),
        material: lambert(CFG.COLORS.brass),
      }));
      gear.position.set(-0.2, height + 0.04, 0.1);
      group.add(gear);

      return Math.max(width, depth) * 0.6;
    },
  },

  {
    id: 'barrel_group',
    weight: 12,
    build: (group) => {
      const count = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < count; i++) {
        const radius = randomRange(0.25, 0.35);
        const height = randomRange(0.8, 1.1);
        const x = (Math.random() - 0.5) * 0.6;
        const z = (Math.random() - 0.5) * 0.6;

        // Le fut s'evase d'un rapport fixe : la mise a l'echelle le respecte.
        const body = batched('furn_barrel_body', () => ({
          geometry: new THREE.CylinderGeometry(1, 1.05, 1, 8),
          material: lambert(0x2a2018),
        }));
        body.scale.set(radius, height, radius);
        body.position.set(x, height / 2, z);
        group.add(body);

        // Cerclage : tore a rayon tire au hasard, il reste un mesh a lui seul.
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(radius + 0.01, 0.02, 6, 12), lambert(0x444444),
        );
        band.rotation.x = Math.PI / 2;
        band.position.set(x, height / 2, z);
        group.add(band);
      }
      return 0.7;
    },
  },
];

const TOTAL_WEIGHT = FURNITURE.reduce((sum, item) => sum + item.weight, 0);

/** Tire un meuble au hasard, proportionnellement a son poids. */
export function pickFurniture(): FurnitureDef {
  let roll = Math.random() * TOTAL_WEIGHT;
  for (const item of FURNITURE) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return FURNITURE[FURNITURE.length - 1];
}
