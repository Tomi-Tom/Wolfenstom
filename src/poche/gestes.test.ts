/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                     poche/gestes.test.ts   */
/*                                                                            */
/*   Le ressenti des pouces, fige en chiffres : manche, regard, coup de       */
/*   piston et choix de la finesse d'image.                                   */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { describe, expect, it } from 'vitest';
import { CoupDePiston, Finesse, RAYON, gainRegard, lireManche, tourner } from './gestes';

describe('le manche', () => {
  it('ne bouge pas dans la zone morte', () => {
    const lu = lireManche(100, 100, 104, 97);
    expect([lu.avant, lu.droite, lu.sprint]).toEqual([0, 0, false]);
  });

  it('donne une direction de longueur 1, jamais une vitesse', () => {
    for (const [x, y] of [[120, 80], [100, 60], [150, 130]]) {
      const lu = lireManche(100, 100, x, y);
      expect(Math.hypot(lu.avant, lu.droite)).toBeCloseTo(1);
    }
  });

  it('ne sprinte qu\'au-dela de la bague', () => {
    expect(lireManche(0, 0, 0, -RAYON).sprint).toBe(false);
    expect(lireManche(0, 0, 0, -RAYON * 1.4).sprint).toBe(true);
  });

  it('tire sa base derriere un pouce parti loin, pour que le demi-tour soit court', () => {
    const lu = lireManche(0, 0, 0, -200);
    expect(lu.baseY).toBeLessThan(-100);
    expect(lireManche(lu.baseX, lu.baseY, 0, lu.baseY + 20).avant).toBeLessThan(0);
  });
});

describe('le regard', () => {
  it('tourne plus par pixel quand le geste est vif', () => {
    expect(gainRegard(2)).toBeGreaterThan(gainRegard(0.1) * 2);
  });

  it('suit la sensibilite choisie, et monte quand le doigt monte', () => {
    expect(tourner(10, 0, 16, 8).lacet).toBeGreaterThan(tourner(10, 0, 16, 5).lacet);
    expect(tourner(0, -10, 16, 5).tangage).toBeGreaterThan(0);
  });
});

describe('le coup de piston', () => {
  /** Pousse, releve, puis repousse : les instants sont ceux des contacts. */
  function deuxCoups(attente: number, frappe: number): boolean {
    const p = new CoupDePiston();
    p.poser(0);
    p.pousser(RAYON, 100);
    p.lever(300);
    p.poser(300 + attente);
    return p.pousser(RAYON, 300 + attente + frappe);
  }

  it('part sur un second coup sec', () => {
    expect(deuxCoups(120, 60)).toBe(true);
  });

  it('ignore un pouce qu\'on recentre tranquillement ou qui revient tard', () => {
    expect(deuxCoups(120, 300)).toBe(false);
    expect(deuxCoups(600, 60)).toBe(false);
  });

  it('ne part ni au premier coup, ni deux fois sur le meme', () => {
    const p = new CoupDePiston();
    p.poser(0);
    expect(p.pousser(RAYON, 40)).toBe(false);
    p.lever(100);
    p.poser(200);
    expect(p.pousser(RAYON, 240)).toBe(true);
    expect(p.pousser(RAYON, 250)).toBe(false);
  });

  it('ne compte pas un simple contact comme premier coup', () => {
    const p = new CoupDePiston();
    p.poser(0);
    p.pousser(4, 20);
    p.lever(60);
    p.poser(120);
    expect(p.pousser(RAYON, 160)).toBe(false);
  });
});

describe('la finesse d\'image', () => {
  const nourrir = (f: Finesse, ms: number, n = 40): boolean => {
    let change = false;
    for (let i = 0; i < n; i++) change = f.noter(ms) || change;
    return change;
  };

  it('ne touche a rien quand le telephone suit', () => {
    const f = new Finesse(3);
    expect(nourrir(f, 16.7, 400)).toBe(false);
    expect(f.densite).toBe(1.6);
  });

  it('allege tant que cela fait gagner des images', () => {
    const f = new Finesse(3);
    nourrir(f, 40);
    nourrir(f, 30);
    nourrir(f, 22);
    expect(f.densite).toBeLessThan(1.3);
  });

  it('revient d\'un cran quand alleger ne change rien', () => {
    const f = new Finesse(3);
    nourrir(f, 40);
    expect(f.densite).toBe(1.3);
    nourrir(f, 40);
    expect(f.densite).toBe(1.6);
    expect(nourrir(f, 40, 200)).toBe(false);
  });

  it('ne depasse jamais la densite de l\'ecran', () => {
    expect(new Finesse(1).densite).toBeLessThanOrEqual(1);
  });
});
