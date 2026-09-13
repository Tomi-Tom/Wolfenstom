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
import { loadRun } from '../core/runSave';
import { decodeSeed } from '../core/seed';
import { game } from '../core/state';
import { resumeAudio } from '../engine/audio/engine';
import { closeWeaponSwap } from '../gameplay/weaponSwap';
import { renderLeaderboard } from '../ui/runStats';
import {
  chooseUpgrade, deployFromBriefing, restartGame, resumeGame, resumeSavedRun, startGame,
} from './flow';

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

/**
 * Lance la partie a partir de la saisie du champ de graine. Un champ vide
 * signifie « descente au hasard » ; une saisie illisible bloque le depart et
 * s'affiche en rouge plutot que de demarrer sur une autre graine que celle
 * qu'on montrera ensuite au joueur.
 *
 * Le champ n'est jamais reecrit avec la graine tiree au hasard : il
 * deviendrait collant et la partie suivante ne serait plus aleatoire.
 */
function beginDescent(): void {
  // Garde contre le double clic : une seconde initialisation ecraserait la partie.
  if (game.state !== 'menu') return;

  const raw = DOM.seedInput.value.trim();
  const seed = raw === '' ? null : decodeSeed(raw);
  if (raw !== '' && seed === null) {
    DOM.seedInput.classList.add('seed-invalid');
    return;
  }

  // Les navigateurs n'autorisent le son qu'apres une interaction.
  resumeAudio();
  startGame(seed);
}

/** Branche toute l'interface. */
export function installMenuEvents(): void {
  onClick('btn-play', beginDescent);
  onClick('btn-continue', () => {
    if (game.state !== 'menu') return;
    resumeAudio();
    if (!resumeSavedRun()) DOM.continueBtn.style.display = 'none';
  });
  // Le bouton n'apparait qu'avec une partie a reprendre ; restartGame le cache.
  if (loadRun()) DOM.continueBtn.style.display = 'block';

  onClick('btn-briefing-start', deployFromBriefing);
  onClick('btn-controls', () => togglePanel(DOM.controlsInfo));
  onClick('btn-leaderboard', () => {
    if (togglePanel(DOM.leaderboardPanel)) renderLeaderboard();
  });
  onClick('btn-seed', () => togglePanel(DOM.seedPanel));

  DOM.seedInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    // Sans cela l'Enter retomberait sur un autre bouton du menu.
    event.preventDefault();
    beginDescent();
  });
  DOM.seedInput.addEventListener('input', () => {
    DOM.seedInput.classList.remove('seed-invalid');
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
