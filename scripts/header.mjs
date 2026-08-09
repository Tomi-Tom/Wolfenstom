#!/usr/bin/env node
/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          scripts/header.mjs */
/*                                                                            */
/*   Genere / met a jour le bandeau d'en-tete de chaque source du projet.      */
/*   Usage: node scripts/header.mjs [--check]                                  */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const AUTHOR = 'Tomi-Tom <bariteaupeter.tom@gmail.com>';
const PROJECT = 'WOLFENSTOM 3D';
const WIDTH = 78; // largeur totale du bandeau, bordures comprises

/** Descriptions de modules — cle = chemin relatif depuis la racine. */
const DESCRIPTIONS = JSON.parse(
  readFileSync(join(ROOT, 'scripts', 'module-docs.json'), 'utf8'),
);

const INNER = WIDTH - 6; // "/*   " ... "   */" -> contenu utile

const line = (content = '') => {
  const text = content.padEnd(INNER, ' ');
  return `/*   ${text}   */`.replace(/\s+\*\/$/, (m) => m);
};

const rule = () => `/* ${'*'.repeat(WIDTH - 6)} */`;

function buildHeader(relPath, description) {
  const title = PROJECT;
  const gap = INNER - title.length - relPath.length;
  const titleLine = gap > 1
    ? `${title}${' '.repeat(gap)}${relPath}`
    : `${title}  ${relPath}`;

  const body = [
    rule(),
    line(),
    line(titleLine),
    line(),
    ...description.map((d) => line(d)),
    line(),
    line(`By: ${AUTHOR}`),
    line(),
    rule(),
  ];
  return body.join('\n') + '\n';
}

const HEADER_RE = /^\/\* \*{4,} \*\/\n(?:\/\*.*\*\/\n)+?\/\* \*{4,} \*\/\n+/;

function collectSources(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) collectSources(full, out);
    else if (/\.(ts|mjs)$/.test(entry)) out.push(full);
  }
  return out;
}

const check = process.argv.includes('--check');
let missing = 0;
let written = 0;

for (const file of collectSources(join(ROOT, 'src'))) {
  const rel = relative(ROOT, file).split(sep).join('/');
  const description = DESCRIPTIONS[rel];
  if (!description) {
    console.warn(`[header] pas de description pour ${rel} — ignore`);
    missing++;
    continue;
  }
  const source = readFileSync(file, 'utf8');
  const stripped = source.replace(HEADER_RE, '');
  const next = buildHeader(rel, description) + '\n' + stripped.replace(/^\n+/, '');
  if (next === source) continue;
  if (check) {
    console.error(`[header] en-tete absent ou obsolete: ${rel}`);
    missing++;
  } else {
    writeFileSync(file, next);
    written++;
  }
}

if (check && missing > 0) {
  console.error(`[header] ${missing} fichier(s) a corriger — lance: node scripts/header.mjs`);
  process.exit(1);
}
console.log(check ? '[header] tous les en-tetes sont a jour' : `[header] ${written} fichier(s) mis a jour`);
