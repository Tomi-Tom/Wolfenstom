/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    world/decor/wallProps.ts */
/*                                                                            */
/*   Accessoires muraux : tuyaux, engrenages, manometres, chaines, cranes...  */
/*   Chaque type est une entree de WALL_PROPS ; les biomes choisissent        */
/*   lesquels ils autorisent (voir config/biomes).                            */
/*                                                                            */
/*   Repere local du groupe : origine au pied du mur, +Z vers la salle.       */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../../config/constants';
import { random } from '../../core/rng';
import type { BiomeDef } from '../../core/types';
import { randomRange } from '../../core/utils';
import { addAmbientParticle } from '../../fx/particles';
import { registerAnimatedDecor } from '../animatedDecor';
import { batched, batchedTinted } from './batcher';

/** Contexte fourni a la construction d'un accessoire. */
export interface WallPropContext {
  biome: BiomeDef;
  /** Position monde du groupe, pour les elements qui doivent la connaitre. */
  worldX: number;
  worldZ: number;
}

export interface WallPropDef {
  build: (group: THREE.Group, ctx: WallPropContext) => void;
}

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
const basic = (color: number) => new THREE.MeshBasicMaterial({ color });
const T = () => CFG.TILE;

export const WALL_PROPS: Record<string, WallPropDef> = {
  /* -- Conduite horizontale, parfois fuyante. -- */
  pipe: {
    build: (group) => {
      const height = randomRange(0.8, 2.3);
      const pipe = batched('prop_pipe_body', () => ({
        geometry: new THREE.CylinderGeometry(0.04, 0.04, T() * 0.6, 6),
        material: lambert(CFG.COLORS.copper),
      }));
      pipe.rotation.z = Math.PI / 2;
      pipe.position.y = height;
      group.add(pipe);

      for (const offset of [-0.3, 0.3]) {
        const joint = batched('prop_pipe_joint', () => ({
          geometry: new THREE.CylinderGeometry(0.06, 0.06, 0.08, 6),
          material: lambert(CFG.COLORS.brass),
        }));
        joint.rotation.z = Math.PI / 2;
        joint.position.set(offset * T() * 0.5, height, 0);
        group.add(joint);
      }

      // Une conduite sur trois laisse echapper un filet de vapeur.
      if (random() >= 0.3) return;
      const wisp = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 4, 4),
        new THREE.MeshBasicMaterial({ color: 0xddccaa, transparent: true, opacity: 0.15 }),
      );
      wisp.position.set(0, height + 0.08, 0.05);
      group.add(wisp);
      addAmbientParticle({
        mesh: wisp, type: 'ambient', subtype: 'pipe_steam',
        baseX: wisp.position.x, baseZ: wisp.position.z,
        vx: 0, vy: 0.08, vz: 0.02, life: Infinity, baseY: wisp.position.y,
      });
    },
  },

  /* -- Engrenage tournant sur son axe. -- */
  gear: {
    build: (group) => {
      const gear = new THREE.Mesh(
        new THREE.TorusGeometry(randomRange(0.2, 0.35), 0.04, 6, 12), lambert(CFG.COLORS.brass),
      );
      gear.position.y = randomRange(1, 2.5);
      group.add(gear);
      registerAnimatedDecor({ kind: 'gear', mesh: gear, speed: (random() - 0.5) * 0.5 });

      const axle = batched('prop_gear_axle', () => ({
        geometry: new THREE.CylinderGeometry(0.03, 0.03, 0.1, 6),
        material: lambert(0x444444),
      }));
      axle.rotation.x = Math.PI / 2;
      axle.position.y = gear.position.y;
      group.add(axle);
    },
  },

  /* -- Plaque rivetee. -- */
  plate: {
    build: (group) => {
      const plate = batched('prop_plate', () => ({
        geometry: new THREE.BoxGeometry(1, 1, 1),
        material: lambert(0x2a2018),
      }));
      plate.scale.set(randomRange(0.6, 1), randomRange(0.4, 0.7), 0.03);
      plate.position.y = randomRange(0.8, 2.3);
      group.add(plate);

      for (const [rx, ry] of [[-0.25, -0.15], [0.25, -0.15], [-0.25, 0.15], [0.25, 0.15]]) {
        const rivet = batched('prop_rivet', () => ({
          geometry: new THREE.SphereGeometry(0.02, 4, 4),
          material: lambert(CFG.COLORS.brass),
        }));
        rivet.position.set(rx, plate.position.y + ry, 0.02);
        group.add(rivet);
      }
    },
  },

  /* -- Grille d'aeration, parfois retroeclairee. -- */
  vent: {
    build: (group, ctx) => {
      const frame = batched('prop_vent_frame', () => ({
        geometry: new THREE.BoxGeometry(0.5, 0.35, 0.02),
        material: lambert(0x333333),
      }));
      frame.position.y = randomRange(1.2, 2.2);
      group.add(frame);

      for (let s = -2; s <= 2; s++) {
        const slat = batched('prop_vent_slat', () => ({
          geometry: new THREE.BoxGeometry(0.45, 0.015, 0.03),
          material: lambert(0x222222),
        }));
        slat.position.set(0, frame.position.y + s * 0.06, 0.01);
        group.add(slat);
      }

      if (random() >= 0.4) return;
      const glow = new THREE.PointLight(ctx.biome.lamp, 3, 2.5);
      glow.position.set(0, frame.position.y, -0.1);
      group.add(glow);
    },
  },

  /* -- Chaine suspendue qui balance. -- */
  chain: {
    build: (group) => {
      const length = 3 + Math.floor(random() * 4);
      const links: THREE.Mesh[] = [];
      for (let i = 0; i < length; i++) {
        const link = new THREE.Mesh(
          new THREE.TorusGeometry(0.04, 0.012, 4, 6), lambert(0x555555),
        );
        link.position.y = T() - 0.1 - i * 0.1;
        // Un maillon sur deux est pose a angle droit du precedent.
        link.rotation.x = i % 2 === 0 ? 0 : Math.PI / 2;
        group.add(link);
        links.push(link);
      }
      registerAnimatedDecor({ kind: 'chain', links, phase: random() * Math.PI * 2 });
    },
  },

  /* -- Affiche encadree de laiton. -- */
  poster: {
    build: (group) => {
      // Teintes sepia : le nuancier du jeu, jamais de couleur franche. Elles
      // sont trop nombreuses pour une cle chacune, d'ou la teinte par instance.
      const poster = batchedTinted(
        'prop_poster',
        () => ({ geometry: new THREE.BoxGeometry(0.4, 0.5, 0.01), material: basic(0xffffff) }),
        new THREE.Color().setHSL(random() * 0.12 + 0.06, 0.5, 0.2),
      );
      poster.position.y = randomRange(1.3, 1.8);
      group.add(poster);

      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.42, 0.52, 0.01)),
        new THREE.LineBasicMaterial({ color: CFG.COLORS.brass }),
      );
      border.position.copy(poster.position);
      group.add(border);
    },
  },

  /* -- Manometre a aiguille oscillante. -- */
  gauge: {
    build: (group) => {
      const radius = randomRange(0.18, 0.26);
      const face = batched('prop_gauge_face', () => ({
        geometry: new THREE.CircleGeometry(1, 16),
        material: lambert(0x1a1208),
      }));
      face.scale.set(radius, radius, 1);
      face.position.set(0, randomRange(1, 2.5), 0.02);
      group.add(face);

      // Lunette : tore a rayon tire au hasard, il ne peut pas rejoindre un lot.
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.02, 8, 16), lambert(CFG.COLORS.brass),
      );
      rim.position.copy(face.position);
      rim.position.z = 0.03;
      group.add(rim);

      const needle = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, radius * 0.8, 0.005), basic(0xcc3322),
      );
      needle.position.copy(face.position);
      needle.position.z = 0.04;
      group.add(needle);

      registerAnimatedDecor({
        kind: 'gauge', needle, speed: randomRange(0.5, 2.5), range: randomRange(0.8, 1.3),
      });
    },
  },

  /* -- Volant de vanne. -- */
  valve: {
    build: (group) => {
      const radius = randomRange(0.12, 0.18);
      const height = randomRange(0.9, 2.1);

      // Le cerclage du volant a un rayon tire au hasard : il reste seul.
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.015, 6, 12), lambert(0x993322),
      );
      rim.position.set(0, height, 0.06);
      group.add(rim);

      for (let s = 0; s < 4; s++) {
        const spoke = batched('prop_valve_spoke', () => ({
          geometry: new THREE.CylinderGeometry(1, 1, 1, 4),
          material: lambert(0x993322),
        }));
        spoke.scale.set(0.008, radius * 2, 0.008);
        spoke.rotation.z = (s * Math.PI) / 4;
        spoke.position.copy(rim.position);
        group.add(spoke);
      }

      const hub = batched('prop_valve_hub', () => ({
        geometry: new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8),
        material: lambert(0x444444),
      }));
      hub.rotation.x = Math.PI / 2;
      hub.position.set(0, height, 0.04);
      group.add(hub);
    },
  },

  /* -- Ecran cathodique gresillant. -- */
  screen: {
    build: (group, ctx) => {
      const width = randomRange(0.35, 0.5);
      const height = randomRange(0.25, 0.35);
      const y = randomRange(1.2, 2.2);

      const frame = batched('prop_screen_frame', () => ({
        geometry: new THREE.BoxGeometry(1, 1, 1),
        material: lambert(0x222222),
      }));
      frame.scale.set(width + 0.04, height + 0.04, 0.04);
      frame.position.set(0, y, 0.02);
      group.add(frame);

      const face = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, 0.005),
        new THREE.MeshBasicMaterial({ color: 0x050a08, transparent: true, opacity: 0.9 }),
      );
      face.position.set(0, y, 0.05);
      group.add(face);

      const line = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.9, 0.005, 0.001),
        new THREE.MeshBasicMaterial({ color: ctx.biome.lamp, transparent: true, opacity: 0.3 }),
      );
      line.position.set(0, y, 0.06);
      group.add(line);

      registerAnimatedDecor({ kind: 'screen', line, face, height, timer: 0 });
    },
  },

  /* -- Cable pendant en chainette. -- */
  cable: {
    build: (group) => {
      const segments = 8 + Math.floor(random() * 4);
      const offsetX = (random() - 0.5) * 0.6;
      const sag = randomRange(0.15, 0.35);
      for (let i = 0; i < segments; i++) {
        const t = i / (segments - 1);
        const segment = batched('prop_cable_segment', () => ({
          geometry: new THREE.SphereGeometry(0.015, 4, 4),
          material: lambert(0x333333),
        }));
        // Le ventre du cable suit un demi-sinus entre ses deux points d'ancrage.
        segment.position.set(
          offsetX + Math.sin(t * Math.PI) * sag,
          T() - 0.1 - t * (T() * 0.6),
          0.05,
        );
        group.add(segment);
      }
    },
  },

  /* -- Crane fiche au mur. -- */
  skull: {
    build: (group) => {
      const cranium = batched('prop_skull_cranium', () => ({
        geometry: new THREE.SphereGeometry(0.12, 6, 6),
        material: lambert(0xd4c8a0),
      }));
      cranium.scale.set(1, 1.1, 0.9);
      cranium.position.y = randomRange(1.2, 2.2);
      group.add(cranium);

      for (const ex of [-0.04, 0.04]) {
        const socket = batched('prop_skull_socket', () => ({
          geometry: new THREE.SphereGeometry(0.03, 4, 4),
          material: basic(0x111111),
        }));
        socket.position.set(ex, cranium.position.y + 0.02, 0.08);
        group.add(socket);
      }

      const jaw = batched('prop_skull_jaw', () => ({
        geometry: new THREE.BoxGeometry(0.1, 0.04, 0.06),
        material: lambert(0xc4b890),
      }));
      jaw.position.set(0, cranium.position.y - 0.1, 0.06);
      group.add(jaw);
    },
  },

  /* -- Grappe de cristaux luminescents. -- */
  crystal: {
    build: (group, ctx) => {
      const count = 2 + Math.floor(random() * 3);
      const baseY = randomRange(0.8, 2.3);
      const color = new THREE.Color(ctx.biome.lamp);

      for (let i = 0; i < count; i++) {
        const crystal = batched('prop_crystal', () => ({
          geometry: new THREE.ConeGeometry(1, 1, 5),
          material: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 }),
        }));
        const width = randomRange(0.04, 0.07);
        crystal.scale.set(width, randomRange(0.15, 0.4), width);
        crystal.position.set((random() - 0.5) * 0.2, baseY + i * 0.08, 0.03);
        crystal.rotation.z = (random() - 0.5) * 0.6;
        crystal.rotation.x = (random() - 0.5) * 0.3;
        group.add(crystal);
      }

      const glow = new THREE.PointLight(ctx.biome.lamp, 8, 3);
      glow.position.set(0, baseY + 0.1, 0.1);
      group.add(glow);
    },
  },

  /* -- Croc de boucherie au bout de sa chaine. -- */
  hook: {
    build: (group) => {
      const length = 4 + Math.floor(random() * 3);
      for (let i = 0; i < length; i++) {
        // Contrairement a la chaine, ces maillons ne bougent jamais.
        const link = batched('prop_hook_link', () => ({
          geometry: new THREE.TorusGeometry(0.04, 0.012, 4, 6),
          material: lambert(0x555555),
        }));
        link.position.y = T() - 0.1 - i * 0.1;
        link.rotation.x = i % 2 === 0 ? 0 : Math.PI / 2;
        group.add(link);
      }

      const curve = batched('prop_hook_curve', () => ({
        geometry: new THREE.TorusGeometry(0.06, 0.015, 6, 8, Math.PI),
        material: lambert(0x888888),
      }));
      curve.position.y = T() - 0.1 - length * 0.1;
      curve.rotation.z = Math.PI;
      group.add(curve);

      const stem = batched('prop_hook_stem', () => ({
        geometry: new THREE.CylinderGeometry(0.015, 0.015, 0.12, 4),
        material: lambert(0x888888),
      }));
      stem.position.y = curve.position.y + 0.1;
      group.add(stem);
    },
  },
};
