#!/usr/bin/env node
/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                               scripts/check-mobile-title.mjs */
/*                                                                            */
/*   Verifie que le titre de l'ecran-titre ne deborde jamais, aux trois       */
/*   tailles de la grammaire mobile de la maison (docs/mobile.md). Mesure     */
/*   au navigateur (Playwright) la boite reelle du h1.                        */
/*                                                                            */
/*   Usage: npm run check:mobile-title                                        */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { chromium } from 'playwright';
import { createServer } from 'vite';

const PORT = 4320;
const SIZES = [
  { width: 390, height: 844 },
  { width: 360, height: 800 },
  { width: 820, height: 1180 },
];

async function main() {
  const server = await createServer({ server: { port: PORT, strictPort: true } });
  await server.listen();
  const browser = await chromium.launch();
  let failures = 0;

  for (const size of SIZES) {
    const page = await browser.newPage({ viewport: size });
    await page.goto(`http://localhost:${PORT}/`);
    const box = await page.locator('#splash-screen h1').boundingBox();
    if (!box) {
      console.log(`ECHEC ${size.width}x${size.height} : titre introuvable`);
      failures++;
      await page.close();
      continue;
    }
    const overflowLeft = Math.max(0, -box.x);
    const overflowRight = Math.max(0, box.x + box.width - size.width);
    const ok = overflowLeft === 0 && overflowRight === 0;
    console.log(`${ok ? 'ok  ' : 'ECHEC'} ${size.width}x${size.height} : gauche ${overflowLeft.toFixed(0)}px, droite ${overflowRight.toFixed(0)}px`);
    if (!ok) failures++;
    await page.close();
  }

  await browser.close();
  await server.close();
  if (failures > 0) {
    console.error(`\n${failures} taille(s) en echec.`);
    process.exit(1);
  }
  console.log('\nok');
}

main();
