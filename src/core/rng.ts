/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                               core/rng.ts  */
/*                                                                            */
/*   Source d'aleatoire du jeu. Deux regimes coexistent :                     */
/*                                                                            */
/*   - pendant la construction d'un etage, une graine est posee et tout ce    */
/*     qui est tire devient reproductible — l'habillage d'une meme graine     */
/*     retombe sur le meme decor, et le mobilier pose donc les memes          */
/*     collisions ;                                                           */
/*   - le reste du temps, la source est celle du systeme : les etincelles     */
/*     d'un tir ou le vacillement d'une lampe n'ont aucune raison d'etre      */
/*     rejouables, et les figer donnerait des boucles visibles.               */
/*                                                                            */
/*   `random` est donc a preferer a Math.random dans tout ce qui construit.   */
/*                                                                            */
/*   Aucun import : le module doit rester chargeable hors navigateur.         */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/**
 * Generateur reproductible a partir d'une graine (mulberry32) : court, rapide
 * et de qualite largement suffisante pour du placement.
 */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Source courante, remplacee le temps de construire un etage. */
let source: () => number = Math.random;

/**
 * Tirage dans [0, 1[. Deterministe pendant la construction d'un etage, tire
 * du systeme le reste du temps.
 */
export function random(): number {
  return source();
}

/**
 * Fixe la graine de l'habillage, ou rend la main au systeme avec `null`.
 *
 * A poser autour de la construction seulement, et a relacher dans un `finally`
 * comme le fait `getMap` pour la carte : une graine oubliee figerait les
 * animations du jeu en boucles identiques.
 */
export function setDecorSeed(seed: number | null): void {
  source = seed === null ? Math.random : createRng(seed);
}

/** Vrai tant qu'une graine d'habillage est posee. */
export function isSeeded(): boolean {
  return source !== Math.random;
}
