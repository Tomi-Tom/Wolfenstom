/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                             config/maps.ts */
/*                                                                            */
/*   Niveaux dessines a la main et acces unifie au generateur procedural.     */
/*   Le niveau 1 est ecrit en ASCII pour rester lisible et modifiable ;       */
/*   tous les autres sont generes par mapgen.                                 */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { game } from '../core/state';
import { CELL } from '../core/types';
import type { GeneratedMap, MapEntity } from '../core/types';
import { generateMap, setMapSeed } from '../mapgen';
import { deriveSeed, getRunSeed } from '../core/seed';

/**
 * Correspondance entre caracteres de plan et valeurs de grille.
 * Ecrire une carte en texte evite les tableaux de plusieurs centaines de
 * nombres, ou une erreur d'un seul chiffre passe inapercue.
 */
const GLYPHS: Record<string, number> = {
  '#': CELL.WALL,
  '.': CELL.EMPTY,
  '+': CELL.DOOR,
  '$': CELL.LOCKED_DOOR,
  'E': CELL.EXIT,
  '<': CELL.STAIR_UP,
  '>': CELL.STAIR_DOWN,
  '~': CELL.SECRET_WALL,
};

interface HandcraftedLevel {
  /** Plan du niveau, une chaine par rangee, toutes de meme longueur. */
  plan: string[];
  playerStart: { x: number; y: number; angle: number };
  entities: MapEntity[];
}

/** Convertit un plan ASCII en grille plate, en verifiant sa coherence. */
function parsePlan(plan: string[]): { width: number; height: number; grid: number[] } {
  const height = plan.length;
  const width = plan[0]?.length ?? 0;
  const grid: number[] = [];
  plan.forEach((row, y) => {
    if (row.length !== width) {
      console.error(`[Wolfenstom3D] Plan invalide : rangee ${y} fait ${row.length} cases au lieu de ${width}.`);
    }
    for (const glyph of row) {
      const cell = GLYPHS[glyph];
      if (cell === undefined) {
        console.error(`[Wolfenstom3D] Caractere de plan inconnu : "${glyph}" (rangee ${y}).`);
        grid.push(CELL.WALL);
      } else {
        grid.push(cell);
      }
    }
  });
  return { width, height, grid };
}

/**
 * Niveau d'ouverture : couloirs larges, une porte verrouillee et sa cle, une
 * arme a ramasser. Sert aussi de tutoriel implicite (l'indice « [E] ouvrir »
 * ne s'affiche qu'ici).
 */
const HANDCRAFTED: Record<number, HandcraftedLevel> = {
  0: {
    plan: [
      '####################',
      '#.....#.......#....#',
      '#.....#.......#....#',
      '#.....+.......+....#',
      '#.....#..##...#....#',
      '#.....#..##...##+###',
      '###+###............#',
      '#..................#',
      '#.............###+##',
      '#.....#####...#....#',
      '#.....#...#...#....#',
      '###+###...+...#....#',
      '#.....#...#...#....#',
      '#.....######+####$##',
      '#..................#',
      '#..................#',
      '#.....####....#....#',
      '#.....#..#....#....#',
      '#.....#..######..E.#',
      '####################',
    ],
    playerStart: { x: 3, y: 3, angle: Math.PI * 0.75 },
    entities: [
      { type: 'enemy', subtype: 0, x: 8, y: 3 },
      { type: 'enemy', subtype: 0, x: 4, y: 8 },
      { type: 'enemy', subtype: 1, x: 12, y: 7 },
      { type: 'enemy', subtype: 0, x: 8, y: 11 },
      { type: 'enemy', subtype: 1, x: 16, y: 7 },
      { type: 'enemy', subtype: 2, x: 16, y: 15 },
      { type: 'health', x: 3, y: 12 },
      { type: 'health', x: 15, y: 2 },
      { type: 'ammo', x: 5, y: 1 },
      { type: 'ammo', x: 12, y: 14 },
      { type: 'weapon', weaponId: 1, x: 3, y: 7 },
      { type: 'key', x: 3, y: 15 },
    ],
  },
};

/**
 * Carte d'un niveau : dessinee a la main si elle existe, generee sinon.
 * Les niveaux dessines sont toujours mono-etage — la graine de partie n'a
 * aucun effet sur eux.
 *
 * La graine est posee juste avant l'appel et relachee juste apres : aucun
 * etat global ne subsiste d'un getMap a l'autre, donc l'ordre des appels
 * n'influe pas et un retour sur un niveau deja visite retombe sur la meme
 * carte.
 */
export function getMap(level: number): GeneratedMap {
  const handcrafted = HANDCRAFTED[level];
  if (handcrafted) {
    const { width, height, grid } = parsePlan(handcrafted.plan);
    return {
      numFloors: 1,
      currentFloor: 0,
      floors: [{
        width,
        height,
        grid,
        playerStart: handcrafted.playerStart,
        entities: handcrafted.entities,
        rooms: [],
        stairUp: null,
        stairDown: null,
      }],
    };
  }
  setMapSeed(deriveSeed(getRunSeed(), level));
  try {
    return generateMap(level, game.weaponsDropped);
  } finally {
    // Hygiene : mapgen ne doit jamais rester seede hors generation. Le
    // `finally` compte surtout si generateMap jette — sans lui, le generateur
    // resterait fige sur une graine et toutes les cartes suivantes seraient
    // identiques, en silence.
    setMapSeed(null);
  }
}
