/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                      poche/poche.test.ts   */
/*                                                                            */
/*   La composition telephone montee sur la vraie page : l'accueil,           */
/*   l'entree en jeu, les commandes et les garde-fous.                        */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installDomFixture } from '../test/domFixture';

/** Laisse passer quelques images : c'est la boucle de poche qui voit les etats. */
const images = (ms = 60): Promise<void> => new Promise((r) => { setTimeout(r, ms); });

function toucher(cible: Element, type: string, id: number, x: number, y: number): void {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const contact = { identifier: id, clientX: x, clientY: y, target: cible };
  Object.assign(event, { changedTouches: [contact], touches: [contact] });
  cible.dispatchEvent(event);
}

async function monter() {
  const { installMenuEvents } = await import('../game/menuEvents');
  const { installerPoche } = await import('./index');
  const etat = await import('../core/state');
  installMenuEvents();
  installerPoche();
  await images();
  return etat;
}

describe('src/poche', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    document.documentElement.removeAttribute('data-etat');
    installDomFixture();
  });
  afterEach(async () => {
    const { game } = await import('../core/state');
    game.state = 'menu';
  });

  it('montre la prise en main une fois, puis entre directement en jeu', async () => {
    const { game } = await monter();
    document.querySelector<HTMLElement>('.acc-principal')!.click();
    expect(game.state).toBe('briefing');
    document.getElementById('btn-briefing-start')!.click();
    expect(game.state).toBe('playing');
    game.state = 'menu';
    await images();
    document.querySelector<HTMLElement>('.acc-principal')!.click();
    expect(game.state).toBe('playing');
  });

  it('garde sous le pouce les trois armes et leurs munitions', async () => {
    const { game, player } = await monter();
    const { startGame, deployFromBriefing } = await import('../game/flow');
    startGame(1);
    deployFromBriefing();
    player.weapons[2] = true;
    player.ammo[2] = 4;
    await images();
    const chambres = document.querySelectorAll<HTMLElement>('.po-chambre');
    expect(chambres).toHaveLength(3);
    expect(chambres[2].textContent).toBe('4');
    chambres[1].click();
    expect(player.currentWeapon).toBe(0);
    chambres[2].click();
    expect(player.currentWeapon).toBe(2);
    expect(game.state).toBe('playing');
  });

  it('TIR tire et vise du meme doigt, et la pause relache tout', async () => {
    const { input, player } = await monter();
    const { startGame, deployFromBriefing, pauseGame } = await import('../game/flow');
    startGame(1);
    deployFromBriefing();
    await images();
    const tir = document.querySelector('.po-tir')!;
    const angle = player.angle;
    toucher(tir, 'touchstart', 3, 300, 600);
    expect(input.mouseDown).toBe(true);
    for (let x = 300; x > 240; x -= 10) toucher(tir, 'touchmove', 3, x, 600);
    expect(player.angle).toBeLessThan(angle);
    pauseGame();
    await images();
    expect(input.mouseDown).toBe(false);
  });

  it('ne laisse pas un pouce qui tire choisir l\'amelioration a sa place', async () => {
    await monter();
    const { startGame, deployFromBriefing } = await import('../game/flow');
    const { levelComplete } = await import('../gameplay/transitions');
    startGame(1);
    deployFromBriefing();
    await images();
    levelComplete();
    await images();
    expect(document.documentElement.dataset.garde).toBe('');
    await images(650);
    expect(document.documentElement.dataset.garde).toBeUndefined();
  });

  it('n\'abandonne la descente qu\'apres une seconde pression', async () => {
    const { game } = await monter();
    const { startGame, deployFromBriefing, pauseGame } = await import('../game/flow');
    startGame(1);
    deployFromBriefing();
    await images();
    pauseGame();
    const abandon = document.querySelector<HTMLElement>('#pause-screen .p-bouton--discret')!;
    abandon.click();
    expect(game.state).toBe('paused');
    abandon.click();
    expect(game.state).toBe('menu');
  });
});
