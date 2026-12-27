/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                           poche/ecran.ts   */
/*                                                                            */
/*   La part de l'ecran donnee au monde. Debout, la vue occupe le haut et     */
/*   le bas devient un pupitre de fonte ou travaillent les pouces ; couche,   */
/*   la vue prend tout.                                                       */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { DOM } from '../core/dom';
import { camera, cadre, handleResize, renderer, type MesureVue } from '../core/renderer';
import { game } from '../core/state';
import { Finesse } from './gestes';

/** Demi-angle horizontal vise quand la vue est presque carree. */
const DEMI_CHAMP = (33 * Math.PI) / 180;

export function estCouche(): boolean {
  return window.innerWidth > window.innerHeight;
}

/** Hauteur du pupitre : assez pour deux pouces, jamais la moitie de l'ecran. */
export function hauteurPupitre(): number {
  if (estCouche()) return 0;
  return Math.round(Math.min(380, Math.max(236, window.innerHeight * 0.42)));
}

function mesurer(): MesureVue {
  const largeur = window.innerWidth;
  // L'accueil n'a pas de pupitre : le decor y descend jusqu'en bas.
  const hauteur = window.innerHeight - (game.state === 'menu' ? 0 : hauteurPupitre());
  const rapport = largeur / hauteur;
  // Un angle vertical fixe ne laisserait que 39 degres de large debout : on
  // jouerait par le trou d'une serrure. On l'ouvre, sans jamais deformer.
  const voulu = (2 * Math.atan(Math.tan(DEMI_CHAMP) / rapport) * 180) / Math.PI;
  return { largeur, hauteur, champ: rapport < 1.2 ? Math.min(88, Math.max(75, voulu)) : 75 };
}

/* ---------- Finesse et cadence ---------- */

const finesse = new Finesse(window.devicePixelRatio || 1);
let derniereImage = 0;
let aRendre = 0;
let paire = false;

/** Demande quelques images, pour un ecran ou plus rien ne bouge. */
export function redessiner(): void { aRendre = 3; }

/**
 * Accorde ou non le prochain rendu. En jeu, toutes les images ; a l'accueil,
 * une sur deux suffit au travelling ; ailleurs, l'image est deja a l'ecran et
 * la redessiner ne ferait que chauffer le telephone.
 */
function avantRendu(): boolean {
  if (game.state === 'playing') {
    const t = performance.now();
    if (derniereImage > 0 && finesse.noter(t - derniereImage)) {
      renderer.setPixelRatio(finesse.densite);
    }
    derniereImage = t;
    return true;
  }
  derniereImage = 0;
  finesse.oublier();
  if (game.state === 'menu') { paire = !paire; return paire; }
  if (aRendre > 0) { aRendre--; return true; }
  return false;
}

/** Recale la vue, le pupitre et la camera. */
export function recaler(): void {
  const racine = document.documentElement;
  racine.dataset.poche = estCouche() ? 'couche' : 'debout';
  racine.style.setProperty('--pupitre', `${hauteurPupitre()}px`);
  // Dehors, l'ecran d'un telephone avale les noirs : le decor de l'accueil
  // s'expose plus clair que la partie, dont l'obscurite est une regle du jeu.
  renderer.toneMappingExposure = game.state === 'menu' ? 4.5 : 2;
  handleResize();
  redessiner();
}

export function installerEcran(): void {
  cadre.mesurer = mesurer;
  cadre.avantRendu = avantRendu;
  renderer.setPixelRatio(finesse.densite);
  // `100vh` compte la barre d'adresse : c'est la fenetre visible qui fait foi.
  DOM.canvas.style.touchAction = 'none';
  recaler();
}

/** Densite et angle courants, pour l'inspection en developpement. */
export function etatVue(): { densite: number; champ: number } {
  return { densite: finesse.densite, champ: camera.fov };
}
