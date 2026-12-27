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
| `game/` | Orchestration : boucle, états, entrées, interface. `touch.ts` est le calque tactile de la **tablette**. |
| `poche/` | La composition **téléphone** : écrans et commandes à deux pouces, posés par `main.ts` seulement si `POCHE` est vrai. |

---

## Le téléphone

`src/poche/` n'ajoute aucune règle : il écrit dans `input`, `inputKeys` et
`player.angle` comme le clavier et la souris, et surveille `game.state` pour
habiller l'écran du moment. Où toucher :

- `gestes.ts` : tout ce qui se règle au ressenti (manche, courbe du regard,
  coup de piston, finesse d'image), sans DOM, donc testé en chiffres ;
- `commandes.ts` : les doigts, le pupitre et ses témoins ;
- `ecran.ts` : la part de l'écran donnée à la vue, l'angle de la caméra et la
  cadence de rendu, à travers `cadre` de `core/renderer.ts` ;
- `accueil.ts`, `ecrans.ts`, `panneau.ts`, `feuille.ts` : les écrans, les
  réglages et le bouton retour ;
- `poche.css` : tout est sous `html[data-poche]`, ni l'ordinateur ni la
  tablette n'en lisent une règle.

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

**Le plan et l'habillage** sont désormais reproductibles tous les deux, mais
par deux graines distinctes. Le plan vient de `deriveSeed(runSeed, level)` ;
l'habillage de `decorSeed(level, floor)`, qui mélange un domaine propre avant
de dériver. Deux suites séparées : ajouter un meuble ne décale pas la
génération des salles.

La source d'aléatoire vit dans `core/rng.ts` et connaît deux régimes. Pendant
la construction d'un étage, `buildLevel` pose la graine et tout ce qui est tiré
devient rejouable — y compris le mobilier, qui pose de vraies collisions
(`addFurnitureObstacle`). La graine est relâchée dans un `finally`, et le jeu
retrouve l'aléatoire du système : le vacillement d'une lampe ou les étincelles
d'un tir n'ont aucune raison d'être rejouables, et les figer donnerait des
boucles visibles.

C'est ce qui permet à `randomInt`, `randomRange` et `pick` de `core/utils.ts`
de rester les mêmes pour tout le monde : ils consultent la source courante, et
les quatre-vingts appels qui les utilisent n'ont pas eu à changer.
`scripts/check-rng.ts` vérifie qu'une graine relâchée rend bien la main, et que
160 étages donnent 160 graines distinctes.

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

## Le bestiaire instancié

Un automate était dix maillages ; il est maintenant une ligne de données. Sa
silhouette est décrite en pièces dans `gameplay/enemyModel.ts` — une forme
unité, une matrice locale, une couleur — et `gameplay/enemyBatch.ts` en tire un
`InstancedMesh` par forme. Cinq formes suffisent au bestiaire entier, quel que
soit le nombre d'archétypes.

Trois détails empêchaient l'instanciation, et chacun a sa réponse :

- **La livrée d'archétype** passe par la couleur d'instance, ce qui évite un lot
  par archétype. Le matériau du lot reste blanc — un matériau déjà teinté la
  multiplierait une seconde fois, le piège qui avait éteint les murs.
- **Le flash de dégâts** voyage dans un attribut d'instance greffé au nuanceur :
  `material.emissive` est commun au lot, et blanchir tout le bestiaire à chaque
  balle n'aurait rien signalé. L'œil, en matériau non éclairé, y échappe et
  reste lisible comme témoin d'état.
- **La barre de vie** ne suit pas le cap de l'automate mais la caméra : sa
  matrice est composée à part, et seules les barres visibles sont émises.
  Attention à l'ordre des arguments de `Matrix4.lookAt` — `Object3D` les inverse
  pour un objet ordinaire, et la convention caméra retourne la barre, que
  l'élagage des faces arrière rend alors invisible.

Contrairement au décor, ces instances bougent : leurs matrices sont réécrites à
chaque image et l'élagage par tronc est coupé, la sphère englobante d'un lot ne
voulant plus rien dire. Un lot vide est masqué plutôt que dessiné.

`scripts/check-enemies.ts` reconstruit la silhouette à l'ancienne, maillage par
maillage, et vérifie que chaque pièce occupe exactement le même volume.

## Les particules d'ambiance

Braises, spores, poussières et filets de vapeur animent une opacité par
particule, ce qu'un lot instancié ne sait pas rendre sans nuanceur maison :
chacune tenait son propre maillage. `fx/ambientPoints.ts` les rassemble en
`THREE.Points`, une trentaine de particules pour cinq ou six nuages.

Deux conséquences à connaître : un point n'a pas d'opacité propre, donc le
mélange est additif et la couleur porte l'opacité — ce qui convient aux fonds
sombres du jeu ; et la taille est commune à tout un nuage, arrondie par
paliers, ce qui laisse coexister quelques nuages par famille.

Les filets de vapeur des conduites murales restent des maillages : ils vivent
dans le repère d'un groupe tourné, et remonter leur matrice monde est le
travail d'`absorbBatched`, pas d'un nuage de points.

## Contourner les obstacles

`gameplay/pathfinding.ts` cherche un chemin en A* sur la grille du niveau, en
huit directions, sans jamais couper l'angle de deux murs. La grille lui est
passée en argument : la recherche se vérifie donc hors navigateur.

Deux réglages comptent autant que l'algorithme :

- **Le glissement le long des murs.** Le joueur glisse depuis toujours
  (`moveWithCollision`), pas les automates : un pas en diagonale contre un mur
  les arrêtait net, et c'était la vraie raison pour laquelle ils restaient
  accrochés aux angles. Un chemin ne suffit pas à les libérer.
- **Le moment de la décision.** Le détour se décide à intervalle fixe, sur la
  voie libre vers la cible (`lineIsClear`), et non sur l'échec d'un pas :
  attendre d'être bloqué ne suffit pas, puisque le glissement fait longer le
  mur et qu'un automate contournerait une salle en U sans jamais demander sa
  route.

Le coût est borné par un budget de recherches par image ; ceux qui n'ont pas
leur tour gardent leur chemin précédent. Mesuré au niveau 26 sur 58 cibles
séparées de l'automate par un mur : aucune n'était atteinte auparavant, 54 le
sont désormais.

## Ce qu'un étage retient

Un étage se reconstruit à chaque visite : c'est ce qui permet de changer de
niveau sans garder trois cartes en mémoire. Mais tout ce qui a été consommé
doit lui survivre, sinon un aller-retour d'escalier rend soins, munitions,
clés et points à volonté.

Deux mémoires s'en chargent, et elles doivent rester d'accord :

- **`floor._consumed`** retient les index des entités déjà prises — automate
  détruit, objet ramassé, baril explosé. `spawnEntities` les saute. L'état vit
  sur l'étage et non dans `entities` : le niveau dessiné à la main partage son
  tableau d'entités entre toutes les parties, et le marquer polluerait les
  suivantes. Tout chemin de ramassage doit appeler `consumeEntity` — y compris
  l'écran d'échange d'armes, qui l'avait oublié.
- **La grille elle-même** retient le déverrouillage : ouvrir une grille écrit
  `CELL.DOOR` à sa place. `buildLevel` relit l'état des portes depuis la
  grille ; sans cette écriture, la grille se refermait alors que sa clé restait
  consommée, et l'étage devenait définitivement infranchissable.

Corollaire, verrouillé par `scripts/check-mapgen.ts` : **une clé ne peut jamais
manquer**. Le placement d'entités renonce quand une salle est pleine — bon pour
du butin, fatal pour une clé, dont l'absence ferme une grille pour toujours.
`placeEssential` balaie donc la salle entière avant d'abandonner, et
`validate()` rejette toute carte portant une grille sans clé.

L'escalier, lui, ne se réarme pas au chronomètre mais à la sortie de case
(`world.stairLock`) : la transition repose le joueur sur la marche réciproque,
et un délai laissait un joueur immobile faire l'aller-retour tout seul —
démontage et reconstruction complets du niveau une fois par seconde.

## Le nombre de lumières ne varie jamais

Three.js recompile **tous** les programmes de la scène dès que le nombre de
lumières change. Mesuré au niveau 13 : un seul tir de canon faisait passer de
15 à 21 programmes et gelait l'image 88 ms, soit cinq images perdues.

Toutes les lueurs éphémères sont donc créées avec le niveau, éteintes, et ne
font varier que leur intensité : bouche de canon (`initMuzzleLight`),
projectiles (`initProjectileLight`, une seule lueur posée sur la bille la plus
récente), barils et clés (lueur posée dans la scène plutôt que dans le groupe
de l'objet, éteinte au lieu d'être retirée). Après correction : 25 lumières et
17 programmes constants, 0,4 ms par tir.

## Pistes non traitées

- **Décor animé hors lot.** Maillons de chaîne et dalles d'écran animent encore
  une opacité ou une position par maillage. Ils ne sont ni assez nombreux ni
  assez semblables pour justifier un nuanceur d'instance.
- **Élagage du bestiaire.** Les lots d'automates ne sont plus élagués du tout :
  c'est un gain net en combat, mais une dizaine d'appels de rendu de plus quand
  la salle est vide. Une sphère englobante recalculée par image le rendrait.
