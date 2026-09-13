/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          ui/hud.test.ts   */
/*                                                                            */
/*   La traduction etat -> affichage du HUD : niveau, vie, munitions.         */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installDomFixture } from '../test/domFixture';

describe('updateHUD : la traduction etat -> affichage', () => {
  beforeEach(() => {
    vi.resetModules();
    installDomFixture();
  });

  it('affiche le niveau avec son denominateur sur 30', async () => {
    const { DOM } = await import('../core/dom');
    const { game } = await import('../core/state');
    const { updateHUD } = await import('./hud');

    game.level = 3; // niveau 4 affiche (indice 0-based)
    updateHUD();

    expect(DOM.level.textContent).toBe('NIV 4/30');
  });

  it('affiche la vie arrondie au-dessus et la largeur de la barre en dessous', async () => {
    const { DOM } = await import('../core/dom');
    const { player } = await import('../core/state');
    const { updateHUD } = await import('./hud');

    player.health = 42.7;
    updateHUD();

    expect(DOM.healthText.textContent).toBe('43');
    expect(DOM.healthFill.style.width).toBe('42.7%');
  });

  it('affiche les munitions courantes et maximales de l\'arme active', async () => {
    const { DOM } = await import('../core/dom');
    const { player } = await import('../core/state');
    const { WEAPONS } = await import('../config/constants');
    const { updateHUD } = await import('./hud');

    player.currentWeapon = 0;
    player.ammo[0] = 7;
    updateHUD();

    expect(DOM.ammoCurrent.textContent).toBe('7');
    expect(DOM.ammoMax.textContent).toBe(String(WEAPONS[0].ammoMax));
  });
});
