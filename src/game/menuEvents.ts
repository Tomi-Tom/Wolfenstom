/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       game/menuEvents.ts   */
/*                                                                            */
/*   Cablage des boutons d'interface : menu titre, ecrans de fin, pause et    */
/*   ecran d'echange d'arme.                                                  */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { DOM } from '../core/dom';
import { handleResize } from '../core/renderer';
import { settings, setReduceMotion } from '../core/settings';
import { game } from '../core/state';
import { resumeAudio } from '../engine/audio/engine';
import { closeWeaponSwap } from '../gameplay/weaponSwap';
import { renderLeaderboard } from '../ui/runStats';
import { chooseUpgrade, deployFromBriefing, restartGame, resumeGame, startGame } from './flow';

/** Branche un gestionnaire de clic, en signalant un bouton manquant. */
function onClick(id: string, handler: () => void): void {
  const el = document.getElementById(id);
  if (!el) {
    console.error(`[Wolfenstom3D] Bouton introuvable : ${id}`);
    return;
  }
  el.addEventListener('click', handler);
}

/** Met a jour l'etiquette du bouton « mouvement reduit ». */
function syncReduceMotionLabel(): void {
  DOM.reduceMotionState.textContent = settings.reduceMotion ? 'ON' : 'OFF';
}

/** Bascule un panneau replie et renvoie son nouvel etat. */
function togglePanel(el: HTMLElement): boolean {
  const visible = el.style.display !== 'none';
  el.style.display = visible ? 'none' : 'block';
  return !visible;
}

/** Branche toute l'interface. */
export function installMenuEvents(): void {
  onClick('btn-play', () => {
    // Garde contre le double clic : une seconde initialisation ecraserait la partie.
    if (game.state !== 'menu') return;
    // Les navigateurs n'autorisent le son qu'apres une interaction.
    resumeAudio();
    startGame();
  });

  onClick('btn-briefing-start', deployFromBriefing);
  onClick('btn-controls', () => togglePanel(DOM.controlsInfo));
  onClick('btn-leaderboard', () => {
    if (togglePanel(DOM.leaderboardPanel)) renderLeaderboard();
  });

  onClick('btn-restart', restartGame);
  onClick('btn-win-restart', restartGame);
  onClick('btn-pause-restart', restartGame);
  onClick('btn-next-level', chooseUpgrade);
  onClick('btn-resume', resumeGame);

  onClick('btn-reduce-motion', () => {
    setReduceMotion(!settings.reduceMotion);
    syncReduceMotionLabel();
  });

  onClick('swap-current', () => closeWeaponSwap(false));
  onClick('swap-new', () => closeWeaponSwap(true));

  window.addEventListener('resize', handleResize);

  syncReduceMotionLabel();
}
