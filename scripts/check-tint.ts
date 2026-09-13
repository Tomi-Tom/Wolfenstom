/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       scripts/check-tint.ts */
/*                                                                            */
/*   Verifications des teintes de biome, hors navigateur.                     */
/*                                                                            */
/*   Une palette trop sombre ne leve aucune erreur : le niveau se construit,  */
/*   les lampes s'allument, et le joueur ne voit que du noir. C'est arrive —  */
/*   les teintes de BIOMES, ecrites comme des couleurs absolues, ont ete      */
/*   posees en multiplicateur sur des textures deja peintes dans ces tons, ce */
/*   qui a ramene le mur a 0,15 % de reflectance. Ces assertions verrouillent */
/*   le plancher de luminosite et la distinction des six palettes.            */
/*                                                                            */
/*   Usage: npm run check:tint                                                */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { BIOMES } from '../src/config/biomes';
import {
  TEXTURE_BASE, ambientLevel, normalizeTint, parseHex, tintedLuminance, type Rgb,
} from '../src/core/tint';

let failures = 0;

function check(label: string, passed: boolean, detail = ''): void {
  if (!passed) failures++;
  const mark = passed ? 'ok  ' : 'ECHEC';
  console.log(`  ${mark} ${label}${detail ? ` — ${detail}` : ''}`);
}

/** Surfaces teintees par le biome, et la texture que chacune multiplie. */
const SURFACES: { label: string; base: string; tint: (b: typeof BIOMES[number]) => string }[] = [
  { label: 'mur', base: TEXTURE_BASE.wall, tint: (b) => b.wallTint },
  { label: 'sol', base: TEXTURE_BASE.floor, tint: (b) => b.floorTint },
  { label: 'plafond', base: TEXTURE_BASE.ceiling, tint: (b) => b.floorTint },
];

/**
 * Part de la luminosite de la texture nue qu'une surface teintee doit garder.
 * En deca, la teinte n'habille plus la surface : elle l'eteint.
 */
const MIN_KEPT = 0.5;

console.log('\nLuminosite conservee');
for (const surface of SURFACES) {
  const nue = tintedLuminance(surface.base, [1, 1, 1]);
  for (const biome of BIOMES) {
    const tint = normalizeTint(surface.tint(biome));
    const kept = tintedLuminance(surface.base, tint) / nue;
    check(`${biome.name} : ${surface.label} garde la lumiere de sa texture`,
      kept >= MIN_KEPT, `${(kept * 100).toFixed(0)} % >= ${MIN_KEPT * 100} %`);
  }
}

console.log('\nLa teinte n\'eclaircit jamais');
// Une composante au-dela de 1 surexposerait la texture au lieu de la teinter.
for (const surface of SURFACES) {
  for (const biome of BIOMES) {
    const tint = normalizeTint(surface.tint(biome));
    check(`${biome.name} : ${surface.label} reste un multiplicateur`,
      tint.every((c) => c > 0 && c <= 1), `max ${Math.max(...tint).toFixed(3)}`);
  }
}

console.log('\nLe piege d\'origine');
// La teinte brute est ce qui a eteint le jeu : si elle repassait un jour le
// plancher, c'est que le plancher ne protege plus de rien.
{
  const nue = tintedLuminance(TEXTURE_BASE.wall, [1, 1, 1]);
  const brute = tintedLuminance(TEXTURE_BASE.wall, parseHex(BIOMES[0].wallTint));
  check('la teinte posee telle quelle eteint bien le mur',
    brute / nue < 0.05, `${(brute / nue * 100).toFixed(1)} % de la texture nue`);
}

console.log('\nPalettes distinctes');
// Sans cet ecart, normaliser reviendrait a blanchir les six biomes.
{
  const chroma = (rgb: Rgb) => Math.max(...rgb) - Math.min(...rgb);
  const tints = BIOMES.map((b) => ({ name: b.name, tint: normalizeTint(b.wallTint) }));

  // Abyss est gris par construction : sa teinte est neutre, c'est sa palette.
  for (const { name, tint } of tints) {
    if (name === 'Abyss') check(`${name} : palette neutre assumee`, chroma(tint) < 0.02);
    else check(`${name} : garde une couleur propre`, chroma(tint) > 0.1, `ecart ${chroma(tint).toFixed(2)}`);
  }

  for (let i = 0; i < tints.length; i++) {
    for (let j = i + 1; j < tints.length; j++) {
      const distance = Math.max(...tints[i].tint.map((c, k) => Math.abs(c - tints[j].tint[k])));
      check(`${tints[i].name} et ${tints[j].name} ne se confondent pas`,
        distance > 0.05, `ecart ${distance.toFixed(2)}`);
    }
  }
}

console.log('\nAmbiante des biomes');
// Hors du rayon des lampes, l'ambiante est la seule lumiere : sous ce plancher
// le joueur ne distingue plus les murs, et un couloir devient un mur. Le
// plafond, lui, garde a la descente sa penombre — sans ambiance, pas de jeu.
const AMBIENT_FLOOR = 0.085;
const AMBIENT_CEIL = 0.16;
for (const biome of BIOMES) {
  const level = ambientLevel(biome.ambient, biome.ambientI);
  check(`${biome.name} : eclaire assez pour se reperer`,
    level >= AMBIENT_FLOOR, `${level.toFixed(3)} >= ${AMBIENT_FLOOR}`);
  check(`${biome.name} : garde sa penombre`,
    level <= AMBIENT_CEIL, `${level.toFixed(3)} <= ${AMBIENT_CEIL}`);
}

console.log('\nCas limites');
check('une teinte deja claire reste elle-meme', normalizeTint('#ffffff').every((c) => c === 1));
check('un gris donne une teinte neutre', normalizeTint('#404040').every((c) => c === 1));
check('un noir absolu ne divise pas par zero', normalizeTint('#000000').every((c) => c === 1));

console.log('\nContraste du HUD sur les deux eclairages');
// La zone eclairee par la lampe et la zone froide sont deux fonds differents :
// une seule teinte de HUD ne peut pas etre lisible sur les deux. D'ou les deux
// variantes par accent, et ces quatre mesures qui les verrouillent. Le mur
// eclaire de reference est ce que l'audit mesure a bout portant d'une lampe.
{
  const relLum = ([r, g, b]: Rgb): number => {
    const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a: string, b: string): number => {
    const la = relLum(parseHex(a));
    const lb = relLum(parseHex(b));
    const [hi, lo] = la > lb ? [la, lb] : [lb, la];
    return (hi + 0.05) / (lo + 0.05);
  };

  const MUR_SOMBRE = '#12100E';
  const MUR_CLAIR = '#5a4a30';
  const WCAG_MIN = 4.5;
  const mesures: [string, string, string][] = [
    ['laiton (sombre) lisible sur mur sombre', '#E8A85C', MUR_SOMBRE],
    ['laiton (clair) lisible sur mur eclaire', '#EDCAA1', MUR_CLAIR],
    ['veilleuse (sombre) lisible sur mur sombre', '#8FC7DE', MUR_SOMBRE],
    ['veilleuse (clair) lisible sur mur eclaire', '#B2D5E4', MUR_CLAIR],
  ];
  for (const [label, teinte, fond] of mesures) {
    const ratio = contrast(teinte, fond);
    check(label, ratio >= WCAG_MIN, `${ratio.toFixed(2)}:1 >= ${WCAG_MIN}:1`);
  }
}

console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
