/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          fx/particles.ts   */
/*                                                                            */
/*   Deux familles de particules cohabitent : les rafales ephemeres (impacts, */
/*   explosions, vapeur) soumises a la gravite, et les particules d'ambiance  */
/*   permanentes qui flottent en boucle. Le comportement de chaque ambiance   */
/*   est decrit dans PARTICLE_KINDS — en ajouter une = ajouter une entree.    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { scene } from '../core/renderer';
import { shareGeometry } from '../core/sharedResources';
import { particles, world } from '../core/state';
import { randomRange } from '../core/utils';
import type { Particle } from '../core/types';

/** Plafond de particules simultanees : au-dela, les plus anciennes rafales sautent. */
const MAX_PARTICLES = 150;

/** Gravite appliquee aux rafales, en unites par seconde carree. */
const BURST_GRAVITY = 5;

/**
 * Sphere unite partagee par toutes les rafales : la taille est obtenue par
 * mise a l'echelle du mesh. Une explosion de baril generait sinon cinquante
 * geometries et autant d'envois vers la carte graphique en une seule image.
 */
const BURST_GEOMETRY = shareGeometry(new THREE.SphereGeometry(1, 4, 4));

/* ---------- Registre des ambiances ---------- */

interface ParticleKind {
  /** Etat initial tire au sort au moment de peupler le niveau. */
  spawn: () => { y: number; size: number; opacity: number; vy: number };
  /** Animation par image. `t` est l'horloge globale en millisecondes. */
  update: (p: Particle, dt: number, t: number) => void;
}

const opacityOf = (p: Particle) => p.mesh.material as THREE.MeshBasicMaterial;

/** Derive vers le haut avec ondulation, puis retombe au sol. */
function updateEmbers(p: Particle, dt: number, t: number): void {
  const i = p.phase;
  p.mesh.position.y += p.vy * dt;
  p.mesh.position.x += Math.sin(t * 0.003 + i) * 0.003;
  p.mesh.position.z += Math.cos(t * 0.002 + i * 0.7) * 0.002;
  opacityOf(p).opacity = 0.1 + Math.abs(Math.sin(t * 0.005 + i)) * 0.2;
  if (p.mesh.position.y > CFG.TILE * 0.8) {
    p.mesh.position.y = 0;
    p.mesh.position.x += (Math.random() - 0.5) * 2;
    p.mesh.position.z += (Math.random() - 0.5) * 2;
  }
}

/** Flotte lentement en trois dimensions, sans direction privilegiee. */
function updateSpores(p: Particle, _dt: number, t: number): void {
  const i = p.phase;
  p.mesh.position.y += Math.sin(t * 0.0005 + i) * 0.003;
  p.mesh.position.x += Math.sin(t * 0.0008 + i * 1.3) * 0.002;
  p.mesh.position.z += Math.cos(t * 0.0006 + i * 0.9) * 0.002;
  if (p.mesh.position.y > CFG.TILE * 0.3 || p.mesh.position.y < 0) p.mesh.position.y = 0.05;
}

/** Oscille sur place en pulsant : eclats en suspension du biome Void. */
function updateCrystalFloat(p: Particle, _dt: number, t: number): void {
  const i = p.phase;
  p.mesh.position.y += Math.sin(t * 0.001 + i * 2) * 0.002;
  p.mesh.position.x += Math.sin(t * 0.0007 + i) * 0.001;
  opacityOf(p).opacity = 0.15 + Math.abs(Math.sin(t * 0.002 + i * 3)) * 0.25;
}

/** Poussiere : montee douce et recyclage au sol. */
function updateDust(p: Particle, dt: number, t: number): void {
  p.mesh.position.y += p.vy * dt;
  p.mesh.position.x += Math.sin(t * 0.001 + p.phase) * 0.002;
  if (p.mesh.position.y > CFG.TILE) p.mesh.position.y = 0;
}

const EMBER_SPAWN = () => ({
  y: Math.random() * 0.5,
  size: randomRange(0.03, 0.07),
  opacity: randomRange(0.15, 0.3),
  vy: randomRange(0.3, 0.8),
});

const DUST_SPAWN = (size: [number, number], opacity: [number, number]) => () => ({
  y: Math.random() * CFG.TILE,
  size: randomRange(size[0], size[1]),
  opacity: randomRange(opacity[0], opacity[1]),
  vy: randomRange(0.05, 0.15),
});

/**
 * Comportements d'ambiance, indexes par le `particleType` du biome.
 * `dust` et `sparse_dust` partagent l'animation mais pas la densite visuelle.
 */
export const PARTICLE_KINDS: Record<string, ParticleKind> = {
  embers: { spawn: EMBER_SPAWN, update: updateEmbers },
  embers_heavy: { spawn: EMBER_SPAWN, update: updateEmbers },
  spores: {
    spawn: () => ({
      y: Math.random() * CFG.TILE * 0.3,
      size: randomRange(0.06, 0.14),
      opacity: randomRange(0.06, 0.1),
      vy: randomRange(0.02, 0.05),
    }),
    update: updateSpores,
  },
  crystal_float: {
    spawn: () => ({
      y: randomRange(0.5, CFG.TILE - 0.5),
      size: randomRange(0.02, 0.05),
      opacity: randomRange(0.2, 0.4),
      vy: randomRange(0.05, 0.15),
    }),
    update: updateCrystalFloat,
  },
  dust: { spawn: DUST_SPAWN([0.04, 0.09], [0.04, 0.07]), update: updateDust },
  sparse_dust: { spawn: DUST_SPAWN([0.05, 0.11], [0.03, 0.05]), update: updateDust },
};

/** Vapeur qui s'echappe d'un tuyau : monte et se dissipe. */
function updatePipeSteam(p: Particle, dt: number): void {
  p.mesh.position.y += p.vy * dt;
  p.mesh.position.z += p.vz * dt;
  const drift = p.mesh.position.y - (p.baseY ?? 0);
  opacityOf(p).opacity = Math.max(0, 0.15 - drift * 0.3);
  if (drift > 0.5) {
    p.mesh.position.y = p.baseY ?? 0;
    opacityOf(p).opacity = 0.15;
  }
}

/** Vapeur de bouche d'aeration : retombe du plafond. */
function updateVentSteam(p: Particle, dt: number): void {
  p.mesh.position.x += p.vx * dt;
  p.mesh.position.y += p.vy * dt;
  p.mesh.position.z += p.vz * dt;
  const drop = (p.baseY ?? 0) - p.mesh.position.y;
  opacityOf(p).opacity = Math.max(0, 0.18 - drop * 0.25);
  if (drop > 0.6) {
    p.mesh.position.y = p.baseY ?? 0;
    opacityOf(p).opacity = 0.18;
  }
}

/* ---------- Creation ---------- */

/** Rafale de particules projetees dans toutes les directions. */
export function spawnParticles(
  x: number, y: number, z: number,
  count: number, color: number, speed: number, life: number,
): void {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(
      BURST_GEOMETRY,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }),
    );
    mesh.scale.setScalar(randomRange(0.03, 0.07));
    mesh.position.set(x, y, z);
    scene.add(mesh);
    particles.push({
      mesh,
      type: 'effect',
      vx: (Math.random() - 0.5) * speed,
      vy: Math.random() * speed,
      vz: (Math.random() - 0.5) * speed,
      life,
      maxLife: life,
      phase: Math.random() * Math.PI * 2,
      sharedGeometry: true,
    });
  }
}

interface PuffOptions {
  radius: number;
  color: number;
  opacity: number;
  life: number;
  /** Vitesse ascensionnelle du nuage. */
  vy: number;
  /** Finesse de la sphere ; les gros nuages meritent plus de segments. */
  segments?: number;
}

/** Nuage spherique qui gonfle et s'efface : vapeur, boule de feu. */
export function spawnPuff(x: number, y: number, z: number, o: PuffOptions): void {
  const segments = o.segments ?? 8;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(o.radius, segments, segments),
    new THREE.MeshBasicMaterial({ color: o.color, transparent: true, opacity: o.opacity }),
  );
  mesh.position.set(x, y, z);
  scene.add(mesh);
  particles.push({
    mesh, type: 'steam', vx: 0, vy: o.vy, vz: 0,
    life: o.life, maxLife: o.life, expanding: true, phase: 0,
  });
}

/** Gerbe d'engrenages et de vapeur a la destruction d'un automate. */
export function spawnDeathEffect(x: number, z: number): void {
  spawnParticles(x, 1, z, 12, CFG.COLORS.brass, 3, 1.5);
  spawnParticles(x, 1, z, 6, CFG.COLORS.copper, 2, 1.2);
  spawnPuff(x, 1.2, z, { radius: 0.3, color: 0xeeddcc, opacity: 0.4, life: 1, vy: 0.5 });
}

/**
 * Particule d'ambiance de biome, posee a une position monde. Son apparence et
 * son mouvement viennent entierement de PARTICLE_KINDS.
 */
export function spawnBiomeParticle(x: number, z: number, kind: string, color: number): void {
  const preset = (PARTICLE_KINDS[kind] ?? PARTICLE_KINDS.sparse_dust).spawn();
  const mesh = new THREE.Mesh(
    BURST_GEOMETRY,
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: preset.opacity }),
  );
  mesh.scale.setScalar(preset.size);
  mesh.position.set(x, preset.y, z);
  scene.add(mesh);
  particles.push({
    mesh, type: 'ambient', subtype: kind,
    vx: (Math.random() - 0.5) * 0.2, vy: preset.vy, vz: (Math.random() - 0.5) * 0.2,
    life: Infinity, baseY: preset.y,
    phase: Math.random() * Math.PI * 2,
    sharedGeometry: true,
  });
}

/** Etincelles d'impact sur un mur ou une armure. */
export function spawnImpactSparks(x: number, y: number, z: number): void {
  spawnParticles(x, y, z, 6, CFG.COLORS.ember, 4, 0.5);
  spawnParticles(x, y, z, 4, CFG.COLORS.brass, 3, 0.4);
}

/**
 * Ajoute une particule d'ambiance permanente (vapeur de tuyau ou de bouche
 * d'aeration), attachee a un mesh deja place dans la scene.
 */
export function addAmbientParticle(p: Omit<Particle, 'phase'> & { phase?: number }): void {
  particles.push({ ...p, phase: p.phase ?? Math.random() * Math.PI * 2 });
}

/* ---------- Cycle de vie ---------- */

export function disposeParticle(p: Particle): void {
  scene.remove(p.mesh);
  if (!p.sharedGeometry) p.mesh.geometry?.dispose();
  (p.mesh.material as THREE.Material)?.dispose();
}

/** Fait avancer toutes les particules et retire celles qui ont vecu. */
export function updateParticles(dt: number): void {
  // Purge d'abord les rafales les plus anciennes : les particules d'ambiance
  // font partie du decor du niveau et ne doivent jamais disparaitre.
  while (particles.length > MAX_PARTICLES) {
    const idx = particles.findIndex((p) => p.type !== 'ambient');
    if (idx === -1) break;
    disposeParticle(particles[idx]);
    particles.splice(idx, 1);
  }

  const t = world.frameNow;

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];

    if (p.type === 'ambient') {
      if (p.subtype === 'pipe_steam') updatePipeSteam(p, dt);
      else if (p.subtype === 'vent_steam') updateVentSteam(p, dt);
      else (PARTICLE_KINDS[p.subtype ?? ''] ?? PARTICLE_KINDS.sparse_dust).update(p, dt, t);
      continue;
    }

    p.life -= dt;
    if (p.life <= 0) {
      disposeParticle(p);
      particles.splice(i, 1);
      continue;
    }

    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.vy -= BURST_GRAVITY * dt;

    const fade = p.life / (p.maxLife ?? p.life);
    if (p.type === 'steam' && p.expanding) p.mesh.scale.setScalar(1 + (1 - fade) * 3);
    (p.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
  }
}
