/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        game/flow.test.ts   */
/*                                                                            */
/*   Aucun ecran ni bandeau ne survit a une transition : mort, fin de niveau. */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installDomFixture } from '../test/domFixture';

describe('game/flow.ts : rien ne survit a une transition', () => {
  beforeEach(() => {
    vi.resetModules();
    installDomFixture();
  });

  it('efface le bandeau de message a la mort du joueur', async () => {
    const { DOM } = await import('../core/dom');
    const { showMessage } = await import('../ui/messages');
    const { startGame, deployFromBriefing } = await import('./flow');
    const { playerDeath } = await import('../gameplay/player');

    startGame(1);
    deployFromBriefing();
    showMessage('VISÉE SOURIS INDISPONIBLE');
    expect(DOM.messageDisplay.style.opacity).toBe('1');

    playerDeath();

    expect(DOM.messageDisplay.style.opacity).toBe('0');
  });

  it('efface le bandeau de message a la fin d\'un niveau', async () => {
    const { DOM } = await import('../core/dom');
    const { showMessage } = await import('../ui/messages');
    const { startGame, deployFromBriefing } = await import('./flow');
    const { levelComplete } = await import('../gameplay/transitions');

    startGame(1);
    deployFromBriefing();
    showMessage('CLÉ DE LAITON ACQUISE');
    expect(DOM.messageDisplay.style.opacity).toBe('1');

    levelComplete();

    expect(DOM.messageDisplay.style.opacity).toBe('0');
  });
});
