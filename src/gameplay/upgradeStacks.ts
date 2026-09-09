/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                               gameplay/upgradeStacks.ts    */
/*                                                                            */
/*   Plafond de cumul des ameliorations. Module pur : aucune dependance a     */
/*   THREE, au DOM ni a l'etat de jeu, pour rester testable hors navigateur.  */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/** Nombre maximal de fois qu'une meme amelioration peut etre choisie par partie. */
export const MAX_STACKS = 3;

/** Ameliorations dont le plafond n'est pas encore atteint. */
export function eligibleIds(
  allIds: readonly string[], stacks: Readonly<Record<string, number>>,
): string[] {
  return allIds.filter((id) => (stacks[id] ?? 0) < MAX_STACKS);
}
