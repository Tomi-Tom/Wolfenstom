/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                           poche/index.ts   */
/*                                                                            */
/*   L'entree de la composition telephone. Pose les ecrans et les             */
/*   commandes, puis surveille l'etat du jeu : c'est le seul endroit qui      */
/*   reagit aux changements d'ecran.                                          */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import './poche.css';
import { DOM } from '../core/dom';
import { game } from '../core/state';
import { pauseGame } from '../game/flow';
import { saveRun } from '../core/runSave';
import { camera, renderer, scene } from '../core/renderer';
import { updateHUD } from '../ui/hud';
import { installerAccueil, rafraichirAccueil } from './accueil';
import { entretenirCommandes, installerCommandes, oublierVu, toutRelacher } from './commandes';
import { estCouche, installerEcran, recaler } from './ecran';
import { installerEcrans, montrerEcran, suivreVolets } from './ecrans';
import { capterRetour, fermerFeuille } from './feuille';
import { accorderMain } from './panneau';
import { chargerReglages, vibrer } from './reglages';

/**
 * Temps pendant lequel un ecran qui vient d'arriver ne se touche pas. Il
 * surgit sous un pouce en train de tirer : sans ce delai, l'amelioration se
 * choisit toute seule.
 */
const GARDE_MS = 550;

let etat = '';
let couche = false;
let garde = 0;
let oublierRetour: (() => void) | null = null;

function changerEtat(nouveau: string): void {
  const ancien = etat;
  etat = nouveau;
  const racine = document.documentElement;
  racine.dataset.etat = nouveau;

  // Reposer les doigts efface aussi les entrees : jamais en plein jeu.
  toutRelacher();
  fermerFeuille();

  if (nouveau === 'playing') {
    delete racine.dataset.garde;
    oublierVu();
    // Les armes rangees et les effets se preparent maintenant, pas au premier
    // coup de feu, ou l'attente se paierait en images perdues.
    if (ancien !== 'paused') renderer.compile(scene, camera);
    oublierRetour ??= capterRetour(() => { oublierRetour = null; pauseGame(); });
  } else {
    if (ancien === 'playing') {
      racine.dataset.garde = '';
      clearTimeout(garde);
      garde = window.setTimeout(() => { delete racine.dataset.garde; }, GARDE_MS);
    }
    oublierRetour?.();
    oublierRetour = null;
    if (nouveau === 'paused') saveRun();
    if (nouveau === 'dead') vibrer([60, 40, 120]);
    if (nouveau === 'levelComplete') vibrer([15, 50, 15]);
    if (nouveau === 'menu') rafraichirAccueil();
  }
  // Pendant la prise en main, les vraies commandes sont deja la, inertes.
  if (nouveau === 'briefing') {
    DOM.hud.style.display = 'block';
    oublierVu();
    updateHUD();
    entretenirCommandes();
  }
  recaler();
  montrerEcran(nouveau);
}

function image(): void {
  requestAnimationFrame(image);
  if (game.state !== etat) changerEtat(game.state);
  if (etat === 'playing') entretenirCommandes();
  suivreVolets();
}

export function installerPoche(): void {
  chargerReglages();
  accorderMain();
  installerEcran();
  installerCommandes();
  installerAccueil();
  installerEcrans();
  couche = estCouche();

  window.addEventListener('resize', () => {
    recaler();
    if (estCouche() === couche) return;
    couche = estCouche();
    // Tourner le telephone deplace toutes les commandes : on reprend a froid.
    toutRelacher();
    pauseGame();
  });
  image();
}
