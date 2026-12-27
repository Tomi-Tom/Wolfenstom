/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                         poche/panneau.ts   */
/*                                                                            */
/*   La feuille des reglages tactiles. Ouverte depuis la pause, elle laisse   */
/*   la vue libre au-dessus : on y glisse le doigt et la sensibilite se       */
/*   juge sur la vraie scene.                                                 */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { setReduceMotion, settings } from '../core/settings';
import { camera } from '../core/renderer';
import { player } from '../core/state';
import { viser } from './commandes';
import { redessiner } from './ecran';
import { ouvrirFeuille } from './feuille';
import { SENSIBILITE_MAX, SENSIBILITE_MIN } from './gestes';
import { garderReglages, reglages, vibrer } from './reglages';

const GESTES: [string, string][] = [
  ['Manche', 'Le pouce se pose n’importe où de son côté. Pousser pour marcher, au-delà de la bague pour courir.'],
  ['Coup de piston', 'Relâcher le manche et le repousser d’un coup sec : on esquive dans cette direction.'],
  ['Vue', 'Glisser pour regarder. Lentement on vise, d’un geste vif on se retourne.'],
  ['TIR', 'Garder le doigt appuyé et glisser : on vise sans cesser de tirer.'],
  ['Barillet', 'Toucher une arme pour la prendre. Le nombre indique ses munitions.'],
  ['OUVRIR', 'S’allume devant une porte. Un mur suspect peut aussi s’ouvrir.'],
];

/** Un interrupteur, avec son etat ecrit en toutes lettres. */
function interrupteur(libelle: string, lire: () => boolean, ecrire: (v: boolean) => void): HTMLElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'reg-ligne reg-bascule';
  el.setAttribute('role', 'switch');
  const texte = document.createElement('span');
  texte.textContent = libelle;
  const etat = document.createElement('b');
  el.append(texte, etat);
  const montrer = (): void => {
    el.setAttribute('aria-checked', String(lire()));
    etat.textContent = lire() ? 'OUI' : 'NON';
  };
  el.addEventListener('click', () => { ecrire(!lire()); montrer(); vibrer(10); });
  montrer();
  return el;
}

/** Interrupteur branche sur un reglage de poche. */
function reglage(libelle: string, cle: 'gaucher' | 'tapTire' | 'vibration'): HTMLElement {
  return interrupteur(libelle, () => reglages[cle], (v) => {
    reglages[cle] = v;
    garderReglages();
    if (cle === 'gaucher') accorderMain();
  });
}

/** Reflete la main choisie sur la page : le CSS retourne tout le pupitre. */
export function accorderMain(): void {
  document.documentElement.dataset.main = reglages.gaucher ? 'gauche' : 'droite';
}

function contenu(): HTMLElement {
  const racine = document.createElement('div');

  const ligne = document.createElement('label');
  ligne.className = 'reg-ligne reg-curseur';
  const titre = document.createElement('span');
  const valeur = document.createElement('b');
  titre.append('Sensibilité de la visée ', valeur);
  const curseur = document.createElement('input');
  curseur.type = 'range';
  curseur.min = String(SENSIBILITE_MIN);
  curseur.max = String(SENSIBILITE_MAX);
  curseur.step = '1';
  curseur.value = String(reglages.sensibilite);
  const montrer = (): void => { valeur.textContent = String(reglages.sensibilite); };
  curseur.addEventListener('input', () => {
    reglages.sensibilite = Number(curseur.value);
    garderReglages();
    montrer();
    vibrer(6);
  });
  montrer();
  ligne.append(titre, curseur);

  racine.append(
    ligne,
    reglage('Gaucher : manche à droite', 'gaucher'),
    reglage('Un tap dans la vue tire', 'tapTire'),
    reglage('Vibrations', 'vibration'),
    interrupteur('Mouvement réduit', () => settings.reduceMotion, setReduceMotion),
  );
  if (document.fullscreenEnabled) {
    racine.append(interrupteur('Plein écran', () => document.fullscreenElement !== null, (v) => {
      const demande = v ? document.documentElement.requestFullscreen() : document.exitFullscreen();
      void demande.catch(() => { /* refus du navigateur : on joue dans la page */ });
    }));
  }

  const gestes = document.createElement('dl');
  gestes.className = 'reg-gestes';
  for (const [nom, sens] of GESTES) {
    const dt = document.createElement('dt');
    dt.textContent = nom;
    const dd = document.createElement('dd');
    dd.textContent = sens;
    gestes.append(dt, dd);
  }
  racine.append(gestes);
  return racine;
}

/**
 * Ouvre les reglages. `essai` branche la vue du dessus sur la visee : la tete
 * tourne pour de faux et revient ou elle etait en refermant.
 */
export function ouvrirReglages(essai: boolean): void {
  if (!essai) { ouvrirFeuille('Réglages', contenu()); return; }

  const tete = { angle: player.angle, pitch: player.pitch };
  const poser = (angle: number, pitch: number): void => {
    camera.rotation.set(pitch, -angle, 0, 'YXZ');
    redessiner();
  };
  document.body.classList.add('essai-visee');
  ouvrirFeuille('Réglages', contenu(), {
    translucide: true,
    surFermeture: () => {
      document.body.classList.remove('essai-visee');
      poser(player.angle, player.pitch);
    },
  });

  const banc = document.createElement('div');
  banc.className = 'reg-banc';
  banc.innerHTML = '<span>Glisser ici pour essayer</span>';
  document.querySelector('.feuille-fond')?.prepend(banc);
  let id = -1;
  let x = 0;
  let y = 0;
  let t = 0;
  banc.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (id !== -1) return;
    const c = e.changedTouches[0];
    id = c.identifier; x = c.clientX; y = c.clientY; t = e.timeStamp;
    banc.classList.add('est-touche');
  }, { passive: false });
  banc.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const c of Array.from(e.changedTouches)) {
      if (c.identifier !== id) continue;
      viser(tete, c.clientX - x, c.clientY - y, e.timeStamp - t);
      x = c.clientX; y = c.clientY; t = e.timeStamp;
      poser(tete.angle, tete.pitch);
    }
  }, { passive: false });
  const fin = (): void => { id = -1; };
  banc.addEventListener('touchend', fin);
  banc.addEventListener('touchcancel', fin);
}
