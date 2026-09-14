#!/usr/bin/env node
/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                  scripts/audit-mobile.mjs  */
/*                                                                            */
/*   Audit mobile, mesure au navigateur : cibles tactiles sous 44 px et       */
/*   debordement horizontal, aux trois tailles de la grammaire de la maison.  */
/*                                                                            */
/*   L'etat est seme avant de mesurer : l'accueil ne dit rien des defauts du  */
/*   jeu, et les vrais ecrans a risque (briefing, HUD, pause, mort) ne        */
/*   s'atteignent qu'en jouant. Chaque scene est donc jouee, pas ouverte.     */
/*                                                                            */
/*   Usage: node scripts/audit-mobile.mjs                                     */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { chromium } from 'playwright';
import { createServer } from 'vite';

const PORT = 4318;

/** Les trois tailles de docs/mobile.md. */
const SIZES = [
  { width: 390, height: 844 },
  { width: 360, height: 800 },
  { width: 820, height: 1180 },
];

/** Hauteur minimale d'une cible tactile, en pixels CSS. */
const MIN_TARGET = 44;

/**
 * Les scenes mesurees, dans l'ordre ou on les traverse. Chacune sait comment
 * y arriver depuis la precedente ; aucune ne se contente d'afficher un ecran
 * cache, sans quoi on mesurerait une mise en page qui n'existe pas.
 *
 * `attendu` est le garde-fou : l'ecran nomme doit etre visible une fois la
 * scene atteinte. Sans lui, un `startGame` qui echouerait en silence laisserait
 * l'accueil a l'ecran et l'audit annoncerait six scenes propres en n'en ayant
 * mesure qu'une.
 */
const SCENES = [
  { nom: 'accueil', attendu: '#splash-screen', atteindre: async () => {} },
  {
    nom: 'briefing',
    attendu: '#briefing-screen',
    atteindre: async (page) => {
      await page.evaluate(async () => {
        const flow = await import('/src/game/flow.ts');
        flow.startGame(null);
      });
    },
  },
  {
    nom: 'jeu',
    attendu: '#hud',
    atteindre: async (page) => {
      await page.evaluate(async () => {
        const flow = await import('/src/game/flow.ts');
        flow.deployFromBriefing();
      });
    },
  },
  {
    nom: 'pause',
    attendu: '#pause-screen',
    atteindre: async (page) => {
      await page.evaluate(async () => {
        const flow = await import('/src/game/flow.ts');
        flow.pauseGame();
      });
    },
  },
  {
    nom: 'amelioration',
    attendu: '#upgrade-screen',
    atteindre: async (page) => {
      await page.evaluate(async () => {
        const flow = await import('/src/game/flow.ts');
        flow.resumeGame();
        flow.chooseUpgrade();
      });
    },
  },
  {
    nom: 'mort',
    attendu: '#death-screen',
    atteindre: async (page) => {
      await page.evaluate(async () => {
        // Tient lieu du clic sur une carte : on ne veut pas de la transition
        // de niveau qui suivrait, seulement de l'ecran suivant.
        document.getElementById('upgrade-screen').style.display = 'none';
        const player = await import('/src/gameplay/player.ts');
        player.playerDeath();
      });
    },
  },
];

/**
 * Tout ce qu'un doigt peut viser sur un ecran visible. Cette fonction part
 * s'executer dans la page : elle ne voit rien du module, d'ou le minimum
 * passe en argument plutot que lu dans la portee.
 */
function mesurerCibles(minimum) {
  const visible = (el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (Number(style.opacity) === 0) return false;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return false;
    // Un element dont un ancetre est masque n'est pas visible non plus.
    for (let p = el.parentElement; p; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (ps.display === 'none' || ps.visibility === 'hidden') return false;
    }
    return true;
  };

  /**
   * La cible reelle du doigt, pas la boite du texte. Un lien de 73x18 dont un
   * pseudo-element absolu deborde de quatorze pixels est une cible de 44 px :
   * seul un test au point le dit. On sonde le carre du minimum centre sur
   * l'element et on regarde ce que le navigateur toucherait.
   */
  const atteignableSurLeMinimum = (el, box) => {
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const r = minimum / 2 - 1;
    const points = [[cx, cy], [cx - r, cy], [cx + r, cy], [cx, cy - r], [cx, cy + r]];
    for (const [x, y] of points) {
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
      const touche = document.elementFromPoint(x, y);
      if (!touche) return false;
      if (touche !== el && !el.contains(touche) && !touche.contains(el)) return false;
    }
    return true;
  };

  const trop_petites = [];
  for (const el of document.querySelectorAll('a, button, input, [role="button"]')) {
    if (!visible(el)) continue;
    const box = el.getBoundingClientRect();
    if ((box.height < minimum || box.width < minimum)
        && !atteignableSurLeMinimum(el, box)) {
      trop_petites.push({
        quoi: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}`
          + `${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`,
        largeur: Math.round(box.width),
        hauteur: Math.round(box.height),
      });
    }
  }

  const racine = document.documentElement;
  return {
    trop_petites,
    debordement: racine.scrollWidth - racine.clientWidth,
  };
}

async function main() {
  const server = await createServer({ server: { port: PORT, strictPort: true } });
  await server.listen();
  const browser = await chromium.launch();
  let problemes = 0;

  for (const size of SIZES) {
    console.log(`\n${size.width}x${size.height}`);
    const page = await browser.newPage({ viewport: size, hasTouch: true, isMobile: true });
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(String(e)));
    await page.goto(`http://localhost:${PORT}/`);
    await page.waitForTimeout(700);

    for (const scene of SCENES) {
      await scene.atteindre(page);
      await page.waitForTimeout(350);

      if (!(await page.locator(scene.attendu).first().isVisible())) {
        problemes++;
        console.log(`  ECHEC ${scene.nom} — ${scene.attendu} n'est pas a l'ecran, `
          + 'scene non atteinte : rien n\'a ete mesure');
        continue;
      }

      const { trop_petites, debordement } = await page.evaluate(mesurerCibles, MIN_TARGET);
      const ok = trop_petites.length === 0 && debordement === 0;
      if (!ok) problemes++;
      console.log(`  ${ok ? 'ok   ' : 'ECHEC'} ${scene.nom} — `
        + `${trop_petites.length} cible(s) sous ${MIN_TARGET} px, debordement ${debordement} px`);
      for (const c of trop_petites) {
        console.log(`         ${c.quoi} : ${c.largeur}x${c.hauteur}`);
      }
    }

    if (erreurs.length > 0) {
      problemes++;
      console.log(`  ECHEC ${erreurs.length} erreur(s) console`);
      for (const e of erreurs) console.log(`         ${e}`);
    }
    await page.close();
  }

  await browser.close();
  await server.close();

  if (problemes > 0) {
    console.error(`\n${problemes} probleme(s).`);
    process.exit(1);
  }
  console.log('\nok');
}

main();
