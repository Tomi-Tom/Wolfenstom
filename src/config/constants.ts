/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        config/constants.ts */
/*                                                                            */
/*   Constantes de gameplay, palette, definitions d'armes et bornes de        */
/*   progression. Aucune dependance : ce module est la racine du graphe.      */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import type { WeaponDef } from '../core/types';

/**
 * Reglages globaux du jeu. Mutable : certaines ameliorations (ALL_UPGRADES)
 * modifient MAX_HEALTH et MOVE_SPEED en place pendant une partie. initGameState
 * restaure les valeurs d'origine depuis ORIG_CFG.
 */
export const CFG = {
  /* -- Monde -- */
  /** Cote d'une case de la grille, en unites monde. */
  TILE: 4,
  /** Densite de brouillard par defaut — chaque biome surcharge via fogDensity. */
  FOG_DENSITY: 0.032,

  /* -- Joueur -- */
  MOVE_SPEED: 8,
  SPRINT_MULT: 1.5,
  MOUSE_SENS: 0.002,
  PLAYER_RADIUS: 0.4,
  /** Hauteur des yeux, et donc de la camera. */
  PLAYER_HEIGHT: 1.6,
  MAX_HEALTH: 100,
  /** Seuil sous lequel l'ecran vire au rouge. */
  LOW_HEALTH: 30,
  /** Points de vie par seconde rendus par l'amelioration de regeneration. */
  REGEN_RATE: 1,

  /* -- Endurance et esquive -- */
  STAMINA_MAX: 100,
  /** Endurance consommee par seconde de sprint. */
  SPRINT_DRAIN: 30,
  STAMINA_REGEN_MOVING: 30,
  STAMINA_REGEN_IDLE: 55,
  DASH_SPEED: 30,
  DASH_DURATION: 0.15,
  DASH_COOLDOWN: 1.5,
  DASH_STAMINA_COST: 20,

  /* -- Combat -- */
  /** Multiplicateur de degats sur un tir a la tete. */
  HEADSHOT_MULT: 3,
  /** Distance a laquelle un tir alerte les ennemis alentour. */
  SHOT_ALERT_RANGE: 20,
  /**
   * Distance d'OUBLI : au-dela, un automate dont l'alerte a expire decroche.
   * L'acquisition, elle, passe par le `sightRange` de chaque archetype.
   */
  ENEMY_SIGHT_RANGE: 15,
  ENEMY_ATTACK_RANGE: 12,
  /** Perception a bout portant : on repere ce qui est colle a soi, meme de dos. */
  ENEMY_PROXIMITY_RANGE: 4,
  /** Portee du cri d'un automate qui vient de reperer le joueur. */
  ENEMY_SHOUT_RANGE: 14,
  /** Duree pendant laquelle un automate fouille la derniere position connue. */
  ENEMY_INVESTIGATE_TIME: 6,
  /** Progression des statistiques ennemies par niveau. */
  ENEMY_LEVEL_SCALE: 0.05,
  /** Recul inflige a un ennemi touche, corps puis tete. */
  KNOCKBACK_BODY: 0.5,
  KNOCKBACK_HEAD: 1.2,

  /* -- Chaine de kills -- */
  /** Delai pour enchainer avant que la chaine ne retombe. */
  COMBO_WINDOW: 3,
  COMBO_MAX_MULT: 5,

  /* -- Ramassages -- */
  /** Distance de ramassage au carre, comparee sans racine. */
  PICKUP_RADIUS_SQ: 1.5,
  PICKUP_SCORE: 50,
  HEALTH_PICKUP_AMOUNT: 25,
  /** Une caisse de munitions rend un tiers du chargeur maximal. */
  AMMO_PICKUP_DIVISOR: 3,

  /* -- Barils explosifs -- */
  BARREL_HEALTH: 15,
  BARREL_BLAST_RADIUS: 8,
  BARREL_BLAST_DAMAGE: 150,
  BARREL_PLAYER_RADIUS: 6,
  BARREL_PLAYER_DAMAGE: 80,
  /** Portee de propagation d'une explosion aux barils voisins. */
  BARREL_CHAIN_RADIUS: 7,
  /** Portee sonore d'une explosion : elle s'entend bien au-dela de son souffle. */
  BARREL_NOISE_RANGE: 30,

  /* -- Arenes -- */
  ARENA_BASE_WAVES: 2,
  ARENA_MAX_WAVES: 4,

  /* -- Plafonds de performance -- */
  /**
   * Densite d'eclairage : une lampe pour ce nombre de cases praticables.
   * Le cout graphique ne depend plus du nombre de lampes (seules les plus
   * proches sont allumees), donc une grande carte peut en porter davantage
   * au lieu d'etre plongee dans le noir.
   */
  LAMP_PER_TILES: 40,
  MIN_LAMPS: 20,
  MAX_LAMPS: 150,
  MAX_DECALS: 30,
  MAX_KILL_FEED: 5,

  MINIMAP_SCALE: 6,

  COLORS: {
    void: 0x0a0705,
    abyss: 0x120e08,
    coal: 0x1e1610,
    brass: 0xc8922a,
    gold: 0xe8b84b,
    burnished: 0xf5d07a,
    copper: 0x9b5e2a,
    ember: 0xff6b1a,
  },
};

/**
 * Arsenal. L'ordre du tableau fait foi : l'index sert d'identifiant d'arme
 * (player.weapons[i], player.ammo[i], entity.weaponId dans les cartes).
 * Inserer une arme au milieu decale tous ces index — toujours ajouter en fin.
 */
export const WEAPONS: WeaponDef[] = [
  {
    name: 'PISTOLET À ÉTHER', fireRate: 0.4, damage: 25, ammoMax: 12, ammoUse: 1,
    spread: 0.02, range: 50, auto: false, type: 'hitscan', sound: 'pistol',
  },
  {
    name: 'RÉPÉTITEUR À VAPEUR', fireRate: 0.08, damage: 10, ammoMax: 60, ammoUse: 1,
    spread: 0.06, range: 40, auto: true, type: 'hitscan', sound: 'repeater',
  },
  {
    name: 'CANON DU NÉANT', fireRate: 1.2, damage: 80, ammoMax: 5, ammoUse: 1,
    spread: 0.0, range: 60, auto: false, type: 'projectile', sound: 'cannon',
  },
];

/**
 * Instantanes des valeurs d'origine, utilises par initGameState pour annuler
 * les mutations d'ameliorations appliquees directement sur WEAPONS et CFG.
 * Le clone superficiel suffit : les champs mutes sont des primitives plates
 * et CFG.COLORS n'est jamais modifie par une amelioration.
 */
export const ORIG_WEAPONS: WeaponDef[] = WEAPONS.map((w) => ({ ...w }));
export const ORIG_CFG = { ...CFG };

/** Nombre de niveaux d'une partie complete (indices 0..MAX_LEVEL-1). */
export const MAX_LEVEL = 30;
