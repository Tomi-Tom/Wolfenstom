/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                         poche/feuille.ts   */
/*                                                                            */
/*   La feuille qui monte du bas, et le bouton retour du telephone : il       */
/*   ferme ce qui est ouvert avant de quitter la page.                        */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/* ---------- Le bouton retour ---------- */

/** Ce qu'il y a a fermer, du plus ancien au plus recent. */
const pile: (() => void)[] = [];
/** Vrai quand une entree d'historique nous attend, a consommer par un retour. */
let entree = false;
/** Vrai entre un retour demande par nous et son arrivee. */
let enVol = false;

/**
 * Une seule entree suffit, quel que soit le nombre de choses ouvertes : on la
 * repose apres chaque retour tant qu'il reste quelque chose a fermer.
 */
function accorder(): void {
  if (enVol) return;
  if (pile.length > 0 && !entree) {
    entree = true;
    history.pushState({ poche: true }, '');
  } else if (pile.length === 0 && entree) {
    entree = false;
    enVol = true;
    history.back();
  }
}

window.addEventListener('popstate', () => {
  if (enVol) { enVol = false; accorder(); return; }
  entree = false;
  pile.pop()?.();
  accorder();
});

/**
 * Fait du prochain retour une fermeture. Renvoie de quoi annuler, quand la
 * chose se ferme autrement.
 */
export function capterRetour(fermer: () => void): () => void {
  pile.push(fermer);
  accorder();
  return () => {
    const i = pile.lastIndexOf(fermer);
    if (i < 0) return;
    pile.splice(i, 1);
    // Une feuille qui en remplace une autre rouvre dans le meme geste : on
    // attend la fin du tour pour ne pas reculer puis avancer aussitot.
    setTimeout(accorder, 0);
  };
}

/* ---------- La feuille ---------- */

let fermerCourante: (() => void) | null = null;

export function feuilleOuverte(): boolean {
  return fermerCourante !== null;
}

export function fermerFeuille(): void {
  fermerCourante?.();
}

/**
 * Ouvre une feuille. `translucide` laisse le haut de l'ecran libre et visible,
 * pour regler la visee en regardant l'effet.
 */
export function ouvrirFeuille(
  titre: string, contenu: Node, options: { translucide?: boolean; surFermeture?: () => void } = {},
): void {
  fermerFeuille();
  const appelant = document.activeElement as HTMLElement | null;

  const fond = document.createElement('div');
  fond.className = `feuille-fond${options.translucide ? ' est-translucide' : ''}`;
  const boite = document.createElement('section');
  boite.className = 'feuille';
  boite.setAttribute('role', 'dialog');
  boite.setAttribute('aria-modal', 'true');
  boite.setAttribute('aria-label', titre);
  const entete = document.createElement('header');
  const h2 = document.createElement('h2');
  h2.textContent = titre;
  const fermeture = document.createElement('button');
  fermeture.type = 'button';
  fermeture.className = 'feuille-fermer';
  fermeture.textContent = 'Fermer';
  entete.append(h2, fermeture);
  const corps = document.createElement('div');
  corps.className = 'feuille-corps';
  corps.append(contenu);
  boite.append(entete, corps);
  fond.append(boite);
  document.body.append(fond);

  const retirer = (): void => {
    if (fermerCourante !== fermer) return;
    fermerCourante = null;
    fond.remove();
    options.surFermeture?.();
    appelant?.focus?.({ preventScroll: true });
  };
  const oublier = capterRetour(retirer);
  const fermer = (): void => { retirer(); oublier(); };
  fermerCourante = fermer;

  fermeture.addEventListener('click', fermer);
  // Toucher la scene au-dessus ferme, sauf quand elle sert de banc d'essai.
  if (!options.translucide) {
    fond.addEventListener('click', (e) => { if (e.target === fond) fermer(); });
  }
  fermeture.focus({ preventScroll: true });
}
