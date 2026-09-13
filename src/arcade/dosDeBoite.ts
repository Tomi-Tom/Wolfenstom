/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    arcade/dosDeBoite.ts    */
/*                                                                            */
/*   L'ecran d'accueil type, version DOM du `<DosDeBoite id />` de            */
/*   @tombp/arcade : le numero de serie, le statut, le sous-titre, le pitch   */
/*   et la fiche technique viennent du catalogue, jamais d'une copie dans le  */
/*   HTML. C'est tout l'interet du gabarit — le hub ne peut plus mentir sur   */
/*   le jeu, puisqu'il n'y a plus qu'un texte.                                */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { FICHE } from './lienArcade';

/** Les trois statuts du catalogue, dits en francais comme dans le paquet. */
const STATUT: Record<string, string> = {
  live: 'JOUABLE',
  wip: 'EN CHANTIER',
  locked: 'AUCUN DISQUE',
};

function remplir(root: ParentNode, creux: string, texte: string): void {
  for (const el of root.querySelectorAll<HTMLElement>(`[data-dos="${creux}"]`)) {
    el.textContent = texte;
  }
}

/**
 * Remplit le dos de la boite depuis la fiche du jeu.
 *
 * Le titre `h1` n'est volontairement pas repris du catalogue : c'est le
 * logotype du jeu, dessine en degrade de laiton, et le cadre commun s'arrete
 * a la porte de la matiere (« le cadre est commun, l'interieur est libre »).
 * Tout le reste — et surtout le pitch — vient de `fiche('TBP-002')`.
 */
export function poserDosDeBoite(root: ParentNode = document): void {
  remplir(root, 'id', FICHE.id);
  remplir(root, 'sous', FICHE.subtitle);
  remplir(root, 'pitch', FICHE.blurb);

  for (const el of root.querySelectorAll<HTMLElement>('[data-dos="statut"]')) {
    el.textContent = STATUT[FICHE.status] ?? FICHE.status;
    el.classList.add(`arcade-dos-statut--${FICHE.status}`);
  }

  for (const el of root.querySelectorAll<HTMLElement>('[data-dos="specs"]')) {
    el.innerHTML = '';
    const specs: [string, string][] = [
      ['GENRE', FICHE.genre],
      ['JOUEURS', FICHE.players],
      ['ANNÉE', FICHE.year],
      ['DURÉE', FICHE.faits.duree],
    ];
    for (const [libelle, valeur] of specs) {
      const bloc = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = libelle;
      const dd = document.createElement('dd');
      dd.textContent = valeur;
      bloc.append(dt, dd);
      el.append(bloc);
    }
  }

  // L'identifiant est le fil : il court de la cartouche a l'onglet.
  document.title = `${FICHE.title} · ${FICHE.id}`;
}
