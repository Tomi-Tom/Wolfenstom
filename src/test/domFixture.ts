/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                       test/domFixture.ts   */
/*                                                                            */
/*   Recharge le vrai markup de index.html dans le document de test.          */
/*                                                                            */
/*   Lire le fichier reel plutot que dupliquer son contenu garantit que la    */
/*   fixture ne se desynchronise jamais de ce que le jeu sert vraiment — le   */
/*   probleme inverse serait un test vert sur un DOM qui n'existe plus.       */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const indexHtmlPath = resolve(here, '../../index.html');

export function installDomFixture(): void {
  const html = readFileSync(indexHtmlPath, 'utf-8');
  const match = html.match(/<body>([\s\S]*)<\/body>/);
  if (!match) throw new Error('index.html : balise <body> introuvable pour la fixture de test.');
  document.body.innerHTML = match[1];
}
