/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                     arcade/boutonSon.ts    */
/*                                                                            */
/*   Le bouton de son, version DOM du `<BoutonSon />` de @tombp/arcade :      */
/*   memes classes, meme egaliseur de quatre barres, meme place en haut a     */
/*   droite. Il est autonome — il pose lui-meme l'amorce audio sur le         */
/*   premier geste, et le reste du jeu n'a pas a le savoir.                   */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { resumeAudio, setMasterVolume } from '../engine/audio/engine';
import { basculerVolume, lireVolume, surVolume } from './volume';

/** L'amorce n'a lieu qu'une fois par chargement, quel que soit le nombre de boutons. */
let amorceFaite = false;

/**
 * Les navigateurs refusent tout son avant un geste. On attend le premier
 * clic, la premiere touche ou le premier contact — et surtout **rien
 * d'asynchrone** entre l'evenement et la reprise du contexte : sur iOS Safari
 * une continuation `await` perd le jeton du geste, et le deblocage echoue en
 * silence. `capture: true` pour passer avant les gestionnaires du jeu.
 *
 * Wolfenstom garde son propre AudioContext (engine/audio/engine.ts, synthese
 * complete, zero fichier) plutot que celui de @tombp/arcade : un onglet n'a
 * droit qu'a un petit nombre de contextes, et le jeu n'a pas besoin des
 * quatre bruitages du paquet.
 */
function armerAmorce(): void {
  if (amorceFaite) return;
  const evenements = ['pointerdown', 'keydown', 'touchstart'] as const;
  const retirer = (): void => {
    for (const nom of evenements) window.removeEventListener(nom, amorcer, true);
  };
  function amorcer(): void {
    if (amorceFaite) return;
    amorceFaite = true;
    retirer();
    resumeAudio();
  }
  for (const nom of evenements) window.addEventListener(nom, amorcer, true);
}

/** Le balisage du bouton, identique a celui que rend `<BoutonSon />`. */
function construire(): HTMLElement {
  const boite = document.createElement('div');
  boite.className = 'arcade-son';

  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = 'arcade-son-bouton';

  // Quatre barres d'egaliseur plutot qu'un haut-parleur : elles disent a la
  // fois « son » et « ca joue en ce moment », ce qu'une icone fixe ne fait
  // pas. Elles s'immobilisent quand le son est coupe.
  const eq = document.createElement('span');
  eq.className = 'arcade-son-eq';
  eq.setAttribute('aria-hidden', 'true');
  eq.innerHTML = '<i></i><i></i><i></i><i></i>';
  bouton.append(eq);
  boite.append(bouton);

  bouton.addEventListener('click', () => {
    resumeAudio();
    basculerVolume();
  });

  return boite;
}

/**
 * Pose un bouton de son dans chaque conteneur `[data-arcade-son]`, branche
 * sur le reglage partage et sur la chaine maitre du jeu.
 *
 * Le volume partage vaut de 0 a 1 et pilote directement `masterGain` : le
 * defaut de la collection (0,35) est bas a dessein — on vient jouer, pas
 * ecouter — la ou le jeu montait seul a 0,7.
 */
export function poserBoutonsSon(root: ParentNode = document): void {
  armerAmorce();
  setMasterVolume(lireVolume());

  const boutons: { boite: HTMLElement; bouton: HTMLButtonElement }[] = [];
  for (const hote of root.querySelectorAll<HTMLElement>('[data-arcade-son]')) {
    const boite = construire();
    hote.replaceWith(boite);
    boutons.push({ boite, bouton: boite.querySelector('button') as HTMLButtonElement });
  }
  if (boutons.length === 0) return;

  surVolume((volume) => {
    const coupe = volume <= 0;
    setMasterVolume(volume);
    for (const { boite, bouton } of boutons) {
      boite.classList.toggle('est-coupe', coupe);
      bouton.setAttribute('aria-pressed', String(coupe));
      const libelle = coupe ? 'Reactiver le son' : 'Couper le son';
      bouton.setAttribute('aria-label', libelle);
      bouton.title = libelle;
    }
  });
}
