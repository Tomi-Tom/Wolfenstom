/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                     arcade/lienArcade.ts   */
/*                                                                            */
/*   Le lien de retour au hub, version DOM du `<LienArcade id />` de          */
/*   @tombp/arcade. Le paquet est en React et Wolfenstom n'en a pas : on      */
/*   reprend son balisage, ses classes et sa feuille de style, et on lit      */
/*   l'adresse dans son catalogue pour que la cartouche reste la source       */
/*   unique.                                                                  */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { fiche } from '@tombp/arcade';

/** Le numero de disque de Wolfenstom dans le catalogue de la collection. */
export const ARCADE_ID = 'TBP-002';

/** La fiche du jeu : titre, pitch, palette. Jette si l'identifiant est inconnu. */
export const FICHE = fiche(ARCADE_ID);

const HUB = 'https://arcade.tombp.fr';

/** L'adresse de retour : le rack rouvre sur la cartouche, sans attract ni boot. */
export function urlArcade(): string {
  return `${HUB}/#${FICHE.id}`;
}

/** L'infobulle, reprise mot pour mot du composant du paquet. */
export function titreArcade(): string {
  return `Retour a l'arcade — ${FICHE.title}`;
}

/**
 * Le balisage du lien, identique a celui que rend `<LienArcade />` : un
 * losange, le mot ARCADE, et les deux classes que `arcade.css` habille.
 */
export function lienArcadeHtml(): string {
  return `<a class="arcade-lien" data-arcade-lien href="${urlArcade()}" title="${titreArcade()}">`
    + '<span class="arcade-lien-losange" aria-hidden="true"></span>'
    + '<span class="arcade-lien-mot">ARCADE</span></a>';
}

/**
 * Recale les liens deja presents dans index.html sur le catalogue.
 *
 * Le balisage est ecrit en dur dans la page pour que le retour existe avant
 * que le module ne soit charge — un jeu qui met deux secondes a demarrer ne
 * doit pas retenir quelqu'un qui veut deja repartir. Cette passe redonne la
 * main au catalogue : si l'adresse ou le titre du jeu changent dans
 * @tombp/arcade, les quatre liens suivent sans qu'on touche au HTML.
 */
export function poserLiensArcade(root: ParentNode = document): void {
  const liens = root.querySelectorAll<HTMLAnchorElement>('a[data-arcade-lien]');
  for (const lien of liens) {
    lien.href = urlArcade();
    lien.title = titreArcade();
  }
}
