/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                      arcade/ecranFin.ts    */
/*                                                                            */
/*   L'ecran de fin type, version DOM du `<EcranFin />` de @tombp/arcade : le */
/*   verdict en un mot, le chiffre en gros, trois lignes de detail, puis      */
/*   toujours REJOUER · L'ARCADE · PARTAGER dans cet ordre. Les trois ecrans  */
/*   de fin du jeu — la mort, le bilan de niveau, la victoire — convergent    */
/*   ici au lieu de se ressembler de loin.                                    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { FICHE } from './lienArcade';

/** La forme commune d'une fin de partie. Trois lignes : ni deux, ni sept. */
export interface DonneesFin {
  /** Un mot, en capitales : VICTOIRE, DÉFAILLANCE SYSTÈME, SECTEUR NETTOYÉ. */
  verdict: string;
  /** Le chiffre qui resume la partie, deja mis en forme par le jeu. */
  chiffre: string;
  lignes: readonly [string, string, string];
}

/** Les elements d'un ecran de fin, resolus une fois. */
export interface ElementsFin {
  chiffre: HTMLElement;
  lignes: HTMLElement;
  annonce?: HTMLElement;
}

/** Le bilan d'un niveau termine, avant le choix d'amelioration. */
export function donneesFinDeNiveau(
  score: number, kills: number, level: number, temps: string, maxLevel: number,
): DonneesFin {
  return {
    verdict: 'SECTEUR NETTOYÉ',
    chiffre: String(score),
    lignes: [`ÉLIMINATIONS : ${kills}`, `ÉTAGE : ${level + 1} / ${maxLevel}`, `TEMPS : ${temps}`],
  };
}

/** La mort : le chiffre est le score, parce que c'est lui qu'on compare. */
export function donneesMort(score: number, kills: number, level: number): DonneesFin {
  return {
    verdict: 'DÉFAILLANCE SYSTÈME',
    chiffre: String(score),
    lignes: [`ÉLIMINATIONS : ${kills}`, `ÉTAGE ATTEINT : ${level + 1}`, ''],
  };
}

/** La descente achevee. */
export function donneesVictoire(score: number, kills: number, temps: string): DonneesFin {
  return {
    verdict: 'VICTOIRE',
    chiffre: String(score),
    lignes: [`TOTAL DES ÉLIMINATIONS : ${kills}`, `TEMPS TOTAL : ${temps}`, ''],
  };
}

/** La derniere fin affichee, ce que PARTAGER partage. */
let derniereFin: DonneesFin | null = null;

/**
 * Ecrit le verdict, le chiffre et les lignes dans un ecran de fin.
 *
 * Les lignes vides sont omises plutot que rendues : une puce vide sous deux
 * lignes pleines se lit comme une donnee manquante.
 */
export function rendreFin(elements: ElementsFin, donnees: DonneesFin): void {
  derniereFin = donnees;
  elements.chiffre.textContent = donnees.chiffre;
  elements.lignes.innerHTML = '';
  for (const ligne of donnees.lignes) {
    if (ligne === '') continue;
    const li = document.createElement('li');
    li.textContent = ligne;
    elements.lignes.append(li);
  }
  if (elements.annonce) {
    elements.annonce.textContent = `${donnees.verdict} · ${donnees.chiffre}`;
  }
}

/** Duree du comptage du chiffre, en millisecondes. */
const COMPTAGE_MS = 1200;

/**
 * Jeton de generation : une partie relancee pendant le comptage abandonne le
 * comptage precedent, sinon deux boucles ecrivent dans le meme element.
 */
let generationComptage = 0;

/**
 * Fait monter le chiffre depuis zero.
 *
 * Un nombre pose d'un coup ne se regarde pas ; le meme nombre qui monte
 * pendant une seconde se regarde jusqu'au bout, et c'est la seule seconde ou
 * le joueur lit son score. Sous mouvement reduit, il s'ecrit directement.
 */
export function compterChiffre(el: HTMLElement, valeur: number, anime: boolean): void {
  generationComptage += 1;
  const generation = generationComptage;
  if (!anime) {
    el.textContent = String(valeur);
    return;
  }
  const debut = performance.now();
  const pas = (maintenant: number): void => {
    if (generation !== generationComptage) return;
    const t = Math.min(1, (maintenant - debut) / COMPTAGE_MS);
    el.textContent = String(Math.round(valeur * t));
    if (t < 1) requestAnimationFrame(pas);
  };
  el.textContent = '0';
  requestAnimationFrame(pas);
}

/**
 * Partage la derniere fin. `share` d'abord : sur telephone c'est la vraie
 * feuille de partage. Le presse-papier est le repli, et il ne doit jamais
 * echouer en silence — d'ou le « COPIÉ » de deux secondes.
 */
export function partagerFin(bouton: HTMLElement): void {
  if (!derniereFin) return;
  const texte = `${FICHE.title} — ${derniereFin.verdict} · ${derniereFin.chiffre}\n`
    + `${FICHE.url ?? 'https://arcade.tombp.fr'}`;

  const nav = navigator as Navigator & { share?: (donnees: ShareData) => Promise<void> };
  if (nav.share) {
    void nav.share({ title: FICHE.title, text: texte }).catch(() => {});
    return;
  }
  void navigator.clipboard?.writeText(texte).then(() => {
    bouton.textContent = 'COPIÉ';
    window.setTimeout(() => { bouton.textContent = 'PARTAGER'; }, 2000);
  });
}

/** Branche les boutons PARTAGER des ecrans de fin. */
export function poserBoutonsPartage(root: ParentNode = document): void {
  for (const bouton of root.querySelectorAll<HTMLElement>('[data-arcade-partage]')) {
    bouton.addEventListener('click', () => partagerFin(bouton));
  }
}
