/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                arcade/lienArcade.test.ts   */
/*                                                                            */
/*   Le lien de retour est le seul element de l'interface que quatre ecrans   */
/*   portent en meme temps : une adresse fausse casse la collection sans      */
/*   casser le jeu, donc rien ne le signalerait a l'usage.                    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { describe, expect, it } from 'vitest';
import { ARCADE_ID, FICHE, lienArcadeHtml, poserLiensArcade } from './lienArcade';

describe('le lien de retour a l\'arcade', () => {
  it('pointe sur la cartouche du jeu, pas sur la racine du rack', () => {
    expect(ARCADE_ID).toBe('TBP-002');
    expect(FICHE.title).toBe('WOLFENSTOM 3D');
    expect(lienArcadeHtml()).toContain('href="https://arcade.tombp.fr/#TBP-002"');
  });

  it('porte le losange et le mot, dans les classes du paquet', () => {
    document.body.innerHTML = lienArcadeHtml();
    const lien = document.querySelector('a.arcade-lien');
    expect(lien).not.toBeNull();
    expect(lien?.querySelector('.arcade-lien-losange')).not.toBeNull();
    expect(lien?.querySelector('.arcade-lien-mot')?.textContent).toBe('ARCADE');
  });

  it('recale un lien ecrit en dur sur le catalogue', () => {
    document.body.innerHTML = '<a data-arcade-lien href="https://arcade.tombp.fr">ARCADE</a>';
    poserLiensArcade();
    const lien = document.querySelector<HTMLAnchorElement>('a[data-arcade-lien]');
    expect(lien?.getAttribute('href')).toBe('https://arcade.tombp.fr/#TBP-002');
    expect(lien?.title).toContain('WOLFENSTOM 3D');
  });
});
