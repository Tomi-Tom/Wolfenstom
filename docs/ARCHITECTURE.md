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

L'automate de comportement est commun à tous les types (`gameplay/enemies.ts`),
mais deux statistiques le paramètrent par archétype : `fovDeg` (ouverture du
cône de vision) et `sightRange` (distance d'acquisition). La distance d'oubli,
elle, reste globale (`CFG.ENEMY_SIGHT_RANGE`). Un comportement radicalement
différent demanderait d'y introduire un aiguillage.

Un ennemi ne voit que devant lui, mais il entend tout : chaque tir du joueur
déclenche `alertEnemiesToNoise` dans `CFG.SHOT_ALERT_RANGE`, et le premier
automate qui acquiert le joueur fait charger son escouade dans
`CFG.ENEMY_SHOUT_RANGE`. Le jeu reste nerveux : le cône retire la fenêtre de
dos, il ne transforme pas la descente en infiltration.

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

Tout élément **statique** se construit via `batched('clé', () => ({ geometry,
material }))` (`world/decor/batcher.ts`) : il vit normalement dans son groupe,
puis `buildLevel` le fond dans un `InstancedMesh` par clé. Les dimensions
aléatoires passent par `mesh.scale` sur une géométrie unité, jamais par le
constructeur. Un élément animé, une particule, un `LineSegments` ou un
`TorusGeometry` à rayon aléatoire ne porte pas de clé et reste un `Mesh`
individuel. Le cache de lots est **par niveau** : ne jamais hisser une
géométrie de recette en constante de module, `clearLevel` la libérerait et le
niveau suivant perdrait son décor.

Une couleur **tirée au hasard** passe par `batchedTinted('clé', recette,
teinte)`, avec un matériau blanc dans la recette : la teinte voyage par
instance. Jamais une clé dérivée de la couleur — chaque élément obtiendrait son
propre `InstancedMesh` d'une seule instance, ce qui annule tout le gain. Jamais
non plus un matériau teinté sur une clé partagée : tous les éléments hériteraient
en silence de la couleur du premier. L'**opacité**, elle, impose bien une clé
distincte : `instanceColor` porte la couleur, jamais la transparence.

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
npm run check:mapgen  # génération de niveaux, graine de partie, hors navigateur
npm run check:batches # équivalence géométrique et conservation des lots
npm run check:vision  # cône, portées, invariants de bestiaire
npm run build         # build de production
npm run check         # toute la chaîne
```

### Tester la génération

`src/mapgen.ts` ne dépend ni du DOM ni de Three.js : il s'exécute hors
navigateur. C'est la seule partie du jeu où un bug peut rendre une partie
entière injouable sans qu'aucune erreur ne s'affiche — d'où `check:mapgen`,
qui vérifie notamment qu'un étage non final porte toujours son escalier. Il
couvre également l'encodage de graine, la dérivation par niveau et
l'indépendance de la carte à l'ordre des appels comme à l'inventaire du joueur.

La génération est **reproductible** :

```ts
import { generateMap, setMapSeed } from './src/mapgen';

setMapSeed(12345);            // même graine → même carte, à l'identique
const map = generateMap(20, []);
setMapSeed(null);             // retour à l'aléatoire du système
```

Fixer une graine permet de rejouer un bug de génération autant de fois que
nécessaire, et d'écrire des vérifications stables.

### La graine de partie

Chaque partie tire une graine de six caractères (`0-9A-Z`, base 36), saisissable
depuis l'écran titre et rappelée à la pause ainsi qu'aux écrans de fin. La carte
d'un niveau vient de `deriveSeed(runSeed, level)` (fmix32 de murmur3) : deux
graines voisines donnent des niveaux sans parenté, et un aller-retour sur un
niveau déjà visité retombe sur la même carte.

`getMap` pose la graine juste avant `generateMap` et la relâche dans un `finally` :
aucun état global ne survit à l'appel, donc l'ordre dans lequel les niveaux sont
demandés n'a aucune influence.

**Ce qui est reproductible : le plan.** Grille, salles, portes, escaliers,
secrets et placement des entités. **Ce qui ne l'est pas :** le décor, le mobilier,
les lampes, les textures et les particules, qui appellent `Math.random` dans une
vingtaine de modules. Comme le mobilier pose de vraies collisions
(`addFurnitureObstacle`), deux parties de même graine ont le même plan mais pas
exactement les mêmes obstacles. C'est un écart assumé : rendre le décor
déterministe figerait aussi les animations de lampes en boucles identiques.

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

Relevées pendant les trois derniers chantiers, volontairement laissées de côté :

- **Ennemis non instanciés.** Depuis l'instanciation du décor, les automates sont
  le premier poste d'appels de rendu : dix maillages chacun, 57 à 80 automates aux
  niveaux profonds. Un lot par archétype avec une matrice par instance est faisable,
  mais la barre de vie orientée caméra et le flash de dégâts par matériau demandent
  d'abord une refonte.
- **Décor animé hors lot.** Maillons de chaîne, dalles d'écran et filets de vapeur
  animent une opacité ou une position par instance, ce qu'`InstancedMesh` ne sait pas
  faire sans shader maison. La bonne réponse pour les vapeurs et les particules
  d'ambiance est un passage à `THREE.Points`.
- **Décor non reproductible.** La graine fixe le plan, pas l'habillage : une vingtaine
  de modules appellent `Math.random` en direct, et le mobilier pose de vraies
  collisions. Exporter un `createRng(seed)` depuis `mapgen` et dériver une graine
  « décor » par niveau fermerait l'écart.
- **Pas de recherche de chemin.** L'état `investigate` ne dispose que d'`isWalkable`
  pas à pas : un automate se coince dans un angle de mur et n'en sort que par son
  minuteur. Un A* sur la grille de niveau rendrait la poursuite lisible autour des
  obstacles.
