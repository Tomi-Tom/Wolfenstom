/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                              core/tint.ts  */
/*                                                                            */
/*   Teintes de biome appliquees aux surfaces texturees. Sans dependance      */
/*   graphique : c'est la seule facon de verifier hors navigateur qu'une      */
/*   palette n'eteint pas le niveau.                                          */
/*                                                                            */
/*   Les teintes de BIOMES sont ecrites comme des couleurs de mur absolues —  */
/*   des bruns et des bleus tres sombres. Un materiau Lambert multiplie sa    */
/*   couleur par la texture, et les textures procedurales sont deja peintes   */
/*   dans ces memes tons : les poser telles quelles multiplie deux fois la    */
/*   meme obscurite et ramene la reflectance du mur sous le pour-cent.        */
/*                                                                            */
/*   normalizeTint n'en garde donc que la chromaticite : la composante la     */
/*   plus forte remonte a 1, et le reste est adouci vers le blanc. La palette */
/*   distingue toujours les six biomes, sans rien retirer a la lumiere.       */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/** Composantes d'une couleur, dans [0, 1]. */
export type Rgb = [number, number, number];

/**
 * Couleur de fond de chaque texture procedurale. Reprise telle quelle par
 * engine/textures.ts au moment de peindre : c'est cette valeur que la teinte
 * du biome multiplie, et la connaitre ici permet de mesurer le produit.
 */
export const TEXTURE_BASE = {
  wall: '#1e1610',
  floor: '#15100a',
  ceiling: '#120e08',
} as const;

/**
 * Part de la chromaticite conservee. A 1 la teinte est saturee au maximum et
 * un biome perd presque tout un canal ; a 0 les six biomes se ressemblent.
 */
export const TINT_STRENGTH = 0.55;

/** Decompose un code `#rrggbb` en composantes dans [0, 1]. */
export function parseHex(hex: string): Rgb {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [(value >> 16 & 0xff) / 255, (value >> 8 & 0xff) / 255, (value & 0xff) / 255];
}

/**
 * Multiplicateur a poser sur un materiau texture pour lui donner la couleur
 * d'un biome. La composante dominante remonte a 1 : la teinte deplace la
 * palette sans jamais assombrir la surface.
 */
export function normalizeTint(hex: string, strength = TINT_STRENGTH): Rgb {
  const rgb = parseHex(hex);
  const peak = Math.max(...rgb);
  // Un noir absolu n'a pas de chromaticite a extraire : neutre plutot que 0/0.
  if (peak === 0) return [1, 1, 1];
  return rgb.map((c) => 1 - strength * (1 - c / peak)) as Rgb;
}

/**
 * Conversion sRGB vers lineaire, telle que Three.js l'applique a la couleur
 * d'un materiau. Les textures du jeu, elles, ne declarent pas d'espace : leurs
 * pixels servent de valeurs lineaires directement.
 */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Luminance perceptuelle (Rec. 709) de composantes lineaires. */
export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Luminance d'une surface texturee une fois la teinte appliquee, dans les
 * conditions exactes du rendu : pixel de texture pris pour lineaire, couleur
 * du materiau convertie depuis le sRGB.
 */
export function tintedLuminance(baseHex: string, tint: Rgb): number {
  const base = parseHex(baseHex);
  return luminance(base.map((c, i) => c * srgbToLinear(tint[i])) as Rgb);
}

/**
 * Lumiere qu'une ambiante de biome verse reellement sur une surface, couleur
 * et intensite confondues.
 *
 * L'intensite seule ne dit rien : une ambiante gris moyen a 0,5 eclaire trois
 * fois moins qu'un ambre sature a 0,9. C'est ce qui rendait l'Abyss illisible
 * loin des lampes, alors que son intensite ne semblait qu'un peu plus basse
 * que celle des autres biomes.
 */
export function ambientLevel(color: number, intensity: number): number {
  const rgb: Rgb = [color >> 16 & 0xff, color >> 8 & 0xff, color & 0xff].map(
    (c) => srgbToLinear(c / 255),
  ) as Rgb;
  return luminance(rgb) * intensity;
}
