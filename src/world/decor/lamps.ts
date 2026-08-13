/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       world/decor/lamps.ts */
/*                                                                            */
/*   Lampes a gaz. Chacune recoit un comportement a la construction — fixe,   */
/*   palpitante, vacillante, mourante ou morte — et le niveau subit parfois   */
/*   une coupure de courant propre a son biome.                               */
/*                                                                            */
/*   Les lampes sont des donnees ; seules quelques vraies lumieres existent,  */
/*   reaffectees chaque image aux lampes les plus proches du joueur. Le       */
/*   moteur recompile ses shaders des que le nombre de lumieres change, et    */
/*   leur cout se paie a chaque pixel : ce nombre doit rester petit et fixe.  */
/*                                                                            */
/*   Tous les effets restent sous le seuil de 3 Hz et sont neutralises quand  */
/*   le joueur demande moins de mouvement.                                    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../../config/constants';
import { random } from '../../core/rng';
import { scene } from '../../core/renderer';
import { settings } from '../../core/settings';
import { gameTimeout, player, world } from '../../core/state';
import { CELL, type BiomeDef, type BlackoutStyle, type CurrentFloor } from '../../core/types';
import { playSound } from '../../engine/audio/sfx';
import { muzzleIntensity } from '../../fx/decals';
import { batched } from './batcher';

type LampBehavior = 'normal' | 'flicker' | 'pulse' | 'dying' | 'dead';

/**
 * Une lampe du niveau. Elle n'a pas de lumiere propre : elle porte une
 * intensite, et le pool ci-dessous la materialise si le joueur est assez pres.
 */
interface Lamp {
  x: number;
  z: number;
  behavior: LampBehavior;
  /** Dephasage propre a la lampe, pour que le niveau ne clignote pas en choeur. */
  phase: number;
  /** Intensite calculee pour l'image courante. */
  intensity: number;
}

interface LampBehaviorDef {
  /** Intensite figee en mode mouvement reduit. */
  steady: number;
  /** Intensite animee ; absente pour une lampe morte. */
  animate?: (t: number, phase: number) => number;
}

const LAMP_BEHAVIORS: Record<LampBehavior, LampBehaviorDef> = {
  /** Oscillation douce, avec de rares extinctions d'une image. */
  normal: {
    steady: 55,
    animate: (t, phase) => {
      const base = Math.sin(t * 3 + phase * 1.7) * 0.3 + 0.6;
      return 60 * base * (random() < 0.003 ? 0 : 1);
    },
  },
  /**
   * Vacillement : modulation lente enveloppee d'un bruit multiplicatif.
   * La lampe respire au lieu de clignoter, et ne s'eteint jamais franchement.
   */
  flicker: {
    steady: 55,
    animate: (t, phase) => (30 + Math.sin(t * 6 + phase * 7) * 25) * (0.7 + random() * 0.3),
  },
  /** Pulsation ample et reguliere. */
  pulse: {
    steady: 40,
    animate: (t, phase) => 30 + Math.sin(t * 1.5 + phase * 2.3) * 25,
  },
  /** Agonie : faible, avec de rares sursauts. */
  dying: {
    steady: 15,
    animate: (t, phase) => 15 + Math.sin(t * 0.5 + phase) * 10 + (random() < 0.005 ? 60 : 0),
  },
  /** Hors service. */
  dead: { steady: 0 },
};

/** Tirage du comportement d'une lampe : deux tiers fonctionnent normalement. */
function rollBehavior(): LampBehavior {
  const roll = random();
  if (roll < 0.10) return 'dead';
  if (roll < 0.20) return 'flicker';
  if (roll < 0.30) return 'pulse';
  if (roll < 0.35) return 'dying';
  return 'normal';
}

/** Portee d'une lampe, au-dela de laquelle elle n'eclaire plus rien. */
const LAMP_RANGE = CFG.TILE * 6;

/**
 * Nombre de lumieres reellement allumees. Au-dela d'une poignee, le joueur ne
 * distingue plus la difference : la portee limite deja ce qui l'atteint.
 */
const POOL_SIZE = 8;

const lamps: Lamp[] = [];
const pool: THREE.PointLight[] = [];

/** Lampes retenues cette image, et leur distance au joueur. */
const selected: number[] = [];
const selectedDist: number[] = [];

export function clearLamps(): void {
  lamps.length = 0;
  // Les lumieres du pool appartiennent a la scene, deja videe par clearLevel.
  pool.length = 0;
}

/**
 * Repartit les lampes le long des murs. Le motif `(x + y * 3) % 5` donne un
 * espacement regulier sans alignement visible, puis on elague au hasard
 * jusqu'au plafond de performance.
 */
export function placeLamps(map: CurrentFloor, biome: BiomeDef): void {
  const positions: { x: number; z: number }[] = [];
  const { width, height } = map;

  let walkable = 0;
  for (let i = 0; i < map.grid.length; i++) if (map.grid[i] === CELL.EMPTY) walkable++;
  const budget = Math.min(
    CFG.MAX_LAMPS,
    Math.max(CFG.MIN_LAMPS, Math.round(walkable / CFG.LAMP_PER_TILES)),
  );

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

  while (positions.length > budget) {
    positions.splice(Math.floor(random() * positions.length), 1);
  }

  // Un globe eteint ne differe que par sa couleur : deux cles valent mieux
  // qu'une teinte par instance, qui imposerait une variante de shader.
  const bulbRecipe = (color: number) => () => ({
    geometry: new THREE.SphereGeometry(0.12, 6, 6),
    material: new THREE.MeshBasicMaterial({ color }),
  });
  const bracketRecipe = () => ({
    geometry: new THREE.BoxGeometry(0.06, 0.06, 0.2),
    material: new THREE.MeshLambertMaterial({ color: 0x444444 }),
  });
  // Le verre prend la couleur du biome : cette recette ne doit jamais etre
  // hissee hors de la fonction, un violet de Void finirait dans une Foundry.
  const housingRecipe = () => ({
    geometry: new THREE.CylinderGeometry(0.08, 0.1, 0.2, 6),
    material: new THREE.MeshLambertMaterial({
      color: biome.lamp, transparent: true, opacity: 0.2,
    }),
  });

  positions.forEach((position, index) => {
    const behavior = rollBehavior();
    lamps.push({ x: position.x, z: position.z, behavior, phase: index, intensity: 0 });

    // Le globe est un simple mesh non eclaire : il brille sans rien coûter.
    const bulb = behavior === 'dead'
      ? batched('lamp_bulb_dead', bulbRecipe(0x1a1208))
      : batched('lamp_bulb_lit', bulbRecipe(CFG.COLORS.burnished));
    bulb.position.set(position.x, CFG.TILE * 0.75, position.z);
    scene.add(bulb);

    // Une lampe saine sur trois recoit une potence et son verre teinte.
    if (behavior !== 'normal' || random() >= 0.3) return;

    const bracket = batched('lamp_bracket', bracketRecipe);
    bracket.position.set(position.x, CFG.TILE * 0.7, position.z);
    scene.add(bracket);

    const housing = batched('lamp_housing', housingRecipe);
    housing.position.set(position.x, CFG.TILE * 0.75, position.z);
    scene.add(housing);
  });

  // Le pool est cree une fois pour le niveau et ne varie plus en nombre.
  for (let i = 0; i < POOL_SIZE; i++) {
    const light = new THREE.PointLight(biome.lamp, 0, LAMP_RANGE);
    light.position.set(0, CFG.TILE * 0.75, 0);
    scene.add(light);
    pool.push(light);
  }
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

/**
 * Frequence des coupures, en tirages par seconde.
 *
 * Exprimee par seconde et non par image : une probabilite par image rendait
 * les pannes deux fois plus frequentes sur un ecran a 120 Hz que sur un ecran
 * a 60 Hz, et l'ambiance du niveau dependait du materiel du joueur.
 */
const BLACKOUT_RATE = 0.048;

/**
 * Intensite imposee a toutes les lampes pendant une coupure, ou `null` quand
 * le courant est retabli et que chaque lampe reprend son comportement.
 */
let override: number | null = null;

function triggerBlackout(style: BlackoutStyle): void {
  override = 0;
  playSound('hit');

  const def = BLACKOUTS[style];
  def.recovery.forEach(([delay, intensity], index) => {
    const isLast = index === def.recovery.length - 1;
    const jitter = isLast && def.jitter ? random() * def.jitter : 0;
    gameTimeout(() => { override = intensity; }, delay + jitter);
  });
  // Le dernier palier rend la main aux comportements individuels.
  const [lastDelay] = def.recovery[def.recovery.length - 1];
  gameTimeout(() => { override = null; }, lastDelay + (def.jitter ?? 0) + 1500);
}

/** Annule une coupure en cours, au changement de niveau. */
export function resetBlackout(): void {
  override = null;
}

/* ---------- Mise a jour ---------- */

/** Retient les `POOL_SIZE` lampes allumees les plus proches du joueur. */
function selectNearestLamps(): void {
  selected.length = 0;
  selectedDist.length = 0;
  const maxDistSq = LAMP_RANGE * LAMP_RANGE;

  for (let i = 0; i < lamps.length; i++) {
    const lamp = lamps[i];
    if (lamp.intensity <= 0) continue;

    const dx = lamp.x - player.x;
    const dz = lamp.z - player.z;
    const distSq = dx * dx + dz * dz;
    // Hors de portee, la lampe n'eclairerait aucun pixel visible.
    if (distSq > maxDistSq) continue;

    // Insertion dans une courte liste triee : moins couteux qu'un tri complet.
    let slot = selected.length;
    while (slot > 0 && selectedDist[slot - 1] > distSq) slot--;
    if (slot >= POOL_SIZE) continue;
    selected.splice(slot, 0, i);
    selectedDist.splice(slot, 0, distSq);
    if (selected.length > POOL_SIZE) {
      selected.pop();
      selectedDist.pop();
    }
  }
}

/** Anime toutes les lampes du niveau pour une image. */
export function updateLamps(biome: BiomeDef, dt: number): void {
  const t = world.frameNow * 0.001;
  const reduced = settings.reduceMotion;

  // Loi exponentielle : la probabilite sur un pas de temps, et non par image.
  if (!reduced && random() < 1 - Math.exp(-BLACKOUT_RATE * dt)) triggerBlackout(biome.blackout);

  const muzzle = !reduced && muzzleIntensity() > 50;
  const muzzleReachSq = (CFG.TILE * 4) ** 2;

  for (const lamp of lamps) {
    const def = LAMP_BEHAVIORS[lamp.behavior];

    if (lamp.behavior === 'dead') {
      lamp.intensity = 0;
      continue;
    }
    if (override !== null) {
      lamp.intensity = override;
      continue;
    }
    // En mouvement reduit, chaque comportement se fige a une valeur stable.
    lamp.intensity = reduced ? def.steady : def.animate!(t, lamp.phase);

    // Les lampes proches sursautent au depart du coup.
    if (!muzzle) continue;
    const dx = lamp.x - player.x;
    const dz = lamp.z - player.z;
    if (dx * dx + dz * dz < muzzleReachSq) lamp.intensity += 15;
  }

  selectNearestLamps();

  for (let i = 0; i < pool.length; i++) {
    const light = pool[i];
    const lampIndex = selected[i];
    if (lampIndex === undefined) {
      light.intensity = 0;
      continue;
    }
    const lamp = lamps[lampIndex];
    light.position.set(lamp.x, CFG.TILE * 0.75, lamp.z);
    light.intensity = lamp.intensity;
  }
}
