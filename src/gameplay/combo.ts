/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                         gameplay/combo.ts  */
/*                                                                            */
/*   Chaine de kills : enchainer les eliminations avant la fin du compte a    */
/*   rebours multiplie les points, jusqu'a cinq fois.                         */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG } from '../config/constants';
import { combo, game } from '../core/state';
import { showMessage } from '../ui/messages';

/**
 * Ajoute un kill a la chaine et renvoie les points effectivement gagnes,
 * multiplicateur applique.
 */
export function addKillScore(baseScore: number): number {
  combo.count++;
  combo.timer = CFG.COMBO_WINDOW + game.comboTimerBonus;
  combo.multiplier = Math.min(combo.count, CFG.COMBO_MAX_MULT);

  const points = baseScore * combo.multiplier;
  game.score += points;

  if (combo.multiplier >= 2) showMessage(`COMBO x${combo.multiplier} +${points}`);
  if (combo.multiplier > game.bestCombo) game.bestCombo = combo.multiplier;

  return points;
}

/** Fait expirer la chaine quand le joueur tarde a enchainer. */
export function updateCombo(dt: number): void {
  if (combo.timer <= 0) return;
  combo.timer -= dt;
  if (combo.timer <= 0) {
    combo.count = 0;
    combo.multiplier = 1;
  }
}
