/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                              core/seed.ts  */
/*                                                                            */
/*   Graine de partie : un code de six caracteres qui permet de rejouer une    */
/*   descente et de partager un plan. Elle vit ici et non dans `game` parce    */
/*   que resetGame() reecrit tout l'etat de run — une graine posee la serait   */
/*   effacee au premier redemarrage.                                          */
/*                                                                            */
/*   Aucun import : le module doit rester chargeable hors navigateur.         */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/* ---------- Format ---------- */

/** Longueur du code affiche au joueur. */
const SEED_CHARS = 6;

/** Borne exclusive des graines representables : 36^6 = 2 176 782 336. */
const SEED_MAX = 36 ** SEED_CHARS;

export function randomRunSeed(): number {
  return Math.floor(Math.random() * SEED_MAX);
}

/** Forme affichable : toujours six caracteres, chiffres et majuscules. */
export function encodeSeed(seed: number): string {
  return seed.toString(36).toUpperCase().padStart(SEED_CHARS, '0');
}

/**
 * Lit une graine saisie par le joueur, ou `null` si elle est inexploitable.
 * La regex passe AVANT parseInt : `Number.parseInt('1Z!9', 36)` vaut 71 sans
 * lever d'erreur, il s'arrete au premier caractere invalide. Sans ce garde,
 * une saisie fautive lancerait une partie sur une autre graine que celle
 * affichee ensuite au joueur.
 */
export function decodeSeed(raw: string): number | null {
  const clean = raw.replace(/[\s-]/g, '').toUpperCase();
  if (!/^[0-9A-Z]{1,6}$/.test(clean)) return null;
  const value = Number.parseInt(clean, 36);
  return Number.isInteger(value) && value >= 0 && value < SEED_MAX ? value : null;
}

/* ---------- Derivation par niveau ---------- */

/**
 * Graine de carte d'un niveau donne, par avalanche complete (fmix32 de
 * murmur3). Un simple xor ou une addition ne suffirait pas : mulberry32
 * avance son etat de +0x6D2B79F5 par tirage, donc deux graines voisines
 * produiraient des suites decalees et des niveaux visiblement cousins.
 * Le `level + 1` evite que le niveau 0 soit l'identite.
 */
export function deriveSeed(runSeed: number, level: number): number {
  let h = (runSeed ^ Math.imul(level + 1, 0x9E3779B1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/* ---------- Graine courante ---------- */

let currentSeed = 0;

export function getRunSeed(): number {
  return currentSeed;
}

export function setRunSeed(seed: number): void {
  currentSeed = seed;
}
