/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          core/renderer.ts  */
/*                                                                            */
/*   Mise en place de Three.js : sonde WebGL, moteur de rendu, scene, camera  */
/*   et horloge. En cas d'echec materiel, on bascule sur des objets inertes    */
/*   et le jeu affiche un message clair au lieu d'un ecran noir.              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import * as THREE from 'three';
import { CFG } from '../config/constants';
import { DOM } from './dom';

export const canvas = DOM.canvas;

/** Vrai si l'initialisation graphique a echoue : le jeu ne demarre alors pas. */
export let fatalError = false;

/**
 * Affiche une erreur bloquante sur l'ecran titre. Utilise avant tout pour les
 * echecs WebGL, ou aucun rendu n'est possible.
 */
export function showFatalError(message: string): void {
  const splash = DOM.splash;
  splash.style.display = 'flex';
  const banner = document.createElement('div');
  banner.className = 'fatal-error';
  banner.textContent = message;
  const title = splash.querySelector('.title, h1, h2');
  if (title?.parentNode) title.parentNode.insertBefore(banner, title.nextSibling);
  else splash.appendChild(banner);
  console.error('[Wolfenstom3D] Erreur fatale :', message);
}

/** Moteur de rendu inerte, utilise quand WebGL est indisponible. */
function createInertRenderer(): THREE.WebGLRenderer {
  return {
    setSize() {},
    setPixelRatio() {},
    render() {},
    compile() {},
    dispose() {},
    capabilities: { getMaxAnisotropy: () => 1 },
  } as unknown as THREE.WebGLRenderer;
}

/**
 * Cree le moteur de rendu.
 *
 * On laisse Three.js negocier lui-meme le contexte : sonder WebGL au prealable
 * attache au canvas un contexte de version 1, apres quoi Three ne peut plus
 * obtenir le contexte de version 2 qu'il demande — la verification empechait
 * donc precisement ce qu'elle etait censee proteger.
 */
function createRenderer(): THREE.WebGLRenderer {
  try {
    const gl = new THREE.WebGLRenderer({ canvas, antialias: false });
    gl.setSize(window.innerWidth, window.innerHeight);
    gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    gl.shadowMap.enabled = false;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 2;
    return gl;
  } catch (e) {
    showFatalError(
      "Impossible d'initialiser le rendu 3D. Verifie que WebGL et l'acceleration "
      + 'materielle sont actives dans ton navigateur.',
    );
    console.error('[Wolfenstom3D] Detail :', e);
    fatalError = true;
    return createInertRenderer();
  }
}

export const renderer = createRenderer();

export const scene = new THREE.Scene();
scene.background = new THREE.Color(CFG.COLORS.abyss);
scene.fog = new THREE.FogExp2(0x0a0402, CFG.FOG_DENSITY);

export const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);

/**
 * Horloge du jeu. Implementee ici plutot qu'avec THREE.Clock, deprecie, et
 * sans dependance a une API de remplacement : un delta en secondes suffit.
 */
export const clock = {
  last: performance.now(),
  /** Temps ecoule depuis l'appel precedent, en secondes. */
  delta(): number {
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    return dt;
  },
};

/** Ce que la vue occupe a l'ecran, et l'angle vertical de la camera. */
export interface MesureVue { largeur: number; hauteur: number; champ: number }

/**
 * Les deux reglages que la couche telephone remplace : la part de l'ecran
 * laissee au monde (debout, le bas est un pupitre), et l'accord donne avant
 * chaque rendu — un ecran de pause n'a pas besoin de soixante images identiques.
 * Partout ailleurs, la vue prend toute la fenetre et chaque image est rendue.
 */
export const cadre = {
  mesurer: (): MesureVue => ({
    largeur: window.innerWidth, hauteur: window.innerHeight, champ: 75,
  }),
  avantRendu: (): boolean => true,
};

/** Reajuste le rendu et la camera a la taille de la vue. */
export function handleResize(): void {
  const { largeur, hauteur, champ } = cadre.mesurer();
  camera.fov = champ;
  camera.aspect = largeur / hauteur;
  camera.updateProjectionMatrix();
  renderer.setSize(largeur, hauteur);
}
