#!/usr/bin/env node
/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                   scripts/check-lighting.mjs */
/*                                                                            */
/*   Mesure la luminance reelle d'une image de jeu, au navigateur             */
/*   (Playwright). Reproduit la methode de l'audit : moyenne sur tout le      */
/*   cadre, moyenne sur la zone 400x200 en bas a droite ou vit l'arme tenue.  */
/*                                                                            */
/*   Usage: npm run check:lighting                                            */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { chromium } from 'playwright';
import { createServer } from 'vite';

const PORT = 4319;

async function main() {
  const server = await createServer({ server: { port: PORT, strictPort: true } });
  await server.listen();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(String(e)));

  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => typeof window !== 'undefined');

  const { avg, armAvg } = await page.evaluate(async () => {
    const flow = await import('/src/game/flow.ts');
    const loop = await import('/src/game/loop.ts');
    const core = await import('/src/core/renderer.ts');

    flow.startGame(null);
    flow.deployFromBriefing();
    loop.update(0.016);
    core.renderer.render(core.scene, core.camera);

    const glCanvas = core.renderer.domElement;
    const w = glCanvas.width, h = glCanvas.height;
    const off = document.createElement('canvas');
    off.width = w; off.height = h;
    const ctx = off.getContext('2d');
    ctx.drawImage(glCanvas, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);

    const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += luma(data[i], data[i + 1], data[i + 2]);
    const avg = sum / (data.length / 4);

    const armW = Math.min(400, w), armH = Math.min(200, h);
    const x0 = w - armW, y0 = h - armH;
    let armSum = 0;
    for (let y = y0; y < h; y++) {
      for (let x = x0; x < w; x++) {
        const idx = (y * w + x) * 4;
        armSum += luma(data[idx], data[idx + 1], data[idx + 2]);
      }
    }
    return { avg, armAvg: armSum / (armW * armH) };
  });

  console.log(`Luminance moyenne du cadre : ${avg.toFixed(1)} / 255`);
  console.log(`Luminance de la zone d'arme : ${armAvg.toFixed(1)} / 255`);

  await browser.close();
  await server.close();

  const AVG_MIN = 35;
  const ARM_MIN = 70;
  const failures = [];
  if (consoleErrors.length > 0) failures.push(`erreurs console : ${consoleErrors.join(' | ')}`);
  if (avg < AVG_MIN) failures.push(`luminance moyenne ${avg.toFixed(1)} < ${AVG_MIN}`);
  if (armAvg < ARM_MIN) failures.push(`luminance de l'arme ${armAvg.toFixed(1)} < ${ARM_MIN}`);

  if (failures.length > 0) {
    console.error('ECHEC :', failures.join(' ; '));
    process.exit(1);
  }
  console.log('ok');
}

main();
