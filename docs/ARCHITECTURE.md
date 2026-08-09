# Architecture

Ce document décrit l'organisation du code après le découpage de `main.ts`.
Il répond surtout à une question : **où toucher pour ajouter ou modifier
quelque chose ?**

---

## Vue d'ensemble

Le graphe de dépendances va du plus stable au plus volatil. Chaque flèche se lit
« dépend de » et le graphe est **sans cycle** :

```
config/          données pures, aucune dépendance
   ↓
core/            état, types, rendu, DOM, stockage, préférences
   ↓
engine/          textures, synthèse sonore
   ↓
world/collision  lecture de grille, franchissement, lancer de rayon
   ↓
fx/              particules, secousses, chiffres de dégâts, impacts
   ↓
gameplay/        joueur, ennemis, objets, barils, portes, arènes, échange d'arme
   ↓
weapons/         modèles d'armes, vue subjective, résolution du tir
   ↓
world/           construction de niveau, décor, scène de menu
   ↓
ui/              HUD, minicarte, journal de kills, bilan de partie
   ↓
game/            boucle, enchaînement des états, entrées, boutons
   ↓
main.ts          amorçage
```

## Répertoires

| Dossier | Rôle |
|---|---|
| `config/` | Données de jeu : constantes d'équilibrage, armes, ennemis, biomes, cartes dessinées à la main. Aucune logique. |
| `core/` | Fondations : `state` (état partagé), `types` (contrats), `renderer` (Three.js), `dom` (accès à `index.html`), `storage`, `settings`, `utils`. |
| `engine/` | Ressources générées : textures procédurales et synthèse audio. |
| `world/` | Le niveau : construction, démontage, collision, décor, scène de menu. |
| `gameplay/` | Règles du jeu : entités, interactions, transitions de niveau, améliorations. |
| `weapons/` | Armes : modèles 3D, vue à la première personne, tir. |
| `fx/` | Effets visuels sans règle de jeu. |
| `ui/` | Tout ce qui écrit dans le DOM. |
| `game/` | Orchestration : boucle, états, entrées, interface. |

---

## L'état partagé

Tout l'état vivant est dans `core/state.ts`. Une règle en découle, et elle
n'est pas négociable :

> **Ne jamais réassigner un export de `state.ts` depuis un autre module.**

Les liaisons d'export ES sont en lecture seule à l'extérieur du module qui les
déclare. Concrètement :

- **Tableaux d'entités** (`enemies`, `pickups`, …) : `const`, vidés avec
  `.length = 0` (voir `clearEntities()`), jamais réaffectés.
- **Scalaires partagés** (carte courante, étage, délais) : regroupés dans
  l'objet `world`, donc modifiables par simple écriture de propriété.
- **États locaux à un module** (minuterie de message, lumière de bouche de
  canon…) : ils restent dans leur module, avec une fonction `reset*` exportée.

## Absence de cycle

Un seul endroit demandait une attention particulière : le ramassage d'une arme
doit ouvrir l'écran de comparaison, et cet écran doit ensuite consommer l'objet
ramassé. Plutôt que deux modules qui s'appellent mutuellement, la collecte pose
`world.pendingWeaponSwap` et la boucle de jeu le consomme.

---

## Ajouter quelque chose

### Une arme
1. Une entrée dans `WEAPONS` (`config/constants.ts`).
2. Une entrée au même index dans `WEAPON_MODELS` (`weapons/models.ts`), avec
   éventuellement `onFire` et `onFrame` pour ses pièces mobiles.
3. Un identifiant de son dans `SoundId` (`core/types.ts`) et sa recette dans
   `SFX` (`engine/audio/sfx.ts`).

L'inventaire de départ, les munitions, le raccourci clavier et l'aperçu de
l'écran d'échange en découlent automatiquement. **L'ordre du tableau fait
foi** : les cartes générées désignent les armes par index, donc on ajoute
toujours en fin de liste.

### Un ennemi
Une entrée dans `ENEMY_TYPES` (`config/enemies.ts`) : statistiques, couleurs,
pièces de silhouette (`hat`, `cloak`), arme en main, score. Là encore, ajouter
en fin de liste.

L'intelligence est commune à tous les types (`gameplay/enemies.ts`) : un
comportement radicalement différent demanderait d'y introduire un aiguillage.

### Un biome
Une entrée dans `BIOMES` et une dans `BIOME_DECOR_CONFIG`, **indexée par le
même `name`** (`config/biomes.ts`). Le biome déclare son brouillard, ses
teintes, son effet de sol, son style de coupure de courant et ses particules.

Attention : `getBiome()` fait tourner les biomes tous les cinq niveaux. Avec
`MAX_LEVEL = 30`, seuls six biomes sont atteignables — un septième exige de
revoir l'un ou l'autre.

### Un objet à ramasser
Une entrée dans `PICKUPS` (`gameplay/pickups.ts`) : silhouette, hauteur de
flottaison et effet. Renvoyer `false` depuis `collect` laisse l'objet au sol.

### Un son
Une entrée dans `SFX` (`engine/audio/sfx.ts`), décrite en couches
(`osc` ou `noise`) avec leurs enveloppes. Pour une ambiance, une entrée dans
`AMBIENT_TRACKS` (`engine/audio/ambient.ts`).

### Un décor
- Mural : une entrée dans `WALL_PROPS` (`world/decor/wallProps.ts`), puis citer
  son nom dans les `decorTypes` des biomes concernés. S'il bouge, l'inscrire
  via `registerAnimatedDecor`.
- Mobilier : une entrée dans `FURNITURE` (`world/decor/furniture.ts`) avec son
  poids de tirage — pas de seuil à recalculer.
- Sol : une entrée dans `GROUND_FX` (`world/decor/groundFx.ts`) et le champ
  `groundFx` du biome.

### Une amélioration
Une entrée dans `ALL_UPGRADES` (`gameplay/upgrades.ts`). Si elle pose un
multiplicateur sur `game`, penser à sa valeur neutre dans `GAME_DEFAULTS`
(`core/state.ts`), sinon elle survivrait d'une partie à l'autre.

### Un niveau dessiné à la main
Une entrée dans `HANDCRAFTED` (`config/maps.ts`), sous forme de plan ASCII
(`#` mur, `.` vide, `+` porte, `$` porte verrouillée, `E` sortie, `<` `>`
escaliers, `~` passage secret).

Limite connue : un niveau dessiné n'a pas de salles déclarées, donc ni mobilier
ni arène, et il est forcément mono-étage.

---

## Vérifications

```bash
npm run typecheck     # tsc --noEmit, en mode strict
npm run check:headers # bandeau d'en-tête de chaque source
npm run check:mapgen  # génération de niveaux, hors navigateur
npm run build         # build de production
npm run check         # les quatre
```

### Tester la génération

`src/mapgen.ts` ne dépend ni du DOM ni de Three.js : il s'exécute hors
navigateur. C'est la seule partie du jeu où un bug peut rendre une partie
entière injouable sans qu'aucune erreur ne s'affiche — d'où `check:mapgen`,
qui vérifie notamment qu'un étage non final porte toujours son escalier.

La génération est **reproductible** :

```ts
import { generateMap, setMapSeed } from './src/mapgen';

setMapSeed(12345);            // même graine → même carte, à l'identique
const map = generateMap(20, []);
setMapSeed(null);             // retour à l'aléatoire du système
```

Fixer une graine permet de rejouer un bug de génération autant de fois que
nécessaire, et d'écrire des vérifications stables.

### Inspecter une partie en cours

En développement uniquement, `main.ts` expose `window.wolfenstom` :

```js
wolfenstom.state.player          // position, vie, munitions
wolfenstom.state.enemies.length  // automates encore en vie
wolfenstom.state.game.state      // phase courante
wolfenstom.scene.children.length // objets dans la scène
```

Pratique pour vérifier un comportement sans instrumenter le code, y compris
depuis un navigateur piloté. Le bloc est retiré du build de production.

---

## Pistes non traitées

Relevées pendant l'audit, volontairement laissées de côté :

- **Décor non instancié.** Les murs tiennent en un appel de rendu, mais le
  décor mural et le mobilier gardent une géométrie par objet — l'essentiel des
  appels restants. Les répétitions internes (rivets, lamelles, maillons) sont
  les meilleures candidates.
- **Champ de vision des ennemis.** La détection est à 360°, y compris dans le
  dos. Un cône rendrait l'infiltration possible — c'est un choix de jeu.
- **Graine de partie.** Le générateur accepte une graine, mais le jeu n'en
  expose pas : une partie n'est pas encore rejouable de bout en bout.
