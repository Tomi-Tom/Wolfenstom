/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          poche/ecrans.ts   */
/*                                                                            */
/*   Les ecrans entre deux moments de jeu, recomposes pour une main : prise   */
/*   en main, pause, bilan, amelioration, echange d'arme, fin. Les boutons    */
/*   d'origine restent ceux du jeu, seule leur place change.                  */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { DOM } from '../core/dom';
import { MAX_LEVEL } from '../config/constants';
import { game } from '../core/state';
import { encodeSeed, getRunSeed } from '../core/seed';
import { loadHighScores } from '../core/storage';
import { restartGame, resumeGame } from '../game/flow';
import { creerCadran } from './cadran';
import { confirmer, descendre } from './accueil';
import { ouvrirFeuille } from './feuille';
import { AMELIORATIONS_ICONES, ICONES } from './icones';
import { ouvrirReglages } from './panneau';
import { garderReglages, reglages } from './reglages';

function creer<T extends HTMLElement = HTMLElement>(html: string): T {
  const hote = document.createElement('div');
  hote.innerHTML = html;
  return hote.firstElementChild as T;
}

/* ---------- Prise en main ---------- */

function installerPriseEnMain(): void {
  const page = creer(`<div class="pm">
    <h2>Prise en main</h2>
    <p>Trouver la sortie de l’étage. Compter ses balles. Les automates ne voient que devant eux, mais un tir les réveille.</p>
    <ul>
      <li><b>Pouce du manche</b> Pousser pour marcher, plus loin pour courir.</li>
      <li><b>Coup de piston</b> Relâcher, repousser d’un coup sec : esquive.</li>
      <li><b>Pouce de la vue</b> Glisser pour viser. TIR tire et vise à la fois.</li>
    </ul></div>`);
  const bouton = document.getElementById('btn-briefing-start')!;
  bouton.textContent = 'COMMENCER';
  bouton.className = 'p-bouton p-bouton--fort';
  page.append(bouton);
  DOM.briefing.append(page);
  bouton.addEventListener('click', () => { reglages.initie = true; garderReglages(); });
}

/* ---------- Pause ---------- */

let pauseTitre: HTMLElement;
let pauseInfo: HTMLElement;
const pauseCadran = creerCadran();

function installerPause(): void {
  const page = creer('<div class="pp"><div class="pp-haut"></div><div class="pp-bas"></div></div>');
  const [haut, bas] = [page.children[0], page.children[1]];
  pauseTitre = creer('<h2>Pause</h2>');
  pauseInfo = creer('<p></p>');
  haut.append(pauseTitre, pauseCadran.el, pauseInfo);

  const reprendre = creer<HTMLButtonElement>('<button type="button" class="p-bouton p-bouton--fort">REPRENDRE</button>');
  reprendre.addEventListener('click', resumeGame);
  const reglage = creer<HTMLButtonElement>(`<button type="button" class="p-bouton">${ICONES.reglages}Réglages de visée</button>`);
  reglage.addEventListener('click', () => ouvrirReglages(true));
  const abandon = creer<HTMLButtonElement>('<button type="button" class="p-bouton p-bouton--discret">Abandonner</button>');
  confirmer(abandon, 'Abandonner ?', restartGame);

  const rangee = creer('<div class="pp-rangee"></div>');
  const lien = DOM.pause.querySelector('[data-arcade-lien]');
  const son = DOM.pause.querySelector('.arcade-son');
  if (lien) rangee.append(lien);
  rangee.append(abandon);
  if (son) rangee.append(son);
  bas.append(reprendre, reglage, rangee);
  DOM.pause.append(page);
}

function montrerPause(): void {
  const record = loadHighScores().reduce((m, s) => Math.max(m, s.level), 0);
  pauseCadran.pointer(game.level + 1, record);
  pauseInfo.innerHTML = `Étage ${game.level + 1} sur ${MAX_LEVEL} · graine ${encodeSeed(getRunSeed())}`
    + '<br>Quitter la page garde la descente&nbsp;: elle reprend au début de l’étage.';
}

/* ---------- Fins ---------- */

const cadransFin = new Map<HTMLElement, ReturnType<typeof creerCadran>>();

/** Le detail chiffre passe dans une feuille : l'ecran garde l'essentiel. */
function boutonDetail(source: HTMLElement): HTMLElement {
  const el = creer('<button type="button" class="arcade-fin-action">DÉTAILS</button>');
  el.addEventListener('click', () => {
    const dl = document.createElement('dl');
    dl.className = 'fin-detail';
    for (const ligne of source.innerHTML.split('<br>')) {
      const [nom, valeur] = ligne.split(' : ');
      if (!valeur) continue;
      const dt = document.createElement('dt');
      dt.textContent = nom;
      const dd = document.createElement('dd');
      dd.textContent = valeur;
      dl.append(dt, dd);
    }
    ouvrirFeuille('Détails de la descente', dl);
  });
  return el;
}

function installerFins(): void {
  for (const ecran of [DOM.death, DOM.levelComplete, DOM.win]) {
    const cadran = creerCadran();
    ecran.querySelector('h1')!.after(cadran.el);
    cadransFin.set(ecran, cadran);
  }
  for (const [ecran, rejouer, stats] of [
    [DOM.death, 'btn-restart', DOM.deathRunStats], [DOM.win, 'btn-win-restart', DOM.winRunStats],
  ] as const) {
    const bouton = document.getElementById(rejouer)!;
    // Rejouer relance aussitot : repasser par l'accueil couterait un tap et un
    // chargement de decor. L'accueil garde son propre bouton.
    bouton.addEventListener('click', (e) => {
      e.stopImmediatePropagation();
      descendre();
    }, true);
    const nav = ecran.querySelector('nav')!;
    const accueil = creer('<button type="button" class="arcade-fin-action">ACCUEIL</button>');
    accueil.addEventListener('click', restartGame);
    nav.append(boutonDetail(stats), accueil);
  }
}

function montrerFin(): void {
  const record = loadHighScores().reduce((m, s) => Math.max(m, s.level), 0);
  for (const cadran of cadransFin.values()) cadran.pointer(game.level + 1, record);
}

/* ---------- Echange d'arme ---------- */

function installerEchange(): void {
  const poser = (id: string, mot: string, action: string): void => {
    const carte = document.getElementById(id)!;
    carte.querySelector('.swap-label')!.textContent = mot;
    carte.setAttribute('role', 'button');
    carte.tabIndex = 0;
    carte.append(creer(`<span class="swap-action">${action}</span>`));
  };
  poser('swap-current', 'EN MAIN', 'GARDER');
  poser('swap-new', 'TROUVÉE', 'PRENDRE');
}

/* ---------- Amelioration ---------- */

function montrerAmeliorations(): void {
  DOM.upgrade.querySelector('.upgrade-subtitle')!.textContent = `Avant l’étage ${game.level + 2}, une seule des trois.`;
  for (const carte of DOM.upgradeChoices.querySelectorAll<HTMLElement>('.upgrade-card')) {
    const icone = AMELIORATIONS_ICONES[carte.dataset.amelioration ?? ''];
    if (icone) carte.querySelector('.uc-icon')!.innerHTML = icone;
    carte.setAttribute('role', 'button');
    carte.tabIndex = 0;
  }
}

/* ---------- Le changement d'etage ---------- */

const cadranDescente = creerCadran();
let volets = false;

/** Volets fermes, l'aiguille descend d'un cran : on sent l'etage passer. */
export function suivreVolets(): void {
  const fermes = DOM.levelTransition.classList.contains('is-closed');
  if (fermes === volets) return;
  volets = fermes;
  const etage = Number(/\d+/.exec(DOM.levelTransitionLabel.textContent ?? '')?.[0] ?? 0);
  cadranDescente.el.style.display = etage > 0 ? '' : 'none';
  if (!fermes || etage === 0) return;
  cadranDescente.pointer(etage - 1);
  setTimeout(() => cadranDescente.pointer(etage), 420);
}

/* ---------- Ensemble ---------- */

export function installerEcrans(): void {
  installerPriseEnMain();
  installerPause();
  installerFins();
  installerEchange();
  DOM.levelTransition.append(cadranDescente.el);
  DOM.interactHint.textContent = 'Une porte : toucher OUVRIR';
}

/** Met a jour l'ecran qui vient d'arriver. */
export function montrerEcran(etat: string): void {
  if (etat === 'paused') montrerPause();
  else if (etat === 'upgrading') montrerAmeliorations();
  else if (etat === 'dead' || etat === 'levelComplete') montrerFin();
}
