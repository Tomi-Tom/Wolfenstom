/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                             core/types.ts  */
/*                                                                            */
/*   Contrats de donnees partages par tout le jeu : entites vivantes,         */
/*   definitions declaratives (armes, ennemis, biomes) et etat de partie.     */
/*   Module de types pur — aucune valeur exportee, aucun effet de bord.       */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import type * as THREE from 'three';
import type { PointSprite } from '../fx/ambientPoints';
import type { FloorData, GeneratedMap, MapEntity, Room } from '../mapgen';

/* ---------- Cellules de grille ---------- */

/**
 * Valeurs possibles d'une case de la grille de niveau. Sert de source unique
 * de verite : mapgen les produit, le constructeur de niveau, la collision, la
 * minimap et le test de sortie les consomment.
 */
export const CELL = {
  EMPTY: 0,
  WALL: 1,
  DOOR: 2,
  LOCKED_DOOR: 3,
  EXIT: 4,
  STAIR_UP: 5,
  STAIR_DOWN: 6,
  SECRET_WALL: 7,
} as const;

export type CellValue = (typeof CELL)[keyof typeof CELL];

/* ---------- Definitions declaratives ---------- */

/** Mode de tir d'une arme : trace instantane ou projectile physique. */
export type FireMode = 'hitscan' | 'projectile';

/** Identifiant d'un effet sonore ponctuel (cle du registre SFX). */
export type SoundId =
  | 'pistol' | 'repeater' | 'cannon' | 'footstep' | 'enemy_death' | 'door'
  | 'pickup' | 'hit' | 'headshot' | 'enemy_alert' | 'enemy_shoot' | 'enemy_step'
  | 'doorOpen' | 'doorRefused' | 'gearsSpill';

/**
 * Fiche d'une arme. Les champs de stats sont mutables : les ameliorations de
 * run les modifient en place, et initGameState les restaure depuis ORIG_WEAPONS.
 */
export interface WeaponDef {
  name: string;
  /** Delai minimal entre deux tirs, en secondes. */
  fireRate: number;
  damage: number;
  ammoMax: number;
  ammoUse: number;
  /** Dispersion angulaire en radians, appliquee a chaque tir. */
  spread: number;
  range: number;
  /** true = tir automatique tant que le bouton est maintenu. */
  auto: boolean;
  type: FireMode;
  /** Son joue au tir — evite le dispatch par index dans shoot(). */
  sound: SoundId;
}

/** Effet applique au sol, propre a certains biomes. */
export type GroundFx = 'lava_cracks' | 'puddles' | 'runes';

/** Comportement de la coupure de courant aleatoire. */
export type BlackoutStyle = 'surge' | 'long' | 'default';

/** Ambiance visuelle d'un palier de cinq niveaux. */
export interface BiomeDef {
  name: string;
  /** Couleur du brouillard et du fond de scene. */
  fog: number;
  ambient: number;
  ambientI: number;
  /** Couleur des lampes a gaz du biome. */
  lamp: number;
  /** Teintes multipliees sur les textures (format CSS hexadecimal). */
  wallTint: string;
  floorTint: string;
  fogDensity: number;
  /** Effet de sol signature, absent pour les biomes neutres. */
  groundFx?: GroundFx;
  blackout: BlackoutStyle;
  /** Densite de particules en suspension. */
  particleCount: number;
}

/** Habillage procedural associe a un biome, indexe par son nom. */
export interface BiomeDecorConfig {
  decorTypes: string[];
  /** Fraction des tuiles recevant un decor mural. */
  density: number;
  particleColor: number;
  particleType: string;
  maxDecor: number;
}

/** Archetype d'ennemi. Les stats sont mises a l'echelle du niveau au spawn. */
export interface EnemyType {
  name: string;
  health: number;
  speed: number;
  damage: number;
  /** Delai entre deux attaques, en secondes. */
  attackRate: number;
  color: number;
  eyeColor: number;
  scale: number;
  /** Points gagnes au kill — explicite plutot que derive de l'index. */
  score: number;
  /** Ouverture totale du cone de vision, en degres. */
  fovDeg: number;
  /** Distance d'acquisition. La distance d'oubli reste CFG.ENEMY_SIGHT_RANGE. */
  sightRange: number;
}

/* ---------- Entites vivantes ---------- */

/** Etat de l'automate d'intelligence artificielle d'un ennemi. */
export type EnemyState = 'patrol' | 'investigate' | 'chase' | 'attack' | 'dead';

export interface Enemy {
  /** Index dans ENEMY_TYPES — sert de reference a l'archetype. */
  subtype: number;
  x: number;
  z: number;
  /**
   * Hauteur et bascule du modele. Nulles tant que l'automate tient debout ;
   * l'effondrement les anime. Aucun maillage a lire : gameplay/enemyBatch.ts
   * en compose la matrice d'instance a chaque image.
   */
  y: number;
  tilt: number;
  /** Echelle d'archetype, figee a l'apparition. */
  scale: number;
  health: number;
  maxHealth: number;
  speed: number;
  damage: number;
  attackRate: number;
  attackTimer: number;
  state: EnemyState;
  /**
   * Cap logique, dans la convention (sin, -cos) du jeu : c'est lui qui oriente
   * le cone de vision. Le rendu en derive via `facingToRotationY` — ne jamais
   * relire `mesh.rotation.y` a sa place, le modele y est miroite en Z.
   */
  facing: number;
  patrolAngle: number;
  patrolTimer: number;
  alertTimer: number;
  /** Derniere position connue du joueur, cible de l'etat investigate. */
  lastKnownX: number;
  lastKnownZ: number;
  investigateTimer: number;
  /**
   * Chemin en cours, en index de cases, vide quand la voie directe suffit.
   * Voir gameplay/pathfinding.ts : il ne sert qu'a contourner un obstacle.
   */
  path: number[];
  /** Case visee dans `path`. */
  pathStep: number;
  /** Case d'arrivee du chemin calcule, pour savoir quand il est perime. */
  pathGoal: number;
  /** Temps avant de recalculer le chemin, meme si la cible n'a pas change. */
  pathTimer: number;
  deathTimer: number;
  hitTimer: number;
  /** Hauteur du centre de la tete, figee au spawn pour le calcul de headshot. */
  headY: number;
  /** Temps d'affichage restant de la barre de vie ; a zero elle disparait. */
  hbShowTimer: number;
  /** Couleur du remplissage de la barre, qui vire au rouge avec les degats. */
  hbColor: THREE.Color;
  stepTimer: number;
  /** Livree d'archetype, portee par la couleur d'instance. */
  bodyColor: THREE.Color;
  /** Teinte courante de l'oeil : temoin d'etat, recalculee a chaque image. */
  eyeColor: THREE.Color;
  /** Teinte d'archetype de l'oeil, dont on ne fait varier que l'intensite. */
  eyeBase: THREE.Color;
  /** Flash de degats, ajoute a l'emission des pieces eclairees. Noir au repos. */
  flash: THREE.Color;
  lastHitWasHeadshot: boolean;
  /** Index de l'entite de carte dont il est issu ; absent pour une vague d'arene. */
  origin?: number;
  /** Vrai s'il vient d'une vague d'arene : c'est lui que la salle attend. */
  fromArena?: boolean;
}

export type PickupType = 'health' | 'ammo' | 'weapon' | 'key';

export interface Pickup {
  mesh: THREE.Group;
  type: PickupType;
  /** Charge utile optionnelle : index d'arme pour les pickups de type weapon. */
  extra?: number | undefined;
  x: number;
  z: number;
  bobPhase: number;
  collected: boolean;
  /** Index de l'entite de carte dont il est issu ; absent s'il est ne en jeu. */
  origin?: number;
  /** Lueur posee en scene a part, pour les objets qui en portent une. */
  glow?: THREE.PointLight;
}

export interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  dx: number;
  dz: number;
  life: number;
  damage: number;
}

/** Categorie de particule : rafale ephemere, vapeur, ou ambiance permanente. */
export type ParticleType = 'effect' | 'steam' | 'ambient';

export interface Particle {
  /**
   * Support visuel. Les rafales sont de vrais maillages ; les ambiances
   * rendues en nuages de points n'ont qu'une poignee, qui expose la position
   * et l'opacite que les animations manipulent. Voir fx/ambientPoints.ts.
   */
  mesh: THREE.Mesh | PointSprite;
  type: ParticleType;
  /** Comportement precis pour les particules d'ambiance (embers, spores...). */
  subtype?: string;
  /** Point d'emission d'un filet de vapeur, ou son cycle le ramene. */
  baseX?: number;
  baseZ?: number;
  /** Opacite de depart d'un nuage, dont le fondu n'est qu'une fraction. */
  baseOpacity?: number;
  vx: number;
  vy: number;
  vz: number;
  /** Infinity pour les particules d'ambiance, qui ne meurent jamais. */
  life: number;
  maxLife?: number;
  /** Altitude de repos, utilisee pour recycler la particule en boucle. */
  baseY?: number;
  expanding?: boolean;
  /**
   * Dephasage propre a la particule, fige au spawn. Utiliser l'index de
   * boucle a la place ferait sauter l'animation des que l'une d'elles
   * disparait et decale tout le tableau.
   */
  phase: number;
  /** Vrai si la geometrie est partagee et ne doit donc pas etre liberee. */
  sharedGeometry?: boolean;
}

export interface Door {
  /** Panneau coulissant : instance d'un lot pour les portes ordinaires, mesh
   *  individuel pour les passages secrets, qui portent leur propre materiau. */
  slab:
    | { kind: 'instance'; batch: THREE.InstancedMesh; index: number }
    | { kind: 'mesh'; mesh: THREE.Mesh };
  /** Coordonnees en cases de grille, pas en unites monde. */
  x: number;
  y: number;
  locked: boolean;
  open: boolean;
  openTimer: number;
  origY: number;
  secret?: boolean;
}

export interface Barrel {
  mesh: THREE.Group;
  /** Lueur d'avertissement, posee en scene a part : elle survit a l'explosion. */
  glow: THREE.PointLight;
  x: number;
  z: number;
  health: number;
  exploded: boolean;
  /** Index de l'entite de carte dont il est issu ; absent s'il est ne en jeu. */
  origin?: number;
}

/** Obstacle circulaire pose par le mobilier, consulte par la collision. */
export interface FurnitureObstacle {
  x: number;
  z: number;
  radius: number;
}

/* ---------- Resultats de lancer de rayon ---------- */

export type RaycastHit =
  | { type: 'enemy'; enemy: Enemy; dist: number; headshot: boolean }
  | { type: 'barrel'; barrel: Barrel; dist: number }
  | { type: 'wall'; x: number; z: number; dist: number };

/* ---------- Etat de partie ---------- */

/** Phase courante de la machine a etats du jeu. */
export type GameState =
  | 'menu' | 'briefing' | 'playing' | 'paused'
  | 'swapping' | 'upgrading' | 'levelComplete' | 'dead';

/**
 * Etat d'une partie en cours. Les champs `*Mult` / bonus sont poses par les
 * ameliorations et remis a leur valeur neutre par initGameState.
 */
export interface Game {
  state: GameState;
  level: number;
  score: number;
  /** Chrono du niveau courant, en secondes. */
  timer: number;
  totalTimer: number;
  kills: number;
  totalKills: number;
  /** Index des armes deja larguees dans la partie, transmis au generateur. */
  weaponsDropped: number[];
  totalShots: number;
  totalHits: number;
  totalHeadshots: number;
  bestCombo: number;
  secretsFound: number;
  hasRegen: boolean;
  dashCdMult: number;
  headshotBonus: number;
  comboTimerBonus: number;
  staminaMult: number;
  /** Nombre de fois chaque amelioration a ete choisie cette partie. */
  upgradeStacks: Record<string, number>;
}

export interface Player {
  /**
   * Position dans le plan horizontal, avec la meme convention (x, z) que
   * toutes les autres entites. La hauteur des yeux est constante : elle vient
   * de CFG.PLAYER_HEIGHT et n'a pas a etre stockee.
   */
  x: number;
  z: number;
  angle: number;
  pitch: number;
  health: number;
  /** Armes possedees, indexe comme WEAPONS. */
  weapons: boolean[];
  currentWeapon: number;
  ammo: number[];
  keys: number;
  bobPhase: number;
  bobActive: boolean;
  shooting: boolean;
  shootTimer: number;
  canShoot: boolean;
  stamina: number;
  sprinting: boolean;
  dashCooldown: number;
  dashTimer: number;
  dashDirX: number;
  dashDirZ: number;
}

/** Etat du combo de score : chaine de kills rapprochees. */
export interface Combo {
  count: number;
  timer: number;
  multiplier: number;
}

/** Secousse de camera declenchee par les impacts. */
export interface ScreenShake {
  intensity: number;
  duration: number;
  timer: number;
}

/** Etat d'une salle-arene verrouillee en cours. */
export interface ArenaState {
  active: boolean;
  roomIdx: number;
  wave: number;
  totalWaves: number;
  msgTimer: number;
  /** Empeche de programmer deux fois la meme vague suivante. */
  wavePending: boolean;
}

/** Carte du niveau courant, augmentee des salles resolues par le generateur. */
export interface CurrentFloor extends FloorData {
  _rooms?: Room[];
  /**
   * Index des entites deja consommees sur cet etage — ennemi detruit, objet
   * ramasse, baril explose.
   *
   * L'etat vit ici et non dans `entities` : le niveau dessine a la main partage
   * son tableau d'entites entre toutes les parties, et le marquer polluerait
   * les suivantes. Sans cette memoire, un aller-retour d'escalier remettait
   * tout l'etage debout — soins, munitions et cles compris.
   */
  _consumed?: Set<number>;
}

export type { FloorData, GeneratedMap, MapEntity, Room };
