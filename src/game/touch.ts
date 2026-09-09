/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                            game/touch.ts   */
/*                                                                            */
/*   Commandes tactiles : joystick flottant a gauche, regard glisse a droite, */
/*   actions sous le pouce droit. Elles n'existent que sur un appareil ou le  */
/*   doigt est le seul pointeur, et elles ecrivent dans le meme etat que le   */
/*   clavier et la souris — `inputKeys`, `input.mouseDown`, `player.angle`.   */
/*   Aucun systeme de jeu ne sait qu'il est pilote au doigt.                  */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { WEAPONS } from '../config/constants';
import { DOM } from '../core/dom';
import { settings } from '../core/settings';
import { game, input, inputKeys, player } from '../core/state';
import { interactDoor } from '../gameplay/doors';
import { closeWeaponSwap } from '../gameplay/weaponSwap';
import { switchWeapon } from '../weapons/viewmodel';
import { MAX_PITCH } from './input';
import { pauseGame } from './flow';

/* ---------- Reglage du geste ---------- */

/**
 * Rayon du manche, en pixels CSS. C'est la course utile du pouce, pas la
 * taille du dessin : le cercle affiche est plus petit, parce qu'un pouce qui
 * pousse jusqu'au bord d'un disque qu'il voit encore se croit encore libre.
 */
const STICK_RADIUS = 52;

/** Fraction du rayon en dessous de laquelle on ne bouge pas. */
const DEADZONE = 0.2;

/**
 * Distance, en fraction du rayon, a partir de laquelle on sprinte.
 *
 * **Au-dela du rayon, pas dedans.** Le pommeau est bride a la course utile : un
 * seuil pose a l'interieur du disque se franchit sans y penser, et le joueur
 * sprintait en permanence — il vidait son endurance sans avoir rien demande.
 * Pousser un tiers plus loin que la bague est un geste qu'on ne fait pas par
 * accident, et qui reste naturel une fois compris.
 */
const SPRINT_AT = 1.35;

/**
 * Sinus de 22,5 degres. Chacune des huit directions couvre exactement 45
 * degres : les diagonales sont aussi larges que les axes, sinon elles ne
 * sortiraient jamais.
 */
const OCTANT = 0.3826;

/**
 * Sensibilite du regard, en radians par pixel CSS.
 *
 * Un balayage de la largeur d'un telephone tenu en paysage (environ 500 px de
 * zone de regard) fait un peu moins d'un demi-tour : assez pour se retourner
 * d'un geste, pas assez pour perdre le nord. La verticale est volontairement
 * plus lente — sa course utile est bornee a MAX_PITCH, une meme sensibilite y
 * serait deux fois trop nerveuse.
 */
const LOOK_SENS = 0.0055;
const LOOK_SENS_PITCH = 0.0034;

/** Un contact qui dure moins que ca et bouge moins que ca est un tir, pas un regard. */
const TAP_MS = 250;
const TAP_PX = 14;

/* ---------- Retour haptique ---------- */

/**
 * Une secousse breve au moment du geste. Trois garde-fous, comme ailleurs dans
 * la maison : detection de la fonction (elle n'existe ni sur ordinateur ni sur
 * Safari iOS), respect du mouvement reduit — qui coupe l'animation coupe aussi
 * la vibration —, et un seul chemin d'emission. Jamais plus de 20 ms : le
 * mobile vibre pour signaler, pas pour s'amuser.
 */
function vibrer(ms: number): void {
  if (settings.reduceMotion) return;
  if (typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(ms);
  } catch {
    // Certains navigateurs levent si la page n'a pas le focus : une haptique
    // ratee n'est pas une erreur a remonter.
  }
}

/* ---------- Construction de la surface ---------- */

/**
 * Le calque vit **dans** `#hud`, et ce n'est pas un detail de rangement :
 * `#hud` est affiche exactement pendant la partie et masque partout ailleurs —
 * briefing, pause, echange d'arme, mort. Les commandes heritent donc de cette
 * regle sans qu'aucun etat ne soit duplique, et aucune zone tactile ne traine
 * sous un ecran de menu ou elle volerait les clics.
 */
function creerBouton(id: string, libelle: string, classe = ''): HTMLButtonElement {
  const bouton = document.createElement('button');
  bouton.id = id;
  bouton.className = `tbtn${classe ? ` ${classe}` : ''}`;
  bouton.type = 'button';
  bouton.textContent = libelle;
  // Le lecteur d'ecran n'a rien a faire ici, et le focus clavier non plus : ces
  // boutons n'existent que la ou il n'y a pas de clavier.
  bouton.tabIndex = -1;
  bouton.setAttribute('aria-hidden', 'true');
  return bouton;
}

/* ---------- Etat des doigts ---------- */

/** Identifiant du doigt qui tient le manche, ou -1. */
let stickId = -1;
let stickBaseX = 0;
let stickBaseY = 0;

/** Identifiant du doigt qui fait tourner la tete, ou -1. */
let lookId = -1;
let lookX = 0;
let lookY = 0;
let lookStart = 0;
let lookTravel = 0;

/** Doigt -> bouton qu'il maintient. Un bouton relache par le mauvais doigt reste colle. */
const boutonsTenus = new Map<number, HTMLElement>();

/* ---------- Traduction en entrees du jeu ---------- */

/** Efface les touches simulees par le manche. Le clavier physique n'est pas concerne. */
function relacherManche(): void {
  inputKeys.KeyW = false;
  inputKeys.KeyS = false;
  inputKeys.KeyA = false;
  inputKeys.KeyD = false;
  inputKeys.ShiftLeft = false;
}

/**
 * Traduit la position du pouce en touches de deplacement.
 *
 * On ecrit dans `inputKeys` plutot que d'ajouter un vecteur analogique au
 * joueur : `updatePlayerMovement` normalise deja la somme des quatre
 * directions, gere le sprint, l'esquive et le balancement. Une seconde voie
 * d'entree aurait double toutes ces regles pour un gain que le pouce ne sait
 * de toute facon pas exprimer.
 */
function appliquerManche(dx: number, dy: number, base: HTMLElement, knob: HTMLElement): void {
  const distance = Math.sqrt(dx * dx + dy * dy);
  const bride = Math.min(distance, STICK_RADIUS);
  const nx = distance > 0 ? dx / distance : 0;
  const ny = distance > 0 ? dy / distance : 0;

  const sprint = distance >= STICK_RADIUS * SPRINT_AT;
  knob.style.transform = `translate(${nx * bride}px, ${ny * bride}px)`;
  base.classList.toggle('is-sprint', sprint);

  if (distance < STICK_RADIUS * DEADZONE) {
    relacherManche();
    return;
  }

  inputKeys.KeyW = ny < -OCTANT;
  inputKeys.KeyS = ny > OCTANT;
  inputKeys.KeyD = nx > OCTANT;
  inputKeys.KeyA = nx < -OCTANT;
  inputKeys.ShiftLeft = sprint;
}

/** Arme suivante possedee, en tournant. */
function armeSuivante(): void {
  for (let pas = 1; pas < WEAPONS.length; pas++) {
    const index = (player.currentWeapon + pas) % WEAPONS.length;
    if (player.weapons[index]) { switchWeapon(index); return; }
  }
}

/** Relache tout : doigts, touches simulees et gachette. */
function toutRelacher(base: HTMLElement, knob: HTMLElement): void {
  stickId = -1;
  lookId = -1;
  relacherManche();
  inputKeys.Space = false;
  input.mouseDown = false;
  base.classList.remove('is-live', 'is-sprint');
  knob.style.transform = '';
  for (const bouton of boutonsTenus.values()) bouton.classList.remove('is-down');
  boutonsTenus.clear();
}

/* ---------- Installation ---------- */

/**
 * Pose les commandes tactiles. A n'appeler que sur un appareil tactile : sur
 * ordinateur, ce calque volerait les clics du canvas et masquerait le HUD.
 */
export function installTouchControls(): void {
  document.body.classList.add('touch-device');

  const calque = document.createElement('div');
  calque.id = 'touch';

  const zoneRegard = document.createElement('div');
  zoneRegard.id = 'touch-look';

  const zoneManche = document.createElement('div');
  zoneManche.id = 'touch-move';
  const base = document.createElement('div');
  base.id = 'touch-stick';
  const knob = document.createElement('div');
  knob.id = 'touch-knob';
  base.append(knob);
  zoneManche.append(base);

  const pad = document.createElement('div');
  pad.id = 'touch-pad';
  const feu = creerBouton('touch-fire', 'TIR', 'tbtn--big');
  const usage = creerBouton('touch-use', 'OUVRIR');
  const esquive = creerBouton('touch-dash', 'ESQUIVE');
  pad.append(esquive, usage, feu);

  const coin = document.createElement('div');
  coin.id = 'touch-corner';
  const arme = creerBouton('touch-weapon', 'ARME', 'tbtn--small');
  const pause = creerBouton('touch-pause', 'II', 'tbtn--small');
  coin.append(arme, pause);

  // Le regard est pose en premier : il occupe toute la moitie droite, et tout
  // ce qui vient apres — les boutons — doit pouvoir le recouvrir.
  calque.append(zoneRegard, zoneManche, pad, coin);
  DOM.hud.append(calque);

  /* -- Le manche -- */

  zoneManche.addEventListener('touchstart', (event) => {
    if (game.state !== 'playing') return;
    event.preventDefault();
    if (stickId !== -1) return;
    const doigt = event.changedTouches[0];
    stickId = doigt.identifier;
    // Le manche nait sous le pouce. Un joystick fixe oblige a viser une cible
    // qu'on ne regarde pas : on regarde le jeu, pas ses commandes.
    stickBaseX = doigt.clientX;
    stickBaseY = doigt.clientY;
    base.style.left = `${stickBaseX}px`;
    base.style.top = `${stickBaseY}px`;
    base.classList.add('is-live');
    vibrer(10);
  }, { passive: false });

  /* -- Le regard -- */

  zoneRegard.addEventListener('touchstart', (event) => {
    if (game.state !== 'playing') return;
    event.preventDefault();
    if (lookId !== -1) return;
    const doigt = event.changedTouches[0];
    lookId = doigt.identifier;
    lookX = doigt.clientX;
    lookY = doigt.clientY;
    lookStart = Date.now();
    lookTravel = 0;
  }, { passive: false });

  /* -- Les boutons -- */

  /**
   * Un bouton tactile n'est pas un bouton de formulaire : il doit repondre a
   * l'appui, pas au relachement, et il ne doit jamais laisser le navigateur
   * synthetiser un clic — celui-ci arrive 300 ms plus tard et tire une
   * deuxieme fois.
   */
  function brancher(
    bouton: HTMLElement,
    surAppui: () => void,
    surRelache?: () => void,
  ): void {
    bouton.addEventListener('touchstart', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const doigt = event.changedTouches[0];
      boutonsTenus.set(doigt.identifier, bouton);
      bouton.classList.add('is-down');
      vibrer(12);
      surAppui();
    }, { passive: false });

    const fin = (event: TouchEvent): void => {
      for (const doigt of Array.from(event.changedTouches)) {
        if (boutonsTenus.get(doigt.identifier) !== bouton) continue;
        boutonsTenus.delete(doigt.identifier);
        bouton.classList.remove('is-down');
        surRelache?.();
      }
    };
    bouton.addEventListener('touchend', fin);
    bouton.addEventListener('touchcancel', fin);
  }

  brancher(feu, () => { input.mouseDown = true; }, () => { input.mouseDown = false; });
  brancher(usage, () => { if (game.state === 'playing') interactDoor(); });
  brancher(esquive, () => { inputKeys.Space = true; }, () => { inputKeys.Space = false; });
  brancher(arme, () => { if (game.state === 'playing') armeSuivante(); });
  brancher(pause, () => { pauseGame(); });

  /* -- Le suivi, au niveau de la fenetre -- */
  //
  // Un doigt qui commence sur la zone de regard doit continuer a tourner la
  // tete meme s'il glisse au-dessus d'un bouton ou hors de l'ecran. Suivre le
  // mouvement sur l'element d'origine perdrait le geste en cours de route.

  window.addEventListener('touchmove', (event) => {
    if (stickId === -1 && lookId === -1) return;
    for (const doigt of Array.from(event.changedTouches)) {
      if (doigt.identifier === stickId) {
        appliquerManche(doigt.clientX - stickBaseX, doigt.clientY - stickBaseY, base, knob);
      } else if (doigt.identifier === lookId) {
        const dx = doigt.clientX - lookX;
        const dy = doigt.clientY - lookY;
        lookX = doigt.clientX;
        lookY = doigt.clientY;
        lookTravel += Math.abs(dx) + Math.abs(dy);
        player.angle += dx * LOOK_SENS;
        player.pitch -= dy * LOOK_SENS_PITCH;
        player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch));
      }
    }
  }, { passive: false });

  const finDoigt = (event: TouchEvent): void => {
    for (const doigt of Array.from(event.changedTouches)) {
      if (doigt.identifier === stickId) {
        stickId = -1;
        relacherManche();
        base.classList.remove('is-live', 'is-sprint');
        knob.style.transform = '';
      } else if (doigt.identifier === lookId) {
        // Un contact bref et immobile dans la zone de regard est un tir. C'est
        // ce qui rend le schema jouable : le meme pouce vise et tire, sans
        // jamais quitter la moitie droite. Le bouton FIRE reste la pour le tir
        // soutenu, que ce geste ne sait pas rendre.
        const bref = Date.now() - lookStart < TAP_MS && lookTravel < TAP_PX;
        lookId = -1;
        if (bref && game.state === 'playing') {
          input.mouseDown = true;
          vibrer(12);
          // Relache a la frame suivante : `updateTrigger` lit la gachette une
          // fois par image, un appui pose et retire dans le meme tour de boucle
          // ne serait jamais vu.
          requestAnimationFrame(() => { if (!feu.classList.contains('is-down')) input.mouseDown = false; });
        }
      }
    }
  };
  window.addEventListener('touchend', finDoigt);
  window.addEventListener('touchcancel', finDoigt);

  // Une partie qui s'arrete en plein geste laisserait un doigt fantome : au
  // retour, le joueur repartirait en courant sans avoir rien touche.
  window.addEventListener('blur', () => toutRelacher(base, knob));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) toutRelacher(base, knob);
  });

  /* -- L'ecran d'echange d'arme -- */
  //
  // Il se tranche au clavier par [1] et [2]. Sans doigt sur ces touches, le
  // joueur reste bloque devant l'ecran : les deux cartes deviennent donc
  // elles-memes les boutons, et l'invite dit ce qu'il faut faire.

  const carteActuelle = document.getElementById('swap-current');
  const carteNouvelle = document.getElementById('swap-new');
  const invite = document.querySelector<HTMLElement>('.swap-hint');
  carteActuelle?.addEventListener('click', () => { if (game.state === 'swapping') closeWeaponSwap(false); });
  carteNouvelle?.addEventListener('click', () => { if (game.state === 'swapping') closeWeaponSwap(true); });
  if (invite) invite.textContent = 'TOUCHER UNE CARTE POUR CHOISIR';

  /* -- Les textes d'aide -- */
  //
  // Le menu et le briefing annoncent ZQSD, la souris et la touche E. Sur un
  // telephone ces trois-la n'existent pas : laisser l'ancienne aide, c'est
  // envoyer le joueur chercher un clavier.

  DOM.controlsInfo.innerHTML = [
    'POUCE GAUCHE — Se déplacer &nbsp;|&nbsp; POUCE DROIT — Regarder',
    'TAP À DROITE — Tir simple &nbsp;|&nbsp; TIR — Maintenir pour tirer',
    'OUVRIR — Portes &nbsp;|&nbsp; ESQUIVE — Esquiver &nbsp;|&nbsp; ARME — Changer',
    'II — Pause',
  ].join('<br>');
  const briefing = document.querySelector<HTMLElement>('.briefing-hint');
  if (briefing) briefing.textContent = 'TOUCHER OUVRIR POUR LES PORTES — POUSSER LE MANCHE À FOND POUR SPRINTER';
  // L'invite de porte annonce la touche E devant chaque porte fermee du
  // premier niveau : c'est la premiere chose que lit un joueur, et elle
  // designerait un clavier absent.
  DOM.interactHint.textContent = 'TOUCHER OUVRIR POUR ENTRER';
}
