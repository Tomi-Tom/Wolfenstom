/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       poche/commandes.ts   */
/*                                                                            */
/*   Les deux pouces en jeu. Le gauche tient un manche qui nait sous lui,     */
/*   le droit vise partout et tire en visant ; barillet, porte et esquive     */
/*   restent a portee sans lever la main.                                     */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG, WEAPONS } from '../config/constants';
import { DOM } from '../core/dom';
import { game, input, inputKeys, player } from '../core/state';
import { MAX_PITCH } from '../game/input';
import { pauseGame } from '../game/flow';
import { interactDoor, porteAPortee } from '../gameplay/doors';
import { switchWeapon } from '../weapons/viewmodel';
import { CoupDePiston, lireManche, tourner } from './gestes';
import { ARMES_ICONES, ICONES } from './icones';
import { reglages, vibrer } from './reglages';

/** Un contact plus court et plus immobile que ca est un tap. */
const TAP_MS = 220;
const TAP_PX = 10;
/** Un pouce qui appuie roule de quelques pixels : ils ne visent pas. */
const JEU_TIR = 6;
/** Duree d'une pression simulee : la boucle lit la gachette une fois par image. */
const IMPULSION = 2;

interface Doigt {
  role: 'manche' | 'regard' | 'tir' | 'bouton';
  x: number;
  y: number;
  t: number;
  poseA: number;
  trajet: number;
  relacher?: () => void;
}

const doigts = new Map<number, Doigt>();
const piston = new CoupDePiston();

let baseX = 0;
let baseY = 0;
let impulsionTir = 0;
let impulsionEsquive = 0;
let reculForce = false;

let bague: HTMLElement;
let pommeau: HTMLElement;
let tir: HTMLElement;
let porte: HTMLElement;
let esquive: HTMLElement;
let chambres: HTMLElement[] = [];

/* ---------- Regard ---------- */

/** Tourne la tete d'apres un deplacement du doigt. */
export function viser(cible: { angle: number; pitch: number }, dx: number, dy: number, dt: number): void {
  const { lacet, tangage } = tourner(dx, dy, dt, reglages.sensibilite);
  cible.angle += lacet;
  cible.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, cible.pitch + tangage));
}

/* ---------- Manche ---------- */

function tenirManche(x: number, y: number, t: number): void {
  const avaitSprint = Boolean(inputKeys.ShiftLeft);
  const distance = Math.hypot(x - baseX, y - baseY);
  const lu = lireManche(baseX, baseY, x, y);
  baseX = lu.baseX;
  baseY = lu.baseY;
  input.mancheAvant = lu.avant;
  input.mancheDroite = lu.droite;
  inputKeys.ShiftLeft = lu.sprint;
  if (lu.sprint && !avaitSprint) vibrer(8);
  if (piston.pousser(distance, t)) {
    impulsionEsquive = IMPULSION;
    if (player.dashCooldown <= 0 && player.stamina >= CFG.DASH_STAMINA_COST) vibrer([14, 30, 10]);
  }
  bague.style.transform = `translate(${baseX}px, ${baseY}px)`;
  bague.classList.toggle('est-sprint', lu.sprint);
  pommeau.style.transform = `translate(${lu.pommeauX}px, ${lu.pommeauY}px)`;
}

function lacherManche(): void {
  input.mancheAvant = 0;
  input.mancheDroite = 0;
  inputKeys.ShiftLeft = false;
  bague.classList.remove('est-tenu', 'est-sprint');
  bague.style.transform = '';
  pommeau.style.transform = '';
}

/** Relache tout : a chaque frontiere d'etat, aucun doigt ne doit survivre. */
export function toutRelacher(): void {
  if (!bague) return;
  doigts.forEach((d) => d.relacher?.());
  doigts.clear();
  impulsionTir = 0;
  impulsionEsquive = 0;
  reculForce = false;
  inputKeys.Space = false;
  input.mouseDown = false;
  lacherManche();
}

/* ---------- Actions ---------- */

function esquiver(): void {
  impulsionEsquive = IMPULSION;
  // A l'arret, le jeu n'esquive nulle part. Un pas en arriere est ce que
  // cherche un pouce qui presse le bouton sans tenir le manche.
  if (input.mancheAvant === 0 && input.mancheDroite === 0) {
    input.mancheAvant = -1;
    reculForce = true;
  }
}

function prendreArme(index: number): void {
  if (!player.weapons[index]) return;
  switchWeapon(index);
}

const ACTIONS: Record<string, () => void> = {
  porte: () => interactDoor(),
  esquive: esquiver,
  pause: () => pauseGame(),
  arme0: () => prendreArme(0),
  arme1: () => prendreArme(1),
  arme2: () => prendreArme(2),
};

/* ---------- Construction ---------- */

function bouton(cmd: string, classe: string, libelle: string, html: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.dataset.cmd = cmd;
  el.className = classe;
  el.setAttribute('aria-label', libelle);
  el.innerHTML = html;
  // Un lecteur d'ecran ou un clavier branche passent par le clic ; le doigt,
  // lui, agit a l'appui et son clic est supprime par `preventDefault`.
  el.addEventListener('click', () => {
    if (game.state !== 'playing') return;
    if (cmd === 'tir') impulsionTir = IMPULSION;
    else ACTIONS[cmd]?.();
  });
  return el;
}

function construire(): HTMLElement {
  const calque = document.createElement('div');
  calque.id = 'pouces';

  const compteurs = document.createElement('div');
  compteurs.className = 'po-compteurs';
  compteurs.append(DOM.level, DOM.score, DOM.timer);
  DOM.combo.classList.add('po-chaine');

  const pupitre = document.createElement('div');
  pupitre.id = 'pupitre';
  const vie = document.createElement('div');
  vie.className = 'po-vie';
  vie.append(document.getElementById('hud-health-bar')!, DOM.keys);

  const barillet = document.createElement('div');
  barillet.className = 'po-barillet';
  chambres = WEAPONS.map((arme, i) => {
    const el = bouton(`arme${i}`, 'po-chambre', arme.name, `${ARMES_ICONES[i]}<b></b>`);
    barillet.append(el);
    return el;
  });

  const zoneManche = document.createElement('div');
  zoneManche.className = 'po-manche';
  zoneManche.innerHTML = '<i class="po-repos"></i>';
  bague = document.createElement('div');
  bague.className = 'po-bague';
  pommeau = document.createElement('i');
  pommeau.className = 'po-pommeau';
  bague.append(pommeau);

  const actions = document.createElement('div');
  actions.className = 'po-actions';
  esquive = bouton('esquive', 'po-bouton po-esquive', 'Esquiver', `${ICONES.esquive}<span>ESQUIVE</span>`);
  porte = bouton('porte', 'po-bouton po-porte', 'Ouvrir la porte', `${ICONES.porte}<span>OUVRIR</span>`);
  tir = bouton('tir', 'po-tir', 'Tirer', `${ICONES.viseur}<span>TIR</span>`);
  actions.append(esquive, porte, tir);

  pupitre.append(vie, barillet, zoneManche, actions);
  const pause = bouton('pause', 'po-pause', 'Pause', ICONES.pause);
  DOM.weaponName.classList.add('po-nom-arme');
  calque.append(compteurs, DOM.combo, DOM.weaponName, pupitre, bague, pause);
  return calque;
}

/** Vrai si ce point appartient au pouce du manche. */
function coteManche(x: number): boolean {
  const gauche = x < window.innerWidth * 0.48;
  return reglages.gaucher ? x > window.innerWidth * 0.52 : gauche;
}

export function installerCommandes(): void {
  const calque = construire();
  DOM.hud.append(calque);

  calque.addEventListener('touchstart', (event) => {
    if (game.state !== 'playing') return;
    event.preventDefault();
    const t = event.timeStamp;
    for (const contact of Array.from(event.changedTouches)) {
      const { clientX: x, clientY: y, identifier: id } = contact;
      const doigt: Doigt = { role: 'regard', x, y, t, poseA: t, trajet: 0 };
      const cible = (contact.target as Element).closest<HTMLElement>('[data-cmd]');
      const cmd = cible?.dataset.cmd;
      if (cible && cmd) {
        cible.classList.add('est-presse');
        doigt.role = cmd === 'tir' ? 'tir' : 'bouton';
        doigt.relacher = () => cible.classList.remove('est-presse');
        doigts.set(id, doigt);
        if (cmd === 'tir') input.mouseDown = true;
        else { vibrer(10); ACTIONS[cmd]?.(); }
      } else if (coteManche(x) && ![...doigts.values()].some((d) => d.role === 'manche')) {
        doigt.role = 'manche';
        doigts.set(id, doigt);
        baseX = x;
        baseY = y;
        piston.poser(t);
        bague.classList.add('est-tenu');
        tenirManche(x, y, t);
      } else {
        doigts.set(id, doigt);
      }
    }
  }, { passive: false });

  calque.addEventListener('touchmove', (event) => {
    event.preventDefault();
    const t = event.timeStamp;
    for (const contact of Array.from(event.changedTouches)) {
      const doigt = doigts.get(contact.identifier);
      if (!doigt || doigt.role === 'bouton') continue;
      const { clientX: x, clientY: y } = contact;
      if (doigt.role === 'manche') { tenirManche(x, y, t); continue; }
      const dx = x - doigt.x;
      const dy = y - doigt.y;
      const avant = doigt.trajet;
      doigt.trajet += Math.hypot(dx, dy);
      if (doigt.role === 'regard' || avant >= JEU_TIR) viserEnJeu(dx, dy, t - doigt.t);
      doigt.x = x;
      doigt.y = y;
      doigt.t = t;
    }
  }, { passive: false });

  const fin = (event: TouchEvent): void => {
    for (const contact of Array.from(event.changedTouches)) {
      const doigt = doigts.get(contact.identifier);
      if (!doigt) continue;
      doigts.delete(contact.identifier);
      doigt.relacher?.();
      if (doigt.role === 'tir') input.mouseDown = false;
      if (doigt.role === 'manche') { piston.lever(event.timeStamp); lacherManche(); }
      if (doigt.role === 'regard' && reglages.tapTire && event.type === 'touchend'
        && event.timeStamp - doigt.poseA < TAP_MS && doigt.trajet < TAP_PX) {
        impulsionTir = IMPULSION;
      }
    }
  };
  calque.addEventListener('touchend', fin);
  calque.addEventListener('touchcancel', fin);
}

function viserEnJeu(dx: number, dy: number, dt: number): void {
  if (game.state === 'playing') viser(player, dx, dy, dt);
}

/* ---------- A chaque image ---------- */

const vu = {
  munitions: [-1, -1, -1], possede: [false, false, false], arme: -1, vide: false,
  porte: '', endurance: -1, recharge: -1, vie: 0, cadence: 0,
};

/** Force la relecture complete, au debut d'une partie ou d'un etage. */
export function oublierVu(): void {
  vu.munitions.fill(-1);
  vu.possede.fill(false);
  chambres.forEach((c) => c.classList.remove('est-pourvue'));
  vu.arme = -1;
  vu.porte = '';
  vu.vie = player.health;
}

/** Entretient les impulsions et les temoins. N'ecrit que ce qui a change. */
export function entretenirCommandes(): void {
  const tirTenu = [...doigts.values()].some((d) => d.role === 'tir');
  if (impulsionTir > 0) { input.mouseDown = true; impulsionTir--; }
  else if (!tirTenu) input.mouseDown = false;

  if (impulsionEsquive > 0) { inputKeys.Space = true; impulsionEsquive--; }
  else {
    inputKeys.Space = false;
    if (reculForce) {
      reculForce = false;
      if (![...doigts.values()].some((d) => d.role === 'manche')) input.mancheAvant = 0;
    }
  }

  if (player.ammo[player.currentWeapon] < vu.munitions[player.currentWeapon]
    && vu.arme === player.currentWeapon) vibrer(6);
  chambres.forEach((el, i) => {
    if (vu.possede[i] !== player.weapons[i]) {
      vu.possede[i] = player.weapons[i];
      el.classList.toggle('est-pourvue', player.weapons[i]);
    }
    if (vu.munitions[i] !== player.ammo[i]) {
      vu.munitions[i] = player.ammo[i];
      el.lastElementChild!.textContent = String(player.ammo[i]);
      el.classList.toggle('est-vide', player.ammo[i] <= 0);
    }
  });
  if (vu.arme !== player.currentWeapon) {
    chambres.forEach((el, i) => {
      el.classList.toggle('est-en-main', i === player.currentWeapon);
      el.setAttribute('aria-pressed', String(i === player.currentWeapon));
    });
    // Le nom de l'arme ne se lit qu'au moment ou l'on en change.
    DOM.weaponName.classList.remove('est-montre');
    void DOM.weaponName.offsetWidth;
    DOM.weaponName.classList.add('est-montre');
    vu.arme = player.currentWeapon;
  }
  const vide = player.ammo[player.currentWeapon] <= 0;
  if (vide !== vu.vide) {
    vu.vide = vide;
    tir.classList.toggle('est-vide', vide);
    tir.lastElementChild!.textContent = vide ? 'VIDE' : 'TIR';
  }

  if (player.health < vu.vie) vibrer(28);
  vu.vie = player.health;

  // Les jauges et la porte n'ont pas besoin de soixante lectures par seconde.
  if (++vu.cadence % 4 !== 0) return;
  const pres = porteAPortee();
  if (pres !== vu.porte) {
    vu.porte = pres;
    porte.classList.toggle('est-proche', pres !== 'aucune');
    porte.classList.toggle('est-verrou', pres === 'verrouillee');
    porte.innerHTML = pres === 'verrouillee'
      ? `${ICONES.cle}<span>SANS CLÉ</span>` : `${ICONES.porte}<span>OUVRIR</span>`;
    if (pres === 'libre') vibrer(8);
  }
  const endurance = Math.round((player.stamina / (CFG.STAMINA_MAX * game.staminaMult)) * 50) * 2;
  if (endurance !== vu.endurance) {
    vu.endurance = endurance;
    document.documentElement.style.setProperty('--endurance', `${endurance}%`);
  }
  const attente = CFG.DASH_COOLDOWN * game.dashCdMult;
  const recharge = player.stamina < CFG.DASH_STAMINA_COST ? 0
    : Math.round((1 - Math.min(1, player.dashCooldown / attente)) * 20) * 5;
  if (recharge !== vu.recharge) {
    vu.recharge = recharge;
    esquive.style.setProperty('--recharge', `${recharge}%`);
    esquive.classList.toggle('est-prete', recharge >= 100);
  }
}

