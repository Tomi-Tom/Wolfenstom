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

import { camera, fatalError, renderer, scene } from './core/renderer';
import { setReduceMotion, settings } from './core/settings';
import * as state from './core/state';
import { installInputHandlers } from './game/input';
import { startLoop } from './game/loop';
import { installMenuEvents } from './game/menuEvents';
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

  installInputHandlers();
  installMenuEvents();

  buildMenuScene();
  startLoop();
}
