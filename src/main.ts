/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                                 main.ts    */
/*                                                                            */
/*   Point d'entree. Verifie que le rendu est disponible, branche entrees et  */
/*   interface, dresse le decor du menu puis lance la boucle.                 */
/*                                                                            */
/*   L'ordre compte : les modules importes ici initialisent, dans l'ordre du  */
/*   graphe de dependances, le moteur de rendu puis les textures qui en       */
/*   dependent.                                                               */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { poserBoutonsSon } from './arcade/boutonSon';
import { poserDosDeBoite } from './arcade/dosDeBoite';
import { poserBoutonsPartage } from './arcade/ecranFin';
import { poserLiensArcade } from './arcade/lienArcade';
import { POCHE, TOUCH_DEVICE } from './core/pointer';
import { camera, fatalError, renderer, scene } from './core/renderer';
import { setReduceMotion, settings } from './core/settings';
import * as state from './core/state';
import { installInputHandlers } from './game/input';
import { startLoop } from './game/loop';
import { installMenuEvents } from './game/menuEvents';
import { installTouchControls } from './game/touch';
import { installerPoche } from './poche';
import { buildMenuScene } from './world/menuScene';

// Passerelle d'inspection, uniquement en developpement : permet d'observer la
// scene et l'etat depuis la console du navigateur sans instrumenter le code.
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).wolfenstom = { scene, camera, renderer, state };
}

// Sans contexte graphique, l'erreur est deja affichee : on n'anime rien.
if (!fatalError) {
  // Applique la preference d'accessibilite avant le premier rendu, pour que
  // l'ecran titre respecte deja le choix du joueur.
  setReduceMotion(settings.reduceMotion);

  // Les quatre liens de retour existent deja dans index.html ; le catalogue
  // du paquet leur redonne l'adresse et le titre du jeu.
  poserLiensArcade();
  // Le bouton de son est autonome : il pose l'amorce audio et suit la cle
  // partagee `tombp.volume`. Il suffit de le monter pour que le son existe.
  poserBoutonsSon();
  // Le pitch, le statut et la fiche technique de l'accueil viennent du
  // catalogue du paquet, jamais d'une copie dans index.html.
  poserDosDeBoite();
  // Le troisieme bouton des ecrans de fin, celui qui manquait au contrat.
  poserBoutonsPartage();

  installInputHandlers();
  installMenuEvents();
  // Le telephone a sa propre composition, ecrans et commandes compris. Le calque
  // tactile d'origine reste celui de la tablette ; sur ordinateur, aucun des
  // deux ne se pose, ils voleraient les clics du canvas.
  if (POCHE) installerPoche();
  else if (TOUCH_DEVICE) installTouchControls();

  buildMenuScene();
  startLoop();
}
