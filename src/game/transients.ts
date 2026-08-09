/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       game/transients.ts   */
/*                                                                            */
/*   Remise a plat des etats passagers. Appele a chaque frontiere qui ouvre   */
/*   un contexte de jeu neuf : nouvelle partie, niveau suivant, changement    */
/*   d'etage. Sans cela, une esquive en cours, un tir a demi arme, une        */
/*   secousse ou un message affiche traversent la transition.                 */
/*                                                                            */
/*   Module a part pour rester importable aussi bien par l'enchainement des   */
/*   etats que par les transitions de niveau, sans dependance circulaire.     */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { world } from '../core/state';
import { resetShake } from '../fx/shake';
import { resetPlayerTransients } from '../gameplay/player';
import { invalidateHUD, resetHitMarker } from '../ui/hud';
import { resetMessages } from '../ui/messages';
import { resetWeaponView } from '../weapons/viewmodel';

export function resetTransients(): void {
  resetPlayerTransients();
  resetShake();
  resetMessages();
  resetHitMarker();
  resetWeaponView();
  world.pointerLockGrace = 0;
  world.floorTransitionCooldown = 0;
  world.pendingWeaponSwap = null;
  invalidateHUD();
}
