/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                        scripts/check-rng.ts */
/*                                                                            */
/*   Verifications de la source d'aleatoire, hors navigateur.                 */
/*                                                                            */
/*   Deux pieges, tous deux silencieux : une graine oubliee apres la          */
/*   construction figerait les lampes et les etincelles en boucles            */
/*   identiques, et des graines derivees trop proches donneraient a deux      */
/*   etages voisins le meme habillage.                                        */
/*                                                                            */
/*   Usage: npm run check:rng                                                 */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { createRng, isSeeded, random, setDecorSeed } from '../src/core/rng';
import { deriveSeed } from '../src/core/seed';

let failures = 0;

function check(label: string, passed: boolean, detail = ''): void {
  if (!passed) failures++;
  const mark = passed ? 'ok  ' : 'ECHEC';
  console.log(`  ${mark} ${label}${detail ? ` — ${detail}` : ''}`);
}

const take = (rng: () => number, n: number): number[] => Array.from({ length: n }, () => rng());

console.log('\nReproductibilite');
{
  const a = take(createRng(12345), 50);
  const b = take(createRng(12345), 50);
  check('la meme graine donne la meme suite', JSON.stringify(a) === JSON.stringify(b));
  const c = take(createRng(12346), 50);
  check('deux graines voisines divergent des le premier tirage', a[0] !== c[0]);
  const communs = a.filter((v, i) => v === c[i]).length;
  check('et ne se recroisent pas', communs === 0, `${communs} tirage(s) en commun`);
}

console.log('\nDistribution');
{
  const values = take(createRng(7), 20000);
  check('tout reste dans [0, 1[', values.every((v) => v >= 0 && v < 1));
  const moyenne = values.reduce((s, v) => s + v, 0) / values.length;
  check('la moyenne est centree', Math.abs(moyenne - 0.5) < 0.01, moyenne.toFixed(4));
  // Dix seaux : un generateur qui piocherait dans une plage etroite se verrait
  // immediatement, la ou la seule moyenne peut tromper.
  const seaux = new Array(10).fill(0);
  for (const v of values) seaux[Math.floor(v * 10)]++;
  const attendu = values.length / 10;
  const pire = Math.max(...seaux.map((n) => Math.abs(n - attendu) / attendu));
  check('les dix seaux sont egalement remplis', pire < 0.1, `ecart max ${(pire * 100).toFixed(1)} %`);
}

console.log('\nGraine posee puis relachee');
{
  check('sans graine, la source est celle du systeme', !isSeeded());
  setDecorSeed(999);
  check('une graine posee est signalee', isSeeded());
  const pendant = take(random, 20);
  setDecorSeed(999);
  const rejoue = take(random, 20);
  check('reposer la graine rejoue la meme suite',
    JSON.stringify(pendant) === JSON.stringify(rejoue));
  setDecorSeed(null);
  check('la graine relachee rend la main au systeme', !isSeeded());
  const apres = take(random, 20);
  check('et les tirages suivants ne sont plus ceux de la graine',
    JSON.stringify(apres) !== JSON.stringify(pendant));
}

console.log('\nDerivation par etage');
{
  // Domaine et derivations reproduits comme dans world/level.ts.
  const DECOR_DOMAIN = 0x5D2C0B;
  const decorSeed = (run: number, level: number, floor: number) => deriveSeed(
    deriveSeed(run ^ DECOR_DOMAIN, level), floor,
  );

  const run = 1234567;
  const vues = new Set<number>();
  let collisions = 0;
  for (let level = 0; level < 40; level++) {
    for (let floor = 0; floor < 4; floor++) {
      const seed = decorSeed(run, level, floor);
      if (vues.has(seed)) collisions++;
      vues.add(seed);
    }
  }
  check('160 etages, 160 graines distinctes', collisions === 0, `${collisions} collision(s)`);

  // La graine d'habillage ne doit pas etre celle de la carte : le decor
  // rejouerait alors la suite deja consommee par le plan.
  check('l\'habillage ne partage pas la graine de la carte',
    decorSeed(run, 3, 0) !== deriveSeed(run, 3));

  // Deux etages voisins doivent produire des habillages sans parente : on le
  // mesure sur les premiers tirages, comme le ferait le placement du decor.
  const a = take(createRng(decorSeed(run, 3, 0)), 30);
  const b = take(createRng(decorSeed(run, 3, 1)), 30);
  check('deux etages d\'un meme niveau ne se ressemblent pas',
    a.filter((v, i) => v === b[i]).length === 0);
  const autreRun = take(createRng(decorSeed(run + 1, 3, 0)), 30);
  check('deux parties voisines non plus',
    a.filter((v, i) => v === autreRun[i]).length === 0);
}

console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
