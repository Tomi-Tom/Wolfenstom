/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                             core/state.ts  */
/*                                                                            */
/*   Etat mutable partage par tous les systemes : partie, joueur, entites     */
/*   du niveau courant, entrees clavier/souris.                               */
/*                                                                            */
/*   Regle d'or : ne JAMAIS reassigner un export de ce module depuis un autre */
/*   fichier — les liaisons ES sont en lecture seule a l'exterieur. On vide   */
/*   les tableaux avec `.length = 0` et on ecrit les scalaires partages comme */
/*   proprietes de `world`. Les helpers reset* ci-dessous font foi.           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG, WEAPONS } from '../config/constants';
import type {
  ArenaState, Barrel, Combo, CurrentFloor, Door, Enemy, FurnitureObstacle, Game,
  GeneratedMap, Particle, Pickup, Player, Projectile,
} from './types';

/* ---------- Partie ---------- */

/** Valeurs neutres des modificateurs poses par les ameliorations de run. */
const GAME_DEFAULTS = {
  state: 'menu',
  level: 0,
  score: 0,
  timer: 0,
  totalTimer: 0,
  kills: 0,
  totalKills: 0,
  totalShots: 0,
  totalHits: 0,
  totalHeadshots: 0,
  bestCombo: 0,
  secretsFound: 0,
  hasRegen: false,
  dashCdMult: 1,
  headshotBonus: 0,
  comboTimerBonus: 0,
  staminaMult: 1,
} as const;

export const game: Game = {
  ...GAME_DEFAULTS,
  weaponsDropped: [],
  upgradeStacks: {},
};

/** Remet la partie a zero pour un nouveau run (conserve l'identite de l'objet). */
export function resetGame(): void {
  Object.assign(game, GAME_DEFAULTS);
  game.state = 'menu';
  game.weaponsDropped.length = 0;
  for (const id in game.upgradeStacks) delete game.upgradeStacks[id];
}

/* ---------- Joueur ---------- */

/**
 * Le joueur evolue dans le plan horizontal (x, z) comme toutes les autres
 * entites ; la hauteur des yeux est constante et vient de CFG.PLAYER_HEIGHT.
 */
export const player: Player = {
  x: 0,
  z: 0,
  angle: 0,
  pitch: 0,
  health: CFG.MAX_HEALTH,
  weapons: WEAPONS.map((_, i) => i === 0),
  currentWeapon: 0,
  ammo: WEAPONS.map((w, i) => (i === 0 ? w.ammoMax : 0)),
  keys: 0,
  bobPhase: 0,
  bobActive: false,
  shooting: false,
  shootTimer: 0,
  canShoot: true,
  stamina: 100,
  sprinting: false,
  dashCooldown: 0,
  dashTimer: 0,
  dashDirX: 0,
  dashDirZ: 0,
};

/**
 * Remet le joueur en etat de depart de partie. L'armement est derive de
 * WEAPONS : ajouter une arme au tableau suffit, sans toucher ici.
 */
export function resetPlayer(): void {
  player.health = CFG.MAX_HEALTH;
  player.weapons = WEAPONS.map((_, i) => i === 0);
  player.ammo = WEAPONS.map((w, i) => (i === 0 ? w.ammoMax : 0));
  player.currentWeapon = 0;
  player.keys = 0;
  player.stamina = 100;
  player.sprinting = false;
  player.shootTimer = 0;
}

/* ---------- Combo de score ---------- */

export const combo: Combo = { count: 0, timer: 0, multiplier: 1 };

export function resetCombo(): void {
  combo.count = 0;
  combo.timer = 0;
  combo.multiplier = 1;
}

/* ---------- Niveau courant ---------- */

/**
 * Conteneur des references reassignables du niveau. Passer par un objet plutot
 * que par des `let` exportes permet aux autres modules d'ecrire dedans.
 */
export const world = {
  /** Etage actuellement construit dans la scene. */
  currentMap: null as CurrentFloor | null,
  /** Carte multi-etages du niveau, conservee entre les changements d'etage. */
  currentMapData: null as GeneratedMap | null,
  currentFloor: 0,
  /**
   * Case d'escalier sur laquelle le joueur vient d'arriver, neutralisee tant
   * qu'il ne l'a pas quittee. Un anti-rebond au chronometre ne suffisait pas :
   * la transition repose le joueur sur l'escalier reciproque, et un joueur
   * immobile faisait l'aller-retour tout seul a chaque expiration du delai.
   */
  stairLock: null as { x: number; y: number } | null,
  /** Delai de grace apres une transition, evite la pause automatique. */
  pointerLockGrace: 0,
  /** Horodatage de la frame courante, partage par toutes les animations. */
  frameNow: 0,
  /**
   * Ramassage d'arme en attente d'arbitrage. Pose par la collecte, consomme
   * par la boucle de jeu : evite que le module des ramassages et celui de
   * l'ecran d'echange ne s'appellent mutuellement.
   */
  pendingWeaponSwap: null as { pickup: Pickup; weaponId: number } | null,
};

/* ---------- Entites du niveau ---------- */

export const enemies: Enemy[] = [];
export const pickups: Pickup[] = [];
export const projectiles: Projectile[] = [];
export const particles: Particle[] = [];
export const doors: Door[] = [];
export const barrels: Barrel[] = [];

/**
 * Index des portes par case de grille. Evite une recherche lineaire dans
 * `doors` a chaque test de franchissement — le lancer de rayon en fait
 * jusqu'a plusieurs centaines par tir.
 */
export const doorGrid = new Map<number, Door>();

/** Obstacles circulaires du mobilier, plus leur index spatial par tuile. */
export const furnitureObstacles: FurnitureObstacle[] = [];
export const furnitureGrid = new Map<number, FurnitureObstacle[]>();

/**
 * Cle de hachage spatial d'une tuile. Entiere plutot que textuelle : la
 * version chaine allouait une string a chaque test de collision.
 * Le decalage garde la cle positive pour les coordonnees hors carte.
 */
export function tileKey(gx: number, gz: number): number {
  return (gx + 1024) * 4096 + (gz + 1024);
}

/** Cle de hachage spatial d'une position monde. */
export function furnitureGridKey(wx: number, wz: number): number {
  return tileKey(Math.floor(wx / CFG.TILE), Math.floor(wz / CFG.TILE));
}

/** Enregistre un obstacle dans toutes les tuiles que son rayon recouvre. */
export function addFurnitureObstacle(x: number, z: number, radius: number): void {
  const obstacle: FurnitureObstacle = { x, z, radius };
  furnitureObstacles.push(obstacle);
  for (let gx = Math.floor((x - radius) / CFG.TILE); gx <= Math.floor((x + radius) / CFG.TILE); gx++) {
    for (let gz = Math.floor((z - radius) / CFG.TILE); gz <= Math.floor((z + radius) / CFG.TILE); gz++) {
      const key = tileKey(gx, gz);
      const cell = furnitureGrid.get(key);
      if (cell) cell.push(obstacle);
      else furnitureGrid.set(key, [obstacle]);
    }
  }
}

/** Enregistre une porte dans l'index de grille. */
export function registerDoor(door: Door, mapWidth: number): void {
  doors.push(door);
  doorGrid.set(door.y * mapWidth + door.x, door);
}

/**
 * Retient qu'une entite de la carte a ete consommee, pour qu'un retour sur
 * l'etage ne la fasse pas reapparaitre. Les entites nees en cours de partie —
 * vagues d'arene, armes laissees par un ennemi — n'ont pas d'origine et sont
 * ignorees ici.
 */
export function consumeEntity(origin: number | undefined): void {
  if (origin === undefined) return;
  const floor = world.currentMap;
  if (!floor) return;
  if (!floor._consumed) floor._consumed = new Set<number>();
  floor._consumed.add(origin);
}

/** Vide toutes les collections d'entites, sans casser les liaisons ES. */
export function clearEntities(): void {
  enemies.length = 0;
  pickups.length = 0;
  projectiles.length = 0;
  particles.length = 0;
  doors.length = 0;
  barrels.length = 0;
  furnitureObstacles.length = 0;
  furnitureGrid.clear();
  doorGrid.clear();
}

/* ---------- Arene ---------- */

/**
 * Salle-arene en cours. Vit ici plutot que dans le module d'arene : la mort du
 * joueur, la fin de niveau et le retour au menu doivent pouvoir la remettre a
 * plat sans que ces modules aient a dependre de la logique d'arene.
 */
export const arenaState: ArenaState = {
  active: false,
  roomIdx: -1,
  wave: 0,
  totalWaves: 0,
  msgTimer: 0,
  wavePending: false,
};

export function resetArenaState(): void {
  arenaState.active = false;
  arenaState.roomIdx = -1;
  arenaState.wave = 0;
  arenaState.totalWaves = 0;
  arenaState.msgTimer = 0;
  arenaState.wavePending = false;
}

/* ---------- Entrees ---------- */

/** Etat des touches enfoncees, indexe par `KeyboardEvent.code`. */
export const inputKeys: Record<string, boolean> = {};

export const input = {
  mouseDown: false,
  pointerLocked: false,
  /**
   * Direction du manche tactile dans le repere du joueur, de longueur 1 ou
   * nulle. Seule la direction compte : la vitesse reste celle du clavier.
   */
  mancheAvant: 0,
  mancheDroite: 0,
};

/**
 * Neutralise toutes les entrees. Appele a chaque frontiere d'etat (pause,
 * changement de niveau, perte de focus) pour eviter un mouvement fantome
 * quand un `keyup` n'est jamais parvenu a la page.
 */
export function resetInputState(): void {
  for (const code in inputKeys) inputKeys[code] = false;
  input.mouseDown = false;
  input.mancheAvant = 0;
  input.mancheDroite = 0;
  player.shooting = false;
}

/* ---------- Minuteries de jeu ---------- */

/**
 * Minuteries liees a la partie (chaines d'explosion, vagues d'arene, fondus).
 * Les suivre permet de les annuler a la mort ou au changement de niveau : sans
 * ca, un callback en vol s'execute contre un niveau deja demonte.
 */
const gameTimeouts = new Set<ReturnType<typeof setTimeout>>();

export function gameTimeout(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
  const id = setTimeout(() => {
    gameTimeouts.delete(id);
    fn();
  }, ms);
  gameTimeouts.add(id);
  return id;
}

export function clearGameTimeouts(): void {
  gameTimeouts.forEach((id) => clearTimeout(id));
  gameTimeouts.clear();
}
