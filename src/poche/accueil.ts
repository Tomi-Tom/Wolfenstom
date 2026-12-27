/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                         poche/accueil.ts   */
/*                                                                            */
/*   L'accueil du telephone : le titre, le cadran d'etages et le bouton de    */
/*   descente, sur un seul ecran. Classement, graine, reglages et credits     */
/*   sont a un tap.                                                           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { FICHE } from '../arcade/lienArcade';
import { DOM } from '../core/dom';
import { MAX_LEVEL } from '../config/constants';
import { clearRun, loadRun } from '../core/runSave';
import { decodeSeed, encodeSeed, randomRunSeed } from '../core/seed';
import { loadHighScores } from '../core/storage';
import { resumeAudio } from '../engine/audio/engine';
import { playSound } from '../engine/audio/sfx';
import { deployFromBriefing, resumeSavedRun, startGame } from '../game/flow';
import { creerCadran } from './cadran';
import { fermerFeuille, ouvrirFeuille } from './feuille';
import { ICONES } from './icones';
import { ouvrirReglages } from './panneau';
import { reglages, vibrer } from './reglages';

const cadran = creerCadran();
let lecture: HTMLElement;
let principal: HTMLButtonElement;
let second: HTMLButtonElement;
let boutonGraine: HTMLElement;

/**
 * Demande une seconde pression avant une action qui efface quelque chose. Le
 * libelle change au lieu d'ouvrir une fenetre : le doigt reste ou il est.
 */
export function confirmer(el: HTMLElement, question: string, action: () => void): void {
  const libelle = el.innerHTML;
  let minuterie = 0;
  el.addEventListener('click', () => {
    if (minuterie) {
      clearTimeout(minuterie);
      minuterie = 0;
      el.innerHTML = libelle;
      el.classList.remove('est-question');
      action();
      return;
    }
    el.textContent = question;
    el.classList.add('est-question');
    vibrer(20);
    minuterie = window.setTimeout(() => {
      minuterie = 0;
      el.innerHTML = libelle;
      el.classList.remove('est-question');
    }, 3500);
  });
}

/** Passe directement au jeu : la prise en main ne se montre qu'une fois. */
function entrer(): void {
  resumeAudio();
  vibrer(18);
  playSound('doorOpen');
  if (reglages.initie) deployFromBriefing();
}

/** Descente neuve, sur la graine saisie s'il y en a une. */
export function descendre(): void {
  const saisie = DOM.seedInput.value.trim();
  const graine = saisie === '' ? null : decodeSeed(saisie);
  if (saisie !== '' && graine === null) { ouvrirGraine(); return; }
  startGame(graine);
  entrer();
}

function reprendre(): void {
  if (resumeSavedRun()) entrer();
  else rafraichirAccueil();
}

/* ---------- Les feuilles ---------- */

function ouvrirScores(): void {
  const liste = document.createElement('ol');
  liste.className = 'acc-scores';
  const scores = loadHighScores();
  for (const s of scores) {
    const li = document.createElement('li');
    const points = document.createElement('b');
    points.textContent = s.score.toLocaleString('fr-FR');
    const detail = document.createElement('span');
    const graine = s.seed ? decodeSeed(s.seed) : null;
    const date = new Date(s.date || 0);
    detail.textContent = [
      `étage ${s.level}`,
      `${s.kills} élim.`,
      graine === null ? '' : `graine ${encodeSeed(graine)}`,
      Number.isNaN(date.getTime()) ? '' : `${date.getDate()}/${date.getMonth() + 1}`,
    ].filter(Boolean).join(' · ');
    li.append(points, detail);
    liste.append(li);
  }
  if (scores.length === 0) {
    const vide = document.createElement('p');
    vide.textContent = 'Aucune descente enregistrée. La première donnera le ton.';
    ouvrirFeuille('Classement', vide);
    return;
  }
  ouvrirFeuille('Classement', liste);
}

/** Les caracteres d'une graine, sans ceux qu'on confond : une touche par signe. */
function ouvrirGraine(): void {
  const corps = document.createElement('div');
  const aide = document.createElement('p');
  aide.textContent = 'La même graine redonne la même forteresse. Vide, la descente est tirée au hasard.';
  // Le champ d'origine sert tel quel : c'est lui que lit le jeu.
  const champ = DOM.seedInput;
  champ.style.display = '';
  const erreur = document.createElement('p');
  erreur.className = 'acc-erreur';
  erreur.setAttribute('role', 'alert');
  const dire = (): void => {
    const lu = champ.value.trim();
    const faux = lu !== '' && decodeSeed(lu) === null;
    champ.classList.toggle('seed-invalid', faux);
    erreur.textContent = faux ? 'Cette graine est illisible : il faut le code donné en fin de partie.' : '';
  };
  champ.oninput = dire;
  dire();
  const rangee = document.createElement('div');
  rangee.className = 'acc-rangee';
  const hasard = document.createElement('button');
  hasard.type = 'button';
  hasard.className = 'p-bouton';
  hasard.textContent = 'En tirer une';
  hasard.addEventListener('click', () => { champ.value = encodeSeed(randomRunSeed()); dire(); });
  const vider = document.createElement('button');
  vider.type = 'button';
  vider.className = 'p-bouton';
  vider.textContent = 'Vider';
  vider.addEventListener('click', () => { champ.value = ''; dire(); });
  const valider = document.createElement('button');
  valider.type = 'button';
  valider.className = 'p-bouton p-bouton--fort';
  valider.textContent = 'Garder';
  valider.addEventListener('click', () => { dire(); if (erreur.textContent === '') fermerFeuille(); });
  rangee.append(hasard, vider);
  corps.append(aide, champ, erreur, rangee, valider);
  ouvrirFeuille('Graine', corps, {
    surFermeture: () => {
      // Le champ retourne dans la page : c'est la seule copie.
      DOM.seedPanel.append(champ);
      if (champ.value.trim() !== '' && decodeSeed(champ.value.trim()) === null) champ.value = '';
      rafraichirAccueil();
    },
  });
}

function ouvrirAPropos(): void {
  const corps = document.createElement('div');
  corps.className = 'acc-propos';
  const pitch = document.createElement('p');
  pitch.textContent = FICHE.blurb;
  const fiche = document.createElement('dl');
  for (const [nom, valeur] of [
    ['Genre', FICHE.genre], ['Joueurs', FICHE.players], ['Année', FICHE.year],
    ['Durée', FICHE.faits.duree], ['Disque', FICHE.id],
  ]) {
    const dt = document.createElement('dt');
    dt.textContent = nom;
    const dd = document.createElement('dd');
    dd.textContent = valeur;
    fiche.append(dt, dd);
  }
  const signature = document.createElement('p');
  signature.innerHTML = 'Fait par <a href="https://www.tombp.fr" target="_blank" rel="noreferrer">Tomi-Tom</a>';
  corps.append(pitch, fiche, signature);
  ouvrirFeuille('Le jeu', corps);
}

/* ---------- La page ---------- */

export function installerAccueil(): void {
  const page = document.createElement('div');
  page.id = 'accueil-poche';

  const barre = document.createElement('header');
  barre.className = 'acc-barre';
  const lien = DOM.splash.querySelector('[data-arcade-lien]');
  const son = DOM.splash.querySelector('.arcade-son');
  if (lien) barre.append(lien);
  if (son) barre.append(son);

  const affiche = document.createElement('div');
  affiche.className = 'acc-affiche';
  affiche.innerHTML = '<h1>WOLFENSTOM</h1><p>Trente étages de forteresse mécanique. L’ascenseur ne remonte pas.</p>';
  lecture = document.createElement('p');
  lecture.className = 'acc-lecture';
  const instrument = document.createElement('div');
  instrument.className = 'acc-cadran';
  instrument.append(cadran.el, lecture);

  const commandes = document.createElement('div');
  commandes.className = 'acc-commandes';
  principal = document.createElement('button');
  principal.type = 'button';
  principal.className = 'p-bouton p-bouton--fort acc-principal';
  second = document.createElement('button');
  second.type = 'button';
  second.className = 'p-bouton';
  second.textContent = 'Nouvelle descente';
  principal.addEventListener('click', () => { if (loadRun()) reprendre(); else descendre(); });
  confirmer(second, 'Effacer la descente en cours ?', () => { clearRun(); descendre(); });

  const rangee = document.createElement('nav');
  rangee.className = 'acc-petits';
  const petit = (icone: string, texte: string, action: () => void): HTMLElement => {
    const el = document.createElement('button');
    el.type = 'button';
    el.innerHTML = `${icone}<span>${texte}</span>`;
    el.addEventListener('click', action);
    rangee.append(el);
    return el;
  };
  petit(ICONES.reglages, 'Réglages', () => ouvrirReglages(false));
  petit(ICONES.scores, 'Scores', ouvrirScores);
  boutonGraine = petit(ICONES.graine, 'Graine', ouvrirGraine);
  petit(ICONES.info, 'Le jeu', ouvrirAPropos);

  commandes.append(principal, second, rangee);
  page.append(barre, affiche, instrument, commandes);
  DOM.splash.prepend(page);
  rafraichirAccueil();
}

/** Relit sauvegarde, record et graine : l'accueil dit toujours ou l'on en est. */
export function rafraichirAccueil(): void {
  const partie = loadRun();
  const scores = loadHighScores();
  const record = scores.reduce((m, s) => Math.max(m, s.level), 0);
  const etage = partie ? partie.level + 1 : 1;
  cadran.pointer(etage, record);
  if (partie) lecture.textContent = `Descente en cours : étage ${etage}, ${partie.score.toLocaleString('fr-FR')} points`;
  else if (record > 0) lecture.textContent = `Étage le plus bas atteint : ${record} sur ${MAX_LEVEL}`;
  else lecture.textContent = `Étage 1 sur ${MAX_LEVEL}`;
  principal.textContent = partie ? `REPRENDRE À L’ÉTAGE ${etage}` : 'DESCENDRE';
  second.hidden = !partie;
  const graine = DOM.seedInput.value.trim();
  boutonGraine.classList.toggle('est-active', graine !== '');
  boutonGraine.lastElementChild!.textContent = graine === '' ? 'Graine' : graine.toUpperCase().slice(0, 7);
}
