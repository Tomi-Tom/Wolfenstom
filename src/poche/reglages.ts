/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        poche/reglages.ts   */
/*                                                                            */
/*   Ce que le joueur regle sur son telephone : sensibilite, main, tir au     */
/*   tap, vibration. Memorise a part des reglages du jeu, qui valent          */
/*   partout.                                                                 */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { settings } from '../core/settings';
import { SENSIBILITE_DEFAUT, SENSIBILITE_MAX, SENSIBILITE_MIN } from './gestes';

const CLE = 'wolfenstom3d.poche';

export const reglages = {
  sensibilite: SENSIBILITE_DEFAUT,
  /** Manche a droite et gachette a gauche. */
  gaucher: false,
  /** Un tap bref dans la vue tire. */
  tapTire: true,
  vibration: true,
  /** La prise en main a deja ete montree. */
  initie: false,
};

/** Relit les reglages ; toute valeur illisible laisse le defaut en place. */
export function chargerReglages(): void {
  try {
    const lu = JSON.parse(localStorage.getItem(CLE) ?? '{}') as Record<string, unknown>;
    const s = Number(lu.sensibilite);
    if (Number.isInteger(s) && s >= SENSIBILITE_MIN && s <= SENSIBILITE_MAX) reglages.sensibilite = s;
    for (const cle of ['gaucher', 'tapTire', 'vibration', 'initie'] as const) {
      if (typeof lu[cle] === 'boolean') reglages[cle] = lu[cle];
    }
  } catch {
    // Stockage absent ou corrompu : on joue avec les defauts.
  }
}

export function garderReglages(): void {
  try { localStorage.setItem(CLE, JSON.stringify(reglages)); } catch { /* stockage indisponible */ }
}

/**
 * Une secousse breve sous le doigt. Jamais le seul porteur d'une information :
 * iPhone ne vibre pas, et le mouvement reduit la coupe.
 */
export function vibrer(motif: number | number[]): void {
  if (!reglages.vibration || settings.reduceMotion) return;
  try { navigator.vibrate?.(motif); } catch { /* page sans focus */ }
}
