/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                arcade/boutonSon.test.ts    */
/*                                                                            */
/*   Le bouton de son est partage avec le hub et les dix autres jeux par une  */
/*   seule cle de stockage : une faute de nom ou de format ne casse rien ici  */
/*   et casse tout ailleurs, donc rien ne la signalerait a l'usage.           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { beforeEach, describe, expect, it } from 'vitest';
import { poserBoutonsSon } from './boutonSon';
import { CLE_VOLUME, lireVolume, reglerVolume } from './volume';

function monter(): { boite: HTMLElement; bouton: HTMLButtonElement } {
  document.body.innerHTML = '<div data-arcade-son></div>';
  poserBoutonsSon();
  const boite = document.querySelector<HTMLElement>('.arcade-son');
  const bouton = document.querySelector<HTMLButtonElement>('.arcade-son-bouton');
  if (!boite || !bouton) throw new Error('bouton de son absent');
  return { boite, bouton };
}

describe('le bouton de son partage', () => {
  beforeEach(() => {
    localStorage.clear();
    reglerVolume(0.35);
  });

  it('ecrit sous la cle de la collection, et nulle part ailleurs', () => {
    const { bouton } = monter();
    bouton.click();
    expect(localStorage.getItem(CLE_VOLUME)).toBe('0.000');
    expect(lireVolume()).toBe(0);
  });

  it("retablit le volume qu'on avait, pas une valeur par defaut", () => {
    reglerVolume(0.9);
    const { bouton } = monter();
    bouton.click();
    expect(lireVolume()).toBe(0);
    bouton.click();
    expect(lireVolume()).toBeCloseTo(0.9, 3);
  });

  it("montre l'etat coupe sur l'egaliseur, et l'annonce aux lecteurs d'ecran", () => {
    const { boite, bouton } = monter();
    expect(boite.querySelectorAll('.arcade-son-eq i')).toHaveLength(4);
    expect(boite.classList.contains('est-coupe')).toBe(false);
    bouton.click();
    expect(boite.classList.contains('est-coupe')).toBe(true);
    expect(bouton.getAttribute('aria-pressed')).toBe('true');
    expect(bouton.getAttribute('aria-label')).toBe('Reactiver le son');
  });

  it("garde les deux boutons du jeu d'accord entre eux", () => {
    document.body.innerHTML = '<div data-arcade-son></div><div data-arcade-son></div>';
    poserBoutonsSon();
    const boites = document.querySelectorAll<HTMLElement>('.arcade-son');
    expect(boites).toHaveLength(2);
    boites[0].querySelector('button')?.click();
    expect(boites[1].classList.contains('est-coupe')).toBe(true);
  });
});
