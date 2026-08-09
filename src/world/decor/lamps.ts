/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       world/decor/lamps.ts */
/*                                                                            */
/*   Lampes a gaz. Chacune recoit un comportement a la construction — fixe,   */
/*   palpitante, vacillante, mourante ou morte — et le niveau subit parfois   */
/*   une coupure de courant propre a son biome.                               */
/*                                                                            */
/*   Tous les effets restent sous le seuil de 3 Hz et sont neutralises quand  */
/*   le joueur demande moins de mouvement.                                    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../../config/constants';
import { scene } from '../../core/renderer';
import { settings } from '../../core/settings';
import { gameTimeout, player, world } from '../../core/state';
import { CELL, type BiomeDef, type BlackoutStyle, type CurrentFloor } from '../../core/types';
import { playSound } from '../../engine/audio/sfx';
import { muzzleIntensity } from '../../fx/decals';

type LampBehavior = 'normal' | 'flicker' | 'pulse' | 'dying' | 'dead';

interface Lamp {
  light: THREE.PointLight;
  behavior: LampBehavior;
  /** Dephasage propre a la lampe, pour que le niveau ne clignote pas en choeur. */
  phase: number;
}

interface LampBehaviorDef {
  /** Intensite a l'allumage. */
  initial: number;
  /** Intensite figee en mode mouvement reduit. */
  steady: number;
  /** Intensite animee ; absente pour une lampe morte. */
  animate?: (t: number, phase: number) => number;
}

const LAMP_BEHAVIORS: Record<LampBehavior, LampBehaviorDef> = {
  /** Oscillation douce, avec de rares extinctions d'une image. */
  normal: {
    initial: 60,
    steady: 55,
    animate: (t, phase) => {
      const base = Math.sin(t * 3 + phase * 1.7) * 0.3 + 0.6;
      return 60 * base * (Math.random() < 0.003 ? 0 : 1);
    },
  },
  /**
   * Vacillement : modulation lente enveloppee d'un bruit multiplicatif.
   * La lampe respire au lieu de clignoter, et ne s'eteint jamais franchement.
   */
  flicker: {
    initial: 60,
    steady: 55,
    animate: (t, phase) => (30 + Math.sin(t * 6 + phase * 7) * 25) * (0.7 + Math.random() * 0.3),
  },
  /** Pulsation ample et reguliere. */
  pulse: {
    initial: 60,
    steady: 40,
    animate: (t, phase) => 30 + Math.sin(t * 1.5 + phase * 2.3) * 25,
  },
  /** Agonie : faible, avec de rares sursauts. */
  dying: {
    initial: 60,
    steady: 15,
    animate: (t, phase) => 15 + Math.sin(t * 0.5 + phase) * 10 + (Math.random() < 0.005 ? 60 : 0),
  },
  /** Hors service. */
  dead: { initial: 0, steady: 0 },
};

/** Tirage du comportement d'une lampe : deux tiers fonctionnent normalement. */
function rollBehavior(): LampBehavior {
  const roll = Math.random();
  if (roll < 0.10) return 'dead';
  if (roll < 0.20) return 'flicker';
  if (roll < 0.30) return 'pulse';
  if (roll < 0.35) return 'dying';
  return 'normal';
}

const lamps: Lamp[] = [];

export function clearLamps(): void {
  lamps.length = 0;
}

/**
 * Repartit les lampes le long des murs. Le motif `(x + y * 3) % 5` donne un
 * espacement regulier sans alignement visible, puis on elague au hasard
 * jusqu'au plafond de performance.
 */
export function placeLamps(map: CurrentFloor, biome: BiomeDef): void {
  const positions: { x: number; z: number }[] = [];
  const { width, height } = map;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (map.grid[y * width + x] !== CELL.EMPTY) continue;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        if (map.grid[(y + dy) * width + (x + dx)] !== CELL.WALL) continue;
        if ((x + y * 3) % 5 === 0) {
          // La lampe se plaque contre le mur trouve.
          positions.push({
            x: x * CFG.TILE + CFG.TILE / 2 - dx * CFG.TILE * 0.4,
            z: y * CFG.TILE + CFG.TILE / 2 - dy * CFG.TILE * 0.4,
          });
        }
        break;
      }
    }
  }

  while (positions.length > CFG.MAX_LAMPS) {
    positions.splice(Math.floor(Math.random() * positions.length), 1);
  }

  positions.forEach((position, index) => {
    const behavior = rollBehavior();
    const def = LAMP_BEHAVIORS[behavior];

    const light = new THREE.PointLight(biome.lamp, def.initial, CFG.TILE * 6);
    light.position.set(position.x, CFG.TILE * 0.75, position.z);
    scene.add(light);
    lamps.push({ light, behavior, phase: index });

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 6, 6),
      new THREE.MeshBasicMaterial({
        color: behavior === 'dead' ? 0x1a1208 : CFG.COLORS.burnished,
      }),
    );
    bulb.position.copy(light.position);
    scene.add(bulb);

    // Une lampe saine sur trois recoit une potence et son verre teinte.
    if (behavior !== 'normal' || Math.random() >= 0.3) return;

    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.2),
      new THREE.MeshLambertMaterial({ color: 0x444444 }),
    );
    bracket.position.set(position.x, CFG.TILE * 0.7, position.z);
    scene.add(bracket);

    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 0.2, 6),
      new THREE.MeshLambertMaterial({ color: biome.lamp, transparent: true, opacity: 0.2 }),
    );
    housing.position.set(position.x, CFG.TILE * 0.75, position.z);
    scene.add(housing);
  });
}

/* ---------- Coupures de courant ---------- */

interface BlackoutDef {
  /** Sequence de reprise : [delai en ms, intensite retablie]. */
  recovery: [number, number][];
  /** Etalement aleatoire ajoute au dernier delai. */
  jitter?: number;
}

const BLACKOUTS: Record<BlackoutStyle, BlackoutDef> = {
  /** Surtension : retour brutal puis stabilisation. */
  surge: { recovery: [[150, 80], [250, 40]] },
  /** Obscurite prolongee, et reprise timide. */
  long: { recovery: [[800, 20]], jitter: 1200 },
  default: { recovery: [[300, 40]], jitter: 700 },
};

/** Probabilite de coupure par image. */
const BLACKOUT_CHANCE = 0.0008;

function setAllLamps(intensity: number): void {
  for (const lamp of lamps) {
    if (lamp.behavior === 'dead') continue;
    lamp.light.intensity = intensity;
  }
}

function triggerBlackout(style: BlackoutStyle): void {
  for (const lamp of lamps) lamp.light.intensity = 0;
  playSound('hit');

  const def = BLACKOUTS[style];
  def.recovery.forEach(([delay, intensity], index) => {
    const isLast = index === def.recovery.length - 1;
    const jitter = isLast && def.jitter ? Math.random() * def.jitter : 0;
    gameTimeout(() => setAllLamps(intensity), delay + jitter);
  });
}

/** Anime toutes les lampes du niveau pour une image. */
export function updateLamps(biome: BiomeDef): void {
  const t = world.frameNow * 0.001;

  for (const lamp of lamps) {
    const def = LAMP_BEHAVIORS[lamp.behavior];
    if (!def.animate) {
      lamp.light.intensity = 0;
      continue;
    }
    // En mouvement reduit, chaque comportement se fige a une valeur stable.
    lamp.light.intensity = settings.reduceMotion ? def.steady : def.animate(t, lamp.phase);
  }

  if (settings.reduceMotion) return;

  if (Math.random() < BLACKOUT_CHANCE) triggerBlackout(biome.blackout);

  // Les lampes proches sursautent au depart du coup.
  if (muzzleIntensity() > 50) {
    const reachSq = (CFG.TILE * 4) ** 2;
    for (const lamp of lamps) {
      if (lamp.behavior === 'dead') continue;
      const dx = lamp.light.position.x - player.x;
      const dz = lamp.light.position.z - player.z;
      if (dx * dx + dz * dz < reachSq) lamp.light.intensity += 15;
    }
  }
}
