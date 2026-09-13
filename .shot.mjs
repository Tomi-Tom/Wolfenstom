import { chromium } from 'playwright';
import { createServer } from 'vite';
const PORT = 4321;
const server = await createServer({ server: { port: PORT, strictPort: true } });
await server.listen();
const browser = await chromium.launch();
const out = process.argv[2] || '/tmp/claude-1000/-home-tomi-tom-Desktop-MiniJeux/3a5ece4c-409c-4477-b406-edac83f3c7c3/scratchpad';
const sizes = [[1280, 800], [390, 844], [820, 1180]];
const erreurs = [];
for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => erreurs.push(`${width}x${height} ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(`${width}x${height} console ${m.text()}`); });
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/accueil-${width}x${height}.png` });
  const debord = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(`${width}x${height} debordement horizontal : ${debord}px`);
  await page.close();
}
console.log(erreurs.length ? 'ERREURS:\n' + erreurs.join('\n') : 'aucune erreur console');
await browser.close();
await server.close();
