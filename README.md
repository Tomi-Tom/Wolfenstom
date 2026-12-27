# Wolfenstom 3D

**TBP-002** · Un jeu de tir à la première personne, en solo : trente étages de forteresse mécanique à
descendre, dans un univers steampunk de cuivre et de vapeur.

- En ligne : https://wolfenstom.tombp.fr
- Statut : jouable, affiché dans l'arcade (https://arcade.tombp.fr)
- Dépôt : https://github.com/Tomi-Tom/Wolfenstom

## Reprendre en 2 minutes

Prendre **Node 24**. Vite, Vitest et jsdom, dans les versions verrouillées, refusent Node 18 et 20 ;
il faut au moins 22.22.

```bash
npm install
npm run dev        # http://localhost:5173
```

C'est tout : ni serveur de jeu, ni base de données, ni variable à régler.

Avant de livrer :

```bash
npm run check      # types, en-têtes, neuf contrôles du jeu, tests, puis construction
```

Quatre contrôles à part ouvrent un vrai navigateur (Chromium de Playwright, `npx playwright install
chromium`) et lancent eux-mêmes leur serveur :

| Commande | Ce qu'elle vérifie |
|---|---|
| `npm run check:lighting` | la luminosité de l'image : arme éclairée, cadre sombre |
| `npm run check:mobile-title` | le titre ne déborde sur aucune des trois tailles d'écran |
| `npm run check:mobile` | boutons d'au moins 44 px, aucun débordement, sur six écrans |
| `npm run check:full-run` | un automate joue les 30 étages jusqu'à la victoire |

Les contrôles réunis dans `npm run check` se lancent aussi un par un : `check:headers`, `check:mapgen`
(niveaux), `check:batches` (décor groupé), `check:vision` (vue des ennemis), `check:tint` (teintes),
`check:enemies`, `check:path` (chemins), `check:rng` (hasard), `check:balance` (puissance),
`check:pace` (durée d'une descente). `npm run preview` sert la version construite dans `dist/`.

## Où est quoi

```
index.html        toute l'interface : menus, affichage en jeu, écrans de fin
src/
  main.ts         démarrage
  mapgen.ts       fabrication des niveaux, sans navigateur ni 3D
  style.css       thème et adaptation au téléphone
  config/         données : constantes, armes, ennemis, ambiances, niveaux dessinés à la main
  core/           état partagé, rendu, sauvegarde, réglages, hasard
  engine/         textures et sons fabriqués par le code
  world/          construction d'un étage, collisions, décor
  gameplay/       joueur, ennemis, portes, objets, améliorations
  weapons/        modèles d'armes et tir
  fx/  ui/        effets visuels ; affichage en jeu, minicarte
  game/           boucle, enchaînement des écrans, clavier, souris, tactile
  arcade/         lien avec le paquet commun @tombp/arcade
scripts/          les contrôles
vendor/           copie figée de @tombp/arcade
```

À ouvrir en premier : `src/core/state.ts` (tout l'état), `src/game/loop.ts` (ce qui se passe à chaque
image), `src/game/flow.ts` (changements d'écran), `src/config/constants.ts` (réglages), `src/mapgen.ts`.

Les dossiers dépendent les uns des autres dans un seul sens :
`config → core → engine → world/collision → fx → gameplay → weapons → world → ui → game → main`.

## Comment ça marche

Three.js dessine la 3D, le reste est du TypeScript sans framework. À chaque image, la boucle lit les
touches, déplace joueur et ennemis, puis dessine. Tout se passe dans le navigateur.

- **Contenu** : 30 niveaux, le premier fait à la main puis génération ; six ambiances (Foundry,
  Laboratory, Catacombs, Void, Inferno, Abyss) ; trois armes (Aether Pistol, Steam Repeater, Void
  Cannon) ; trois ennemis (Clockwork Grunt, Steam Hussar, Aether Sniper) ; dix améliorations.
- **Ennemis** : ils ne voient que devant eux, mais le bruit des tirs les alerte.
- **Graine** : un code de six caractères rejoue le même plan. Le décor, lui, reste tiré au hasard.
- **Reprise** : la descente en cours est sauvée dans le navigateur (`wolfenstom3d.run`, voir
  `src/core/runSave.ts`) et effacée au retour au menu ou à une nouvelle descente.
- En développement, `window.wolfenstom` donne accès à la partie depuis la console.

| Touche | Action |
|---|---|
| `W A S D` (position des touches : `Z Q S D` sur un clavier français) | se déplacer |
| Souris, clic gauche | regarder, tirer |
| `1` `2` `3` | changer d'arme |
| `E` | ouvrir une porte |
| `Maj` / `Espace` | courir / esquiver |
| `Échap` | pause |

## L'univers et le téléphone

Cuivre, laiton, brouillard et engrenages. **Aucun fichier image ni son** : tout est fabriqué par le
code. Seules les polices Jost et Space Mono sont chargées depuis Google Fonts.

**Le téléphone a ses propres écrans et ses commandes à deux pouces**, dans `src/poche/` (détail dans
`docs/ARCHITECTURE.md`).

Sur tablette, `src/game/touch.ts` pose un joystick à gauche et le regard à droite. L'adaptation
aux petits écrans, aux encoches et au format couché est dans `src/style.css`.

## Mise en ligne

Chaque push sur `main` est mis en ligne par Vercel. Il n'y a pas de `vercel.json` dans le dépôt : la
page construite va dans `dist/`. Rien à déployer à la main, aucune variable d'environnement.

## Pièges connus

Le détail est dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

- **Ne jamais réassigner un export de `src/core/state.ts` depuis un autre fichier** : on modifie son contenu.
- Ajouter une arme ou un ennemi **en fin de liste**, jamais au milieu.
- Le nombre de lumières doit rester constant : s'il change, la carte graphique recompile tout et le jeu saccade.
- Chaque fichier source doit garder son bandeau d'en-tête, sinon `npm run check:headers` échoue.
- Une septième ambiance ne serait jamais atteinte : 30 niveaux, un changement tous les cinq.

## Documentation, auteur, licence

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) : organisation, marche à suivre pour chaque ajout, choix techniques

Créé par **Tomi-Tom** (https://github.com/Tomi-Tom). Ce projet est un projet personnel. Tous droits
réservés.
