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

export interface FurnitureDef {
  id: string;
  /** Poids relatif dans le tirage ; les poids n'ont pas a totaliser 100. */
  weight: number;
  /** Construit le meuble et renvoie le rayon qu'il bloque. */
  build: (group: THREE.Group) => number;
}

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });

/** Quatre pieds identiques aux coins d'un plateau. */
function addLegs(
  group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material,
  spreadX: number, spreadZ: number, height: number,
): void {
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(geometry, material);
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

      const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.05, depth), lambert(0x2a1a0a));
      top.position.y = height;
      group.add(top);

      addLegs(
        group, new THREE.CylinderGeometry(0.03, 0.03, height, 4), lambert(0x1a1208),
        width / 2 - 0.05, depth / 2 - 0.05, height,
      );

      // Un objet oublie sur la table, une fois sur deux.
      if (Math.random() < 0.5) {
        const item = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.1, 0.1), lambert(CFG.COLORS.brass),
        );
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

      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.4), lambert(0x2a1a0a));
      seat.position.y = seatHeight;
      group.add(seat);

      const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.04), lambert(0x2a1a0a));
      back.position.set(0, seatHeight + 0.24, -0.18);
      group.add(back);

      addLegs(
        group, new THREE.CylinderGeometry(0.02, 0.02, seatHeight, 4), lambert(0x1a1208),
        0.16, 0.16, seatHeight,
      );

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
        const crate = new THREE.Mesh(
          new THREE.BoxGeometry(size, size, size), lambert(0x3a2818),
        );
        crate.position.y = stackY + size / 2;
        crate.rotation.y = Math.random() * 0.3;
        group.add(crate);

        // Planche clouee en travers d'une face.
        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(size * 0.9, 0.02, 0.04), lambert(0x2a1a08),
        );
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

      const back = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, 0.04), lambert(0x1a1208),
      );
      back.position.y = height / 2;
      group.add(back);

      const shelves = 3 + Math.floor(Math.random() * 2);
      for (let i = 0; i < shelves; i++) {
        const y = (i + 1) * height / (shelves + 1);
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(width, 0.03, 0.25), lambert(0x2a1a0a),
        );
        board.position.set(0, y, 0.12);
        group.add(board);

        if (Math.random() >= 0.6) continue;
        const item = new THREE.Mesh(
          new THREE.BoxGeometry(randomRange(0.08, 0.18), randomRange(0.12, 0.2), 0.08),
          lambert(new THREE.Color().setHSL(Math.random() * 0.1 + 0.05, 0.3, 0.15).getHex()),
        );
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

      const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, depth), lambert(0x3a2818));
      top.position.y = height;
      group.add(top);

      addLegs(
        group, new THREE.BoxGeometry(0.08, height, 0.08), lambert(0x2a1a0a),
        width / 2 - 0.06, depth / 2 - 0.06, height,
      );

      const wrench = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.3, 4), lambert(0x555555),
      );
      wrench.rotation.z = Math.PI / 2;
      wrench.position.set(0.2, height + 0.04, 0);
      group.add(wrench);

      const gear = new THREE.Mesh(
        new THREE.TorusGeometry(0.06, 0.015, 6, 8), lambert(CFG.COLORS.brass),
      );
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

        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(radius, radius * 1.05, height, 8), lambert(0x2a2018),
        );
        body.position.set(x, height / 2, z);
        group.add(body);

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
