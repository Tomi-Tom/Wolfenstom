/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                           config/biomes.ts */
/*                                                                            */
/*   Les six biomes de la descente : lumiere, brouillard, teintes, decor et   */
/*   particules d'ambiance. Un biome change tous les 5 niveaux, en boucle.    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import type { BiomeDecorConfig, BiomeDef } from '../core/types';

/**
 * Chaque biome definit son eclairage (ambient/lamp), son brouillard
 * (fog + fogDensity) et les teintes multipliees sur les textures de murs et
 * de sols. Le champ `name` sert de cle vers BIOME_DECOR_CONFIG et vers les
 * boucles sonores d'ambiance.
 *
 * Deux valeurs ne se lisent pas a l'oeil nu et sont verrouillees par
 * `scripts/check-tint.ts` :
 *
 * - `ambientI` ne dit pas a lui seul ce que le biome eclaire, la couleur de
 *   l'ambiante comptant autant que son intensite. Un gris moyen a 0,5 versait
 *   trois fois moins de lumiere qu'un ambre sature a 0,9 : Void et l'Abyss
 *   etaient noirs des qu'on s'ecartait d'une lampe.
 * - `wallTint` et `floorTint` sont des couleurs de mur absolues, dont le rendu
 *   ne retient que la chromaticite. Les poser telles quelles sur des textures
 *   deja peintes dans ces tons eteignait le niveau — voir `core/tint.ts`.
 */
export const BIOMES: BiomeDef[] = [
  { name: 'Foundry',    fog: 0x0a0402, ambient: 0x9a5a28, ambientI: 0.9, lamp: 0xe8a030, wallTint: '#1e1610', floorTint: '#15100a', fogDensity: 0.030, blackout: 'default', particleCount: 40 },
  { name: 'Laboratory', fog: 0x020408, ambient: 0x4a6a9a, ambientI: 1.0, lamp: 0x5588cc, wallTint: '#101820', floorTint: '#0a1018', fogDensity: 0.022, blackout: 'surge',   particleCount: 40 },
  { name: 'Catacombs',  fog: 0x040802, ambient: 0x4a8a3a, ambientI: 0.7, lamp: 0x44aa44, wallTint: '#121a10', floorTint: '#0a120a', fogDensity: 0.028, blackout: 'default', particleCount: 40, groundFx: 'puddles' },
  { name: 'Void',       fog: 0x060208, ambient: 0x6a3a8a, ambientI: 1.15, lamp: 0x8844cc, wallTint: '#14101a', floorTint: '#0c0a14', fogDensity: 0.038, blackout: 'default', particleCount: 40, groundFx: 'runes' },
  { name: 'Inferno',    fog: 0x0a0200, ambient: 0xaa4420, ambientI: 1.1, lamp: 0xff6622, wallTint: '#1a0e08', floorTint: '#120a06', fogDensity: 0.035, blackout: 'default', particleCount: 40, groundFx: 'lava_cracks' },
  { name: 'Abyss',      fog: 0x020202, ambient: 0x505050, ambientI: 1.15, lamp: 0x888888, wallTint: '#101010', floorTint: '#0a0a0a', fogDensity: 0.045, blackout: 'long',    particleCount: 10 },
];

/** Biome d'un niveau : rotation tous les 5 niveaux, en boucle sur la liste. */
export function getBiome(level: number): BiomeDef {
  return BIOMES[Math.floor(level / 5) % BIOMES.length];
}

/**
 * Habillage par biome : quels props muraux peuvent apparaitre, a quelle
 * densite, et quelles particules d'ambiance flottent dans l'air.
 * `density` est une fraction des tuiles de la carte, plafonnee par `maxDecor`.
 */
export const BIOME_DECOR_CONFIG: Record<string, BiomeDecorConfig> = {
  Foundry:    { decorTypes: ['pipe', 'gear', 'plate', 'vent', 'gauge', 'valve', 'poster'], density: 0.025, particleColor: 0xff6622, particleType: 'embers',        maxDecor: 100 },
  Laboratory: { decorTypes: ['pipe', 'gear', 'plate', 'vent', 'screen', 'cable', 'gauge'], density: 0.022, particleColor: 0x5588cc, particleType: 'dust',          maxDecor: 90 },
  Catacombs:  { decorTypes: ['chain', 'plate', 'skull', 'poster', 'vent', 'hook'],         density: 0.020, particleColor: 0x44aa44, particleType: 'spores',        maxDecor: 80 },
  Void:       { decorTypes: ['crystal', 'chain', 'cable', 'plate', 'poster'],              density: 0.020, particleColor: 0x8844cc, particleType: 'crystal_float', maxDecor: 80 },
  Inferno:    { decorTypes: ['pipe', 'chain', 'plate', 'vent', 'valve', 'hook'],           density: 0.024, particleColor: 0xff4400, particleType: 'embers_heavy',  maxDecor: 90 },
  Abyss:      { decorTypes: ['chain', 'plate', 'poster', 'cable'],                         density: 0.012, particleColor: 0x888888, particleType: 'sparse_dust',   maxDecor: 45 },
};
