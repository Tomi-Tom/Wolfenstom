#!/usr/bin/env node
/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    scripts/check-headers.mjs */
/*                                                                            */
/*   Verifie que chaque source porte le bandeau d'en-tete du projet : cadre   */
/*   complet, nom du projet, chemin du fichier et auteur.                     */
/*                                                                            */
/*   Usage: npm run check:headers                                             */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const AUTHOR = 'By: Tomi-Tom <bariteaupeter.tom@gmail.com>';
const PROJECT = 'WOLFENSTOM 3D';
const RULE = /^\/\* \*{70,} \*\/$/;

/** Fichiers dispenses de bandeau : declarations de types generees. */
const EXEMPT = /\.d\.ts$/;

function collect(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) collect(full, out);
    else if (/\.(ts|mjs)$/.test(entry) && !EXEMPT.test(entry)) out.push(full);
  }
  return out;
}

const problems = [];

for (const file of [...collect(join(ROOT, 'src')), ...collect(join(ROOT, 'scripts'))]) {
  const rel = relative(ROOT, file).split(sep).join('/');
  const lines = readFileSync(file, 'utf8').split('\n');

  // Un script peut commencer par un shebang avant son bandeau.
  const start = lines[0].startsWith('#!') ? 1 : 0;

  if (!RULE.test(lines[start] ?? '')) {
    problems.push(`${rel} : bandeau absent ou cadre incomplet`);
    continue;
  }

  // Le bandeau court jusqu'a sa ligne de fermeture : sa longueur est libre.
  const end = lines.findIndex((line, i) => i > start && RULE.test(line));
  if (end === -1) {
    problems.push(`${rel} : bandeau non referme`);
    continue;
  }
  const header = lines.slice(start, end + 1).join('\n');
  if (!header.includes(PROJECT)) problems.push(`${rel} : nom du projet manquant`);
  if (!header.includes(AUTHOR)) problems.push(`${rel} : ligne auteur manquante`);

  // Le bandeau doit nommer le fichier qu'il coiffe.
  const basename = rel.split('/').pop();
  if (!header.includes(basename)) problems.push(`${rel} : le bandeau ne mentionne pas ${basename}`);
}

if (problems.length > 0) {
  console.error('En-tetes a corriger :');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log('Tous les en-tetes sont conformes.');
