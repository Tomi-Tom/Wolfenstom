#!/usr/bin/env node
/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                scripts/play-full-run.mjs   */
/*                                                                            */
/*   Un automate joue une descente entiere, du menu a l'ecran de victoire :   */
/*   trente etages, trente ecrans de bilan, trente cartes d'amelioration      */
/*   cliquees pour de vrai. On ne cherche pas a bien jouer — on cherche ce    */
/*   qui casse au vingt-septieme etage et que personne n'atteint a la main.   */
/*                                                                            */
/*   Les etages sont abreges : vie et munitions remises au maximum, puis      */
/*   levelComplete() appele directement. Tout le reste est le chemin reel,    */
/*   par les modules du jeu et par les boutons de la page.                    */
/*                                                                            */
/*   Usage: npm run check:full-run                                            */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { chromium } from 'playwright';
import { createServer } from 'vite';

/**
 * 4322 et non 4321 : le serveur est monte en `strictPort`, et 4321 est le port
 * par defaut d'Astro — un autre depot de la collection l'occupait, et le
 * controle ne demarrait plus du tout sur une machine partagee. Les trois
 * autres controles au navigateur tiennent deja 4318, 4319 et 4320 ; celui-ci
 * rejoint leur bloc. `PORT` reste surchargeable pour les cas qu'on n'a pas vus.
 */
const PORT = Number(process.env.PORT) || 4322;

/** De quoi voir le HUD entier : l'automate ne teste pas la mise en page. */
const VIEWPORT = { width: 1280, height: 800 };

/**
 * Le temps qu'on accorde a un ecran pour arriver. Mesure faite : de deux
 * a huit secondes par etage dans ce navigateur sans carte graphique, le fondu
 * de 450 ms compris — buildLevel et resetArenaState tiennent le fil principal
 * pendant ce temps, et rien, pas meme l'attente de Playwright, ne tourne en
 * parallele. Vingt secondes ne valident donc aucune lenteur : elles
 * distinguent un ecran lent d'un ecran qui ne viendra jamais.
 */
const ETAGE_MS = 20000;

/** Attend qu'un element soit reellement affiche, ou echoue en le nommant. */
async function attendre(page, selecteur, ms = ETAGE_MS) {
  try {
    await page.waitForSelector(selecteur, { state: 'visible', timeout: ms });
  } catch (e) {
    throw new Error(`${selecteur} n'est pas apparu en ${ms} ms (${e.message.split('\n')[0]})`);
  }
}

/** Le nombre d'etages que le jeu annonce, lu dans le jeu et non recopie ici. */
async function nombreDEtages(page) {
  return page.evaluate(async () => {
    const { MAX_LEVEL } = await import('/src/config/constants.ts');
    return MAX_LEVEL;
  });
}

/**
 * Remet le joueur d'aplomb avant d'abreger l'etage. Sans ca, la boucle de jeu
 * continue de tourner pendant que l'automate clique : les automates du decor
 * tirent, et la partie peut s'achever sur l'ecran de mort au quinzieme etage
 * sans que ce soit la faute de ce qu'on teste.
 */
async function remettreDAplomb(page) {
  await page.evaluate(async () => {
    const { player } = await import('/src/core/state.ts');
    const { CFG, WEAPONS } = await import('/src/config/constants.ts');
    player.health = CFG.MAX_HEALTH;
    for (let i = 0; i < WEAPONS.length; i++) {
      if (player.weapons[i]) player.ammo[i] = WEAPONS[i].ammoMax;
    }
  });
}

async function main() {
  const server = await createServer({ server: { port: PORT, strictPort: true } });
  await server.listen();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: VIEWPORT });

  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(`exception : ${e}`));
  page.on('console', (m) => {
    if (m.type() === 'error') erreurs.push(`console : ${m.text()}`);
  });

  let echec = null;
  try {
    await page.goto(`http://localhost:${PORT}/`);
    await attendre(page, '#splash-screen');

    // La graine est laissee au hasard : une descente qui ne casse que sur une
    // graine precise est exactement celle qu'on veut voir casser ici.
    await page.evaluate(async () => {
      const flow = await import('/src/game/flow.ts');
      flow.startGame(null);
    });
    await attendre(page, '#briefing-screen');

    await page.evaluate(async () => {
      const flow = await import('/src/game/flow.ts');
      flow.deployFromBriefing();
    });
    await attendre(page, '#hud');

    const etages = await nombreDEtages(page);
    for (let etage = 1; etage <= etages; etage++) {
      await remettreDAplomb(page);
      await page.evaluate(async () => {
        const transitions = await import('/src/gameplay/transitions.ts');
        transitions.levelComplete();
      });

      if (etage === etages) {
        await attendre(page, '#win-screen');
        console.log(`  etage ${etage}/${etages} — victoire`);
        break;
      }

      await attendre(page, '#level-complete-screen');
      // Les vrais boutons, pas les fonctions derriere : un gestionnaire de clic
      // debranche est une regression que seul un clic trouve.
      await page.click('#btn-next-level');

      await attendre(page, '#upgrade-screen');
      const cartes = page.locator('#upgrade-choices .upgrade-card');
      if ((await cartes.count()) === 0) {
        throw new Error(`etage ${etage} : l'ecran d'amelioration n'offre aucune carte`);
      }
      await cartes.first().click();

      // L'etage suivant est construit derriere les volets fermes. On n'attend
      // pas le HUD mais ce qu'il affiche : un HUD revenu sur le numero d'etage
      // precedent serait une descente qui fait du surplace, et l'attente d'un
      // simple `#hud` visible ne le verrait pas.
      // Le libelle continue parfois par « F1/2 » quand l'etage a deux niveaux
      // de plan : c'est le debut qui dit ou l'on est descendu.
      const attendu = `NIV ${etage + 1}/${etages}`;
      try {
        await page.waitForFunction(
          (texte) => document.getElementById('hud-level')?.textContent?.startsWith(texte),
          attendu,
          { timeout: ETAGE_MS },
        );
      } catch {
        const lu = await page.locator('#hud-level').textContent();
        throw new Error(`etage ${etage} : le HUD affiche « ${lu} » au lieu de « ${attendu} »`
          + ` apres ${ETAGE_MS} ms`);
      }
      if (etage % 5 === 0) console.log(`  etage ${etage}/${etages}`);
    }

    const victoire = await page.locator('#win-screen').isVisible();
    if (!victoire) throw new Error("l'ecran de victoire n'est pas a l'ecran");
  } catch (e) {
    echec = e instanceof Error ? e.message : String(e);
  }

  await browser.close();
  await server.close();

  for (const e of erreurs) console.log(`ECHEC ${e}`);
  if (echec) console.log(`ECHEC ${echec}`);

  if (echec || erreurs.length > 0) {
    console.error(`\n${erreurs.length} erreur(s) de page`
      + `${echec ? ', partie interrompue' : ', partie terminee'}.`);
    process.exit(1);
  }
  console.log('\nok');
}

main();
