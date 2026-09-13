/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        arcade/volume.ts    */
/*                                                                            */
/*   Le reglage de son partage de la collection. La lecture et l'ecriture     */
/*   viennent de @tombp/arcade (une seule cle, `tombp.volume`, un nombre de   */
/*   0 a 1, zero veut dire coupe) ; ce module y ajoute ce que le paquet       */
/*   n'expose qu'a travers son `useVolume()` React : le registre des          */
/*   abonnes, pour que les deux boutons du jeu — l'accueil et la pause — ne   */
/*   divergent jamais.                                                        */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CLE_VOLUME, VOLUME_DEFAUT, ecrireVolume, lireVolume } from '@tombp/arcade';

export { CLE_VOLUME, VOLUME_DEFAUT, lireVolume };

/** Les abonnes du meme onglet. */
const abonnes = new Set<(volume: number) => void>();

/**
 * Le dernier volume non nul, pour que « retablir » rende ce qu'on avait et
 * non une valeur par defaut. Il ne vit que le temps de la visite : une
 * deuxieme cle de stockage a cote de la premiere finirait par la dementir,
 * ce qui est exactement le defaut que le reglage partage vient corriger.
 */
let dernierNonNul = lireVolume() > 0 ? lireVolume() : VOLUME_DEFAUT;

/** Ecrit le reglage et previent tout le monde. */
export function reglerVolume(volume: number): void {
  const borne = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
  if (borne > 0) dernierNonNul = borne;
  ecrireVolume(borne);
  for (const abonne of abonnes) abonne(borne);
}

/** Coupe, ou retablit le dernier volume non nul. */
export function basculerVolume(): void {
  reglerVolume(lireVolume() > 0 ? 0 : dernierNonNul || VOLUME_DEFAUT);
}

/**
 * S'abonne aux changements. Appelle tout de suite avec la valeur courante :
 * un bouton qui s'abonne doit s'afficher juste des le premier rendu.
 *
 * L'evenement `storage` ne se declenche que dans les *autres* onglets — d'ou
 * le registre local a cote, et d'ou le fait que les deux sources se
 * rejoignent ici.
 */
export function surVolume(abonne: (volume: number) => void): () => void {
  abonnes.add(abonne);
  abonne(lireVolume());
  const surStockage = (event: StorageEvent): void => {
    if (event.key === CLE_VOLUME) abonne(lireVolume());
  };
  window.addEventListener('storage', surStockage);
  return () => {
    abonnes.delete(abonne);
    window.removeEventListener('storage', surStockage);
  };
}
