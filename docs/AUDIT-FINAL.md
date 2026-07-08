# RAPPORT FINAL D'AUDIT AAA — « Wolfenstom3D / Iron Reich »

**Projet** : FPS raycaster steampunk WebGL (TypeScript + Three.js + Web Audio + Vite)
**Codebase** : `src/main.ts` (3913 lignes, monolithe) + `src/mapgen.ts` (664 lignes, module pur) + `src/style.css` (792 lignes) + `index.html`. 14 fichiers trackés, 47 commits, auteur unique (Tomi-Tom).
**Méthodologie** : Consolidation de 14 rapports d'agents spécialisés (État global, Production, Gameplay, Performance, Features, Bug hunting, Architecture, Ingénierie, Patterns, Code Quality, Maintainability, Graphics/Audio/UX, Save/Tests/Sécurité, IA/Physique). Chaque constatation est ancrée `fichier:ligne` et croisée entre agents pour dédupliquer et résoudre les conflits.

---

## A. SCORES CONSOLIDÉS /100

Calcul par pondération des 18 sous-scores reçus, regroupés en 13 catégories de pilotage.

| # | Catégorie | Score /100 | Sous-scores sources (poids) | Tendance |
|---|-----------|-----------|----------------------------|----------|
| 1 | **Engineering** | **38** | Ingénierie 38, Architecture 28 | Faible — monolithe, `strict:false`, 0 module |
| 2 | **Code Quality** | **42** | Code Quality 42, Patterns 30 | Faible — `any`, code mort (GRAVITY/vz, formatWeaponStats), dup buildLevel/menuScene |
| 3 | **Architecture** | **28** | Architecture 28 | Critique — 3913 lignes en 1 fichier, état global mutable |
| 4 | **Gameplay** | **57** | Gameplay 57 | Moyen — feel solide, mais contenu insuffisant (3 ennemis, 10 upgrades), pas de save |
| 5 | **AI** | **52** | IA 52, Physique 71 | Moyen — IA 3 états sans pathfinding, Sniper en melee, LOS pass-through-allies |
| 6 | **Graphics** | **72** | Graphics 72 | Bon — 6 biomes, décors, fog, lampes 5 comportements |
| 7 | **Audio** | **68** | Audio 68 | Bon — synthèse Web Audio, mais biome figé après niv 1 (bug H2) |
| 8 | **UX** | **62** | UX 62 | Moyen — HUD riche, mais `R — Reload` promis non implémenté |
| 9 | **Performance** | **28** | Performance 28 | Critique — 0 pooling, 0 instancing, dépassement MAX_LIGHTS probable |
| 10 | **Maintainability** | **38** | Maintainability 38 | Faible — setTimeout orphelins, TODO main.ts:3099, catch silencieux |
| 11 | **Scalability** | **35** | (Architecture 28 + Patterns 30 + Features) | Faible — 5 points d'édition pour ajouter 1 arme, `MAX_LEVEL=30` en dur |
| 12 | **Technical Debt** | **40** | (Maintainability 38 + Code Quality 42 + Ingénierie 38) | Modérée — monolithe, dup, magic numbers, code mort |
| 13 | **Production Readiness** | **52** | Production 52, Tests 12, Sécurité 52, Save 28 | Faible — 0 CI, 0 test, 0 release process, save HS uniquement |

### SCORE GLOBAL PONDÉRÉ : **48 / 100**

**Justification de la pondération.** Les catégories « bloquantes pour une release publique honnête » (Production Readiness, Performance, Architecture, Gameplay critique) sont surpondérées ; les catégories « qualités déjà-là » (Graphics, Audio) sont sous-pondérées car leur bon score ne compense pas les bugs player-facing. Le projet est un **MVP abouti, jouable, techniquement remarquable pour 4577 LOC**, mais **non prêt pour release publique corrigée** à cause de 4 bugs player-facing reproductibles (restart inheritance, fuites mémoire, audio biome figé, upgrade inopérant) + 0 CI + 0 test.

**Tendance.** Si les 5 correctifs P0 + CI minimale + tests mapgen sont appliqués (effort ~5 jours-homme), le score passe à **75-80/100** (release propre). Modularisation + InstancedMesh + contenu (ennemis/boss) → **85+/100**.

---

## B. RISK MATRIX — Bugs et risques Critiques + Hautes

| ID | Titre | Sévérité | Probabilité | Impact business | Fichier:ligne | État | Agents |
|----|-------|----------|-------------|------------------|---------------|------|--------|
| **C1** | `hitEnemy` sans guard `dead` → résurrection + double-kill | Critique | Haute (toute chaîne de barils) | Score illimité, leaderboard pollué | `src/main.ts:2414-2471` | Confirmé | Bug hunting |
| **C2** | `updateArena` schedule N `setTimeout` par frame → spawn exponentiel (jusqu'à 90 vagues) | Critique | Haute (toute arène nettoyée vite) | Progression bloquée, crash | `src/main.ts:3389-3418` | Confirmé | Bug hunting |
| **C3** | `explodeBarrel` setTimeout blesse le joueur après `clearLevel`/restart | Critique | Moyenne | Score corrompu, état forcé à `'dead'` depuis menu | `src/main.ts:1990-1993, 2915-2923` | Confirmé | Bug hunting |
| **C4** | `saveHighScore` appelé en boucle → pollution leaderboard | Critique | Moyenne (mort multi-hit) | localStorage saturé, doublons | `src/main.ts:2915-2923, 3198-3205` | Confirmé | Bug hunting |
| **C5** | `WEAPONS`/`CFG` mutés par upgrades, non reset au restart → run 2+ hérite des bonus | Critique | **100%** (reproduit à chaque 2e run) | Cheat involontaire, leaderboard faussé | `src/main.ts:3151-3161, 3807-3820` | Confirmé | Bug hunting + Patterns + État global + Features |
| **C6** | `closeWeaponSwap` ne set pas `pointerLockGrace` → auto-pause Safari/Firefox | Critique | Moyenne (Safari) | Blocage flux de jeu | `src/main.ts:2210-2244` | Confirmé | Bug hunting |
| **C7** | `audioCtx` créé au top-level sans user gesture → crash Safari iOS < 14.5 | Critique | Faible (vieux iOS) | Écran noir, jeu ne démarre pas | `src/main.ts:416` | Confirmé | Bug hunting + État global (P3.3) |
| **C8** | `changeFloor` soft-lock si `placeStairs` retourne `null` | Critique | Faible (maps petites) | Soft-lock, must restart | `src/main.ts:3072-3123`, `src/mapgen.ts:612-626` | Confirmé | Bug hunting |
| **C9** | Fuite mémoire GPU : `clearLevel`/`killEnemy` ne disposent pas geometry/material/textures clonées | Critique | **100%** (chaque run > 30 niv) | Crash WebGL sur sessions longues | `src/main.ts:784-794, 845, 854, 2427-2433, 2524-2536, 2831-2835` | Confirmé | Performance + État global (P3.1) + Bug hunting (H3, H4) |
| **C10** | `clearLevel` dispose les textures globales partagées (`wallMat.map`) → rendu cassé après level 2 | Critique | **100%** (mais Three re-upload implicite) | Rendu noir ou fragile | `src/main.ts:790, 409, 870` | Confirmé | Performance (P0 section 13) |
| **H1** | `collectPickup` ne marque pas health/ammo `collected` → spam message 60 Hz | Haute | **100%** (joueur full HP sur pickup) | Spam visuel permanent | `src/main.ts:2950-2973` | Confirmé | Bug hunting |
| **H2** | `nextLevel` ne rappelle pas `startAmbient` → audio biome figé sur niveau 1 | Haute | **100%** (run multi-biome) | Promesse README non tenue | `src/main.ts:3842-3858, 617` | Confirmé | Bug hunting + État global (P12.2) + Gameplay |
| **H3** | `killEnemy` ne dispose pas geometries/materials → fuite GPU | Haute | **100%** | Ralentissement progressif | `src/main.ts:2524-2536, 2831-2835` | Confirmé | Bug hunting (= C9) |
| **H4** | `hitEnemy` clone le material à chaque hit → fuite + GC spikes | Haute | **100%** (combat) | GC pauses en combat | `src/main.ts:2427-2433, 2895-2904` | Confirmé | Bug hunting (= C9) |
| **H5** | `spawnArenaWave` setTimeout non annulé → ennemis fantômes dans le menu | Haute | Moyenne | Ennemis invisibles menu, fuite | `src/main.ts:3404, 3367-3387` | Confirmé | Bug hunting |
| **H6** | `fadeTransition` setTimeout non annulé → `nextLevel` s'exécute après restart | Haute | Faible | État corrompu | `src/main.ts:3425-3431` | Confirmé | Bug hunting |
| **H7** | HUD dash cooldown hardcodé `/1.5` → barre fausse après upgrade FLASH STEP | Haute | **100%** (joueur prenant FLASH STEP) | HUD trompeur | `src/main.ts:2651, 3474` | Confirmé | Bug hunting |
| **H8** | Upgrade "PRESSURE TANK" cosmétique (`staminaMult` jamais lu) | Haute | **100%** (joueur choisissant l'upgrade) | Upgrade inutile, fausse promesse | `src/main.ts:3157, 3460-3465, 2644` | Confirmé | Bug hunting + État global (P8.1) + Gameplay + Features |
| **H9** | `weaponSwap` refille l'arme déjà possédée à 100% → exploit ammo infini niveau 1 | Haute | Faible (niveau handcrafted) | Exploit | `src/main.ts:2210-2229, 2960-2964` | Confirmé | Bug hunting |
| **H10** | Raycast IA auto-détecte l'ennemi tireur → comportement imprévisible à courte distance | Haute | Faible | IA erratique melee | `src/main.ts:2877-2879, 2297-2328` | Plausible | Bug hunting |
| **H11** | Pas de save mid-run pour 30 niveaux → mort = reset total | Haute (gameplay) | **100%** | Frustration extrême, abandon joueur | `src/main.ts:2925-2934` | Confirmé | Gameplay + Save |
| **H12** | 3 ennemis pour 30 niveaux → monotonie | Haute (gameplay) | **100%** | Rétention faible | `src/main.ts:1789-1793` | Confirmé | Gameplay + IA |
| **H13** | 0 CI/CD, 0 test, `vite build` ne typecheck pas → régressions silencieuses | Haute (production) | **100%** | Build cassé sur main possible | `package.json:6-10`, `tsconfig.json:6` | Confirmé | Production |

---

## C. PRIORITY MATRIX (ROI)

### Quick Wins (faible effort + haut impact)

| Action | Effort (h) | Impact | ROI | Fichier/livrable |
|--------|-----------|--------|-----|------------------|
| Fix C5 : sauver/restaurer `WEAPONS`/`CFG` originaux dans `initGameState` | 1 | Critique | **Élevé** | `src/main.ts:3807` |
| Fix C1 : guard `if (enemy.state === 'dead') return;` dans `hitEnemy` | 0.2 | Critique | **Élevé** | `src/main.ts:2414` |
| Fix C2 : flag `arenaState.wavePending` dans `updateArena` | 0.5 | Critique | **Élevé** | `src/main.ts:3389` |
| Fix C4 : guard `if (game.state === 'dead') return;` dans `playerDeath` | 0.1 | Critique | **Élevé** | `src/main.ts:2925` |
| Fix H8 : `player.maxStamina = 100 * game.staminaMult` partout | 0.5 | Élevé | **Élevé** | `src/main.ts:3463, 2644` |
| Fix H2 : `startAmbient(getBiome(game.level).name)` dans `nextLevel` | 0.1 | Élevé | **Élevé** | `src/main.ts:3842` |
| Fix H7 : `dashPct = 1 - dashCooldown / (1.5 * game.dashCdMult)` | 0.1 | Moyen | **Élevé** | `src/main.ts:2651` |
| Fix H1 : `p.collected = true` avant `return` dans `collectPickup` | 0.1 | Moyen | **Élevé** | `src/main.ts:2952, 2957` |
| Fix C6 : `pointerLockGrace = 1.0` avant `requestPointerLock` dans `closeWeaponSwap` | 0.1 | Élevé | **Élevé** | `src/main.ts:2243` |
| Fix C7 : try/catch + lazy-init `audioCtx` à la 1re user gesture | 1 | Élevé | **Élevé** | `src/main.ts:416` |
| Cleanup `setTimeout` orphelins : tracker IDs + `clearTimeout` dans `clearLevel` | 2 | Élevé | **Élevé** | `src/main.ts:1993, 2920, 3404, 3427, 3580-3595` |
| Corriger README : retirer `R — Reload` (non implémenté) ou l'implémenter | 0.2 | Faible | **Élevé** | `README.md:143` |
| Script `"typecheck": "tsc --noEmit"` + l'ajouter au build | 0.2 | Élevé | **Élevé** | `package.json:7` |
| CI GitHub Actions minimale (build + typecheck sur push) | 2 | Élevé | **Élevé** | `.github/workflows/ci.yml` (à créer) |
| Déploiement Vercel auto (auto-détecte Vite) | 0.5 | Élevé | **Élevé** | Vercel MCP |
| Map indexé `doors` par clé `"x,y"` (remplace `doors.find` O(n)) | 1 | Moyen (perf) | **Élevé** | `src/main.ts:2273, 2279` |
| Supprimer code mort (`GRAVITY`, `player.vz`, `formatWeaponStats`, `compareStats`) | 0.5 | Faible | Moyen | `src/main.ts:16, 150` |

**Total Quick Wins** : ~10 h pour 17 actions à ROI élevé.

### High-Impact Improvements (effort moyen + impact majeur)

| Action | Effort (h) | Impact | ROI |
|--------|-----------|--------|-----|
| Fix C9/C10 : `clearLevel` ne dispose que les assets locaux ; `killEnemy` traverse + dispose | 4 | Critique (stabilité longue session) | Élevé |
| Object pooling particules (pool de 150 meshes pré-alloués, shared geometry) | 8 | Critique (zéro alloc/frame en combat) | Élevé |
| Light budget system (K PointLights les plus proches, eye lights → sprites emissive) | 8 | Critique (évite crash shader `too many uniforms`) | Élevé |
| `InstancedMesh` pour murs (400 draw calls → 1) | 6 | Élevé (perf GPU) | Élevé |
| Spatial hash + DDA pour `raycast` (remplace O(steps × N_enemis)) | 8 | Élevé (-50 à -80% CPU raycast) | Élevé |
| Pool de damage numbers (atlas de chiffres + sprites recyclés) | 4 | Élevé (élimine canvas+texture/hit) | Élevé |
| Save mid-run + checkpoint par niveau (localStorage) | 8 | Critique (rétention) | Élevé |
| 3 niveaux de difficulté ajustable | 3 | Élevé (accessibilité) | Élevé |
| Ajouter 3 types d'ennemis + comportements IA par subtype (kiting sniper, charge grunt, circle hussar) | 12 | Critique (combat varié) | Élevé |
| Pathfinding IA (Dijkstra depuis joueur, reuse `bfsGraphDist` mapgen) | 8 | Élevé (IA crédible) | Élevé |
| Comportements IA spécialisés + fix Sniper en melee + LOS pass-through-allies | 4 | Élevé | Élevé |
| Menu settings (sensibilité, volume, FOV) persistés localStorage | 4 | Moyen | Moyen |
| Vitest + tests `mapgen.ts` (module pur, testable sans mock) | 6 | Élevé (filet mapgen) | Élevé |
| Tags SemVer + `release-please` + CHANGELOG.md | 3 | Moyen | Moyen |
| CONTRIBUTING.md + LICENSE file + lien `docs/superpowers` depuis README | 2 | Moyen | Moyen |
| Headshots pour Void Cannon (`updateProjectiles` calcule `hitY`) | 1 | Moyen | Élevé |
| State machine typée `type GameState = 'menu' \| ...` | 2 | Moyen (prévention bugs) | Élevé |
| Web Worker pour `generateMap` (débloque main thread) | 12 | Moyen (jank de chargement) | Moyen |
| Telemetry opt-in (events `run_start`, `death`, `upgrade_chosen`) | 4 | Moyen (balance data-driven) | Moyen |

### Big Bets (effort élevé + impact transformationnel)

| Action | Effort (h) | Impact | ROI |
|--------|-----------|--------|-----|
| Modularisation `main.ts` → `audio.ts`, `levelbuilder.ts`, `enemies.ts`, `weapons.ts`, `hud.ts`, `particles.ts`, `input.ts` (sections existent déjà) | 40 | Transformationnel (testabilité, parallélisation travail) | Moyen |
| `tsconfig strict: true` progressif par module | 24 | Élevé (sûreté types) | Moyen |
| Boss de biome tous les 5 niveaux (phases, patterns) | 24 | Transformationnel (climax, mémorable) | Moyen |
| GPU particles (`THREE.Points` + shader) | 16 | Élevé (-150 draw calls) | Moyen |
| Système de forge / mods d'arme brassables | 32 | Moyen (customisation profonde) | Faible |
| Co-op local asynchrone (« Heir Co-op ») | 24 | Faible | Faible |
| Backend scores serverless (Vercel) + leaderboard global | 12 | Moyen | Moyen |
| Support mobile/touch (joystick + drag look) | 16 | Élevé (audience x3) | Moyen |
| Système de mods par drop-in JS | 40 | Faible (sécurité) | Faible |
| Mutateurs de run (« Brass Modifiers ») style Hades | 8 | Élevé (rejouabilité x10 quasi-gratuit) | **Élevé** |

---

## D. CRITICAL BUGS CONSOLIDÉS (dédupliqués)

Conventions : **ID unique F-XX** (Final). Sources agents listées. `fichier:ligne` vérifié.

| ID | Titre | Sévérité | Fichier:ligne | Scénario (court) | Solution | Sources agents |
|----|-------|----------|---------------|------------------|----------|----------------|
| **F-01** | `hitEnemy` sans guard `dead` → résurrection + double-kill | Critique | `src/main.ts:2414-2471` | 2 barils en chaîne → 2e explosion rappelle `hitEnemy` sur ennemi déjà mort → `state='chase'` + `killEnemy` re-fire → score/kills doublés | `if (enemy.state === 'dead') return;` en tête de `hitEnemy` | Bug hunting C1 |
| **F-02** | `updateArena` schedule N `setTimeout` par frame → spawn exponentiel (jusqu'à 90 vagues) | Critique | `src/main.ts:3389-3418` | Arène nettoyée en 1 frame → `aliveInRoom===0` persiste 1.5s → 90 `setTimeout` programmés → 90 vagues | Flag `arenaState.wavePending=true` après setTimeout, reset dans `spawnArenaWave` | Bug hunting C2 |
| **F-03** | `explodeBarrel` setTimeout blesse joueur après `clearLevel`/restart | Critique | `src/main.ts:1990-1993, 2915-2923` | Baril en chaîne (200ms) → joueur meurt + restart → callback fire sur `barrels` reset → `damagePlayer` → `playerDeath` re-fire → `saveHighScore` double | Tracker IDs barils + `clearTimeout` dans `clearLevel`, ou guard `if (game.state !== 'playing') return` dans `explodeBarrel` | Bug hunting C3 |
| **F-04** | `saveHighScore` appelé en boucle → pollution leaderboard | Critique | `src/main.ts:2915-2923, 3198-3205` | Mort multi-hit (5 barils) → `playerDeath` × 5 → `saveHighScore` × 5 → 5 entrées leaderboard | `if (game.state === 'dead') return;` en tête de `playerDeath` | Bug hunting C4 |
| **F-05** | `WEAPONS`/`CFG` mutés par upgrades, non reset au restart → run 2+ hérite des bonus (cheat involontaire) | **Critique (P0)** | `src/main.ts:3151-3161, 3807-3820` | Run 1 : +25% dmg, +30 HP, +15% speed, +20% fire rate. Mort → `restartGame` → `initGameState` reset seulement `game.*` mais PAS `WEAPONS[i].damage/fireRate/ammoMax` ni `CFG.MAX_HEALTH/MOVE_SPEED`. Run 2 démarre boosté, et peut re-cumuler | Sauver `WEAPONS_ORIG = structuredClone(WEAPONS)` et `CFG_ORIG = {...CFG}` au chargement ; restaurer dans `initGameState` | Bug hunting C5 + Patterns + État global P17.1 + Features 3.1 |
| **F-06** | `closeWeaponSwap` ne set pas `pointerLockGrace` → auto-pause Safari/Firefox | Critique | `src/main.ts:2210-2244` | Pickup arme → swap → `requestPointerLock()` sans `pointerLockGrace=1.0` → `pointerlockchange` handler voit `!pointerLocked && state==='playing' && grace<=0` → `pauseGame()` immédiat | `pointerLockGrace = 1.0;` avant `requestPointerLock();` (comme les 3 autres callsites) | Bug hunting C6 |
| **F-07** | `audioCtx` créé au top-level sans user gesture → crash Safari iOS < 14.5 | Critique | `src/main.ts:416` | `new AudioContext()` au chargement module → sur vieux Safari, `TypeError` → module échoue → écran noir | try/catch + lazy-init `audioCtx` à la 1re user gesture (`btn-play` click) | Bug hunting C7 + État global P3.3 |
| **F-08** | `changeFloor` soft-lock si `placeStairs` retourne `null` | Critique | `src/main.ts:3072-3123`, `src/mapgen.ts:612-626` | Map avec peu de rooms non-spawn/exit/key → `stairUp`/`stairDown` null → joueur marche sur cellule 5 → `changeFloor(1)` → `targetStair` null → guard skip repositionnement → joueur stuck hors-map sur nouveau floor | Vérifier `stairUp`/`stairDown` non-null avant de placer cellule 5/6 dans `mapgen.ts`, OU repositionner au `playerStart` du nouveau floor | Bug hunting C8 |
| **F-09** | Fuite mémoire GPU : `clearLevel`/`killEnemy` ne disposent pas geometry/material/textures clonées | **Critique (P0)** | `src/main.ts:784-794, 845, 854, 2427-2433, 2524-2536, 2831-2835` | Chaque `buildLevel` clone `floorTex`/`ceilTex` (845, 854) — jamais disposés. `hitEnemy` clone material par hit (2429) — jamais disposé. `killEnemy` → `scene.remove(e.mesh)` (2835) — pas de `geometry.dispose()`/`material.dispose()`. Sur 30 niv × 30 ennemis = ~10 800 geometries leaked | (1) Dans `killEnemy`, `e.mesh.traverse(dispose geometry+material+map). (2) `clearLevel` : ne disposer que les assets locaux (pas `wallMat` global). (3) Stop cloner material dans `hitEnemy` → set `emissive` sur l'original | Performance P0 + État global P3.1/P12.1 + Bug hunting H3/H4 |
| **F-10** | `clearLevel` dispose les textures globales partagées (`wallMat.map = wallTexture`) → rendu cassé après level 2 | Critique | `src/main.ts:790, 409, 870` | `clearLevel` traverse les murs (qui utilisent `wallMat` global) → `child.material.map.dispose()` dispose `wallTexture` global → prochain `buildLevel` utilise texture disposée → rendu noir/fragile | Séparer dispose assets globaux vs locaux ; tracker seulement les matériaux créés localement | Performance (section 13) |
| **F-11** | `collectPickup` ne marque pas health/ammo `collected` → spam message 60 Hz | Haute | `src/main.ts:2950-2973` | Joueur full HP sur pickup health → `return` sans `p.collected = true` → `updatePickups` re-détecte proximité 60 Hz → `showMessage('+25 HEALTH')` reset timer 2.5s en permanence | `p.collected = true;` avant chaque `return` (health ET ammo) | Bug hunting H1 |
| **F-12** | `nextLevel` ne rappelle pas `startAmbient` → audio biome figé sur niveau 1 | Haute | `src/main.ts:3842-3858, 617` | Run démarre Foundry (niv 1) → `startAmbient('Foundry')`. Niv 5 (Laboratory) → `nextLevel` ne rappelle pas `startAmbient` → 3 `setInterval` Foundry continuent → joueur entend Foundry pendant toute la run | `startAmbient(getBiome(game.level).name)` dans `nextLevel` après `game.level++` | Bug hunting H2 + État global P12.2 + Gameplay |
| **F-13** | `spawnArenaWave` setTimeout non annulé → ennemis fantômes dans le menu | Haute | `src/main.ts:3404, 3367-3387` | Arène active, `setTimeout(spawnArenaWave, 1500)` programmé → joueur meurt + restart → callback fire sur `room` stale ref → `spawnEnemy` ajoute à `enemies` vide + `scene.add` dans scène menu | Tracker setTimeout ID dans `arenaState` + `clearTimeout` dans `clearLevel`/`playerDeath` | Bug hunting H5 |
| **F-14** | `fadeTransition` setTimeout non annulé → `nextLevel` s'exécute après restart | Haute | `src/main.ts:3425-3431` | Fade 400ms démarré → utilisateur restart pendant le fade → callback `nextLevel` fire après reset → `game.level++`, `currentMapData` modifié | Tracker timeout ID + annuler dans `clearLevel`/`restartGame` | Bug hunting H6 |
| **F-15** | HUD dash cooldown hardcodé `/1.5` → barre fausse après FLASH STEP | Haute | `src/main.ts:2651, 3474` | Upgrade FLASH STEP → `dashCdMult=0.6` → vrai cooldown `1.5×0.6=0.9s`. HUD calcule `dashPct = 1 - dashCooldown/1.5` → à `dashCooldown=0.9`, affiche 40% au lieu de 0% | `const dashMax = 1.5 * (game.dashCdMult || 1); dashPct = 1 - dashCooldown/dashMax;` | Bug hunting H7 |
| **F-16** | Upgrade "PRESSURE TANK" cosmétique (`staminaMult` jamais lu) | Haute | `src/main.ts:3157, 3460-3465, 2644` | Upgrade set `game.staminaMult=1.5` mais `player.stamina=Math.min(100, ...)` hardcodé partout → upgrade inutile | `player.maxStamina = 100 * (game.staminaMult || 1)` ; remplacer `Math.min(100, ...)` par `Math.min(player.maxStamina, ...)` ; HUD `width = (stamina/maxStamina*100)%` | Bug hunting H8 + État global P8.1 + Gameplay + Features 3.1 |
| **F-17** | `weaponSwap` refille arme déjà possédée à 100% → exploit ammo infini niveau 1 | Haute | `src/main.ts:2210-2229, 2960-2964` | Niveau 1 handcrafted place arme 1 à `(3,7)` indépendamment de `weaponsDropped`. Mort + restart → `weaponsDropped` reset → arme 1 respawn → joueur marche dessus → `closeWeaponSwap(true)` → `player.ammo[wid]=WEAPONS[wid].ammoMax` (2217) même si déjà possédée | Dans `closeWeaponSwap`, seulement refill si `!player.weapons[wid]` avant ligne 2215 | Bug hunting H9 |
| **F-18** | Raycast IA auto-détecte l'ennemi tireur → comportement imprévisible à courte distance | Haute (plausible) | `src/main.ts:2877-2879, 2297-2328` | Ennemi à `dist<0.5` → raycast part de `e.x` → 1er step trouve `e` lui-même (`hit.enemy===e`) → condition `hit.enemy!==e` fragile | Passer `ignoreEnemy=e` à `raycast` | Bug hunting H10 + IA |
| **F-19** | Pas de save mid-run pour 30 niveaux → mort = reset total | Haute (gameplay) | `src/main.ts:2925-2934` | Mort niv 28 → run 45-90 min perdu → frustration extrême → abandon | Save entre niveaux (localStorage : level, health, weapons, ammo, upgrades, score) + checkpoint début de niveau | Gameplay + Save |
| **F-20** | 3 ennemis pour 30 niveaux → monotonie critique | Haute (gameplay) | `src/main.ts:1789-1793` | Joueur affronte mêmes 3 types niv 1 à 30, seuls chiffres changent. DOOM 1993 avait 11 types pour 36 niv | 6-8 types min (tank, swarm, sniper, healer, kamikaze, bouclier) + 1 boss tous les 5 niv | Gameplay + IA |
| **F-21** | `setTimeout` orphelins (barils, arènes, damage flash, blackout, fade) → race conditions | Haute | `src/main.ts:1993, 2920, 3404, 3427, 3580-3595` | Tous les `setTimeout` peuvent fire après `clearLevel`/`restartGame` sur état réinitialisé → dangling refs, état corrompu | Tracker IDs dans `pendingTimers` array + `clearTimeout` dans `clearLevel` ; OU migrer vers timers dt-driven dans `update` | Bug hunting + Maintainability + Features 17.2 |
| **F-22** | `combo` non reset entre niveaux → carry-over non intentionnel | Moyenne | `src/main.ts:184-202, 3842-3858` | Combo ×5 à l'exit → persiste au niveau suivant → si kill dans les 3s, garde ×5 | `combo = { count:0, timer:0, multiplier:1 }` dans `nextLevel` | Bug hunting M7 |
| **F-23** | Div par zéro possible dans `moveWithCollision` (`len=0`) | Moyenne | `src/main.ts:3488-3489` | Si `moveX=moveZ=0` → `len=0` → `moveX/=len` = NaN → position corrompue | `if (len > 0) { moveX/=len; moveZ/=len; }` | Bug hunting M1 |
| **F-24** | Code mort : `CFG.GRAVITY`, `player.vz`, `player.z` (pas de saut/gravité) | Faible | `src/main.ts:16, 150, 1781-1782` | `player.z=CFG.PLAYER_HEIGHT` set une fois, jamais modifié. `vz`/`GRAVITY` jamais lus | Supprimer OU implémenter saut (feature « Steam Vent » Features 19.3) | Code Quality + Bug hunting F1 + Features |
| **F-25** | `MAX_LEVEL=30` mais 31 niveaux joués (off-by-one) | Faible | `src/main.ts:122, 3136` | `levelComplete` check `game.level >= MAX_LEVEL` (30). Niv 29 (index 0) joué, complété → `nextLevel` incrémente à 30 → `buildLevel(30)` → niv 30 joué → 30>=30 → win. Donc 31 niveaux (0 à 30) | Soit `MAX_LEVEL=29`, soit `levelComplete` check `>= MAX_LEVEL - 1` | Bug hunting M6 |
| **F-26** | `doors.find` O(n) dans hot paths (collision, minimap, raycast) | Moyenne (perf) | `src/main.ts:2273, 2279, 2727, 2740, 2761` | `isWalkable` ×12/frame + minimap ×3/tile → ~500 `find`/frame sur 100 portes | `Map<string, Door>` indexé par `"x,y"` | Performance P0 + Bug hunting F2 |
| **F-27** | Clé string dans `furnitureGridKey` alloue string/lookup → GC pressure | Faible (perf) | `src/main.ts:1920` | `Math.floor(wx/T) + ',' + Math.floor(wz/T)` à chaque `isWalkable` → milliers d'alloc string/frame | Clé numérique `gx * 100000 + gz` | Performance P1 |
| **F-28** | `damageFlash` setTimeout race — flash du 3e hit effacé par le 1er | Faible | `src/main.ts:2919-2920` | 2 hits en 50ms → 2 setTimeout. 3e hit à 99ms → opacity=0.3. À 100ms, 1er setTimeout remet à 0 → flash 3e effacé | Tracker setTimeout ID + clear avant nouveau | Bug hunting M9 |
| **F-29** | Dépassement probable de MAX_LIGHTS (~57 PointLight simultanées pire cas) | **Critique (perf)** | `src/main.ts:946, 1097, 1277, 1419, 1466, 1804, 1952, 2366` | 20 lampes + 1 exit + 2 stairs + ~15 crystal/vent/rune/crack + ~12 eye lights ennemis + 5 barrels + 1 key + 1 muzzle = ~57 lights → shader `too many uniforms` / slowdown massif | Light budget system (K lights les plus proches) ; eye lights → sprites emissive | Performance P0 (section 4) |
| **F-30** | Triple nommage repo/package/remote (`iron-reich`/`Wolfenstom3D`/`Wolfenstom`) | Faible (production) | `package.json:2`, `README.md:107`, remote `Wolfenstom.git` | Aucun ne matche → identité floue, packaging/recherche cassés | Aligner sur un nom canonique dans `package.json` + remote + README | Production |
| **F-31** | Pas de fallback WebGL avant `new THREE.WebGLRenderer` | Haute | `src/main.ts:234` | Navigateurs sans WebGL2 → écran noir sans message | Détection `renderer.capabilities` + message HTML fallback | État global P3.3 |
| **F-32** | Aucun gestionnaire d'erreur global (1 try/catch dans tout le code) | Haute | `src/main.ts` (global) | Une exception dans `animate`/`buildLevel` → écran blanc silencieux | `window.addEventListener('error')` + try/catch dans `animate` + écran d'erreur visible | État global P3.2 |
| **F-33** | `Math.random()` non seedé → bugs non reproductibles | Faible | `mapgen.ts:51`, `main.ts` (global) | Bug sur niveau spécifique non reproductible ; pas de seed sharing | PRNG seedable (mulberry32) + graine affichée + `?seed=12345` URL | État global P12.4 + Features 12.2 |
| **F-34** | `weaponsDropped` non reset correctement → pickups vides après 3 armes | Moyenne | `src/main.ts:2216, 3810` | Après 3 armes obtenues, `treasure` rooms continuent de spawn des pickups vides de sens | Reset + conditionner spawn sur `weaponsDropped.length < WEAPONS.length` | Gameplay + Bug hunting 16 |

---

## E. RECOMMENDED REFACTORS (roadmap)

Classés par priorité (effort / bénéfice / dépendances).

| # | Refactor | Effort (h) | Bénéfice | Dépendances | Priorité |
|---|----------|-----------|----------|-------------|----------|
| R1 | **Modularisation `main.ts`** → `audio.ts`, `levelbuilder.ts`, `enemies.ts`, `weapons.ts`, `hud.ts`, `particles.ts`, `input.ts`, `gameflow.ts` (les 39 sections existent déjà, refactor mécanique) | 40 | Transformationnel (testabilité, lisibilité, parallélisation travail, merge conflicts éliminés) | Aucune (sections déjà balisées) | P1 |
| R2 | **GameState typé** : `type GameState = 'menu' \| 'briefing' \| 'playing' \| 'paused' \| 'dead' \| 'levelComplete' \| 'upgrading' \| 'swapping' \| 'win'` + interface `Game` typée (remplacer `Record<string, any>`) | 8 | Prévention bugs transitions illicites, autocomplétion IDE | R1 (idéalement) | P1 |
| R3 | **Object pooling particules** : pool de 150 meshes pré-alloués, shared `SphereGeometry` + `MeshBasicMaterial` cloné une fois, per-particle `opacity` via `onBeforeRender` | 8 | Zéro allocation/frame en combat, GC pauses éliminées | Aucune | P0 |
| R4 | **`InstancedMesh` pour murs** : un seul `InstancedMesh` pour tous les murs partageant `wallGeo`/`wallMat` | 6 | 400 draw calls → 1, GPU submit-bound résolu | Aucune | P0 |
| R5 | **Light budget system** : plafonner eye lights ennemis à N proches du joueur, K lights les + influentes actives, eye lights → sprites emissive | 8 | FPS stable, évite crash shader `too many uniforms` | Aucune | P0 |
| R6 | **Spatial hash + DDA pour `raycast`** : DDA sur grille de la map + `Map<string, Enemy[]>` mis à jour quand ennemis bougent | 8 | -50 à -80% CPU raycast, tirs stables sur gros paquets | Aucune | P0 |
| R7 | **Map indexé `doors`** : `Map<string, Door>` clé `"x,y"` (remplace `doors.find` O(n)) | 1 | O(1) lookups (minimap, collision) | Aucune | P0 |
| R8 | **Fix `clearLevel` dispose assets locaux uniquement** : tracker meshes de niveau dans `levelMeshes` array, dispose en O(N_meshes) sans `scene.traverse`, ne pas disposer `wallMat.map` global | 4 | Stabilité longue session + évite rendu cassé | F-09, F-10 | P0 |
| R9 | **Cleanup `setTimeout` orphelins** : `pendingTimers` array + `clearTimeout` dans `clearLevel` ; OU migrer vers timers dt-driven dans `update` (recommandé) | 4 | Évite dangling timers, état corrompu | F-03, F-13, F-14, F-21 | P0 |
| R10 | **Partage matériaux ennemis par subtype** : `enemyMats[subtype] = { body, head, leg, ... }` global partagé | 3 | Moins de VRAM, moins de state changes | Aucune | P1 |
| R11 | **Partage `floorTexture`/`ceilingTexture`** (pas de clone par build) : `repeat` set une fois globalement | 1 | Élimine re-upload GPU à chaque build | Aucune | P1 |
| R12 | **`tsconfig strict: true`** progressif par module | 24 | Sûreté types réelle, détection précoce | R1 (modules isolés) | P2 |
| R13 | **Pool de damage numbers** : atlas de chiffres 0-9 pré-rendu + sprites recyclés (remplace `document.createElement('canvas')` + `CanvasTexture` par hit) | 4 | Élimine canvas+texture/hit, GC churn | Aucune | P1 |
| R14 | **Web Worker pour `generateMap`** : module `mapgen.ts` pur déjà isolé, transférer map sérialisable | 12 | Débloque main thread au changement de niveau | Aucune | P1 |
| R15 | **Merge décor par type** : `mergeGeometries` par type (tous les pipes en un mesh, tous les gears en un, etc.) | 8 | -1000 draw calls de décor | Aucune | P1 |
| R16 | **GPU particles** (`THREE.Points` + `BufferGeometry` animé en shader) | 16 | -150 draw calls | R3 (pool) | P2 |
| R17 | **LOD ennemis** : `THREE.LOD` ou swap de mesh au-delà de 20 unités | 6 | Moins de vertex/draw lointain | R10 (matériaux partagés) | P2 |
| R18 | **Centraliser palette couleurs par biome** : remplacer 109 magic colors hex par constantes `BIOME_*_COLOR` | 3 | Cohérence visuelle, évolutivité | Aucune | P2 |
| R19 | **Extraire `buildFloor/walls/lamps` partagés** entre `buildLevel` et `buildMenuScene` (~60 lignes dupliquées) | 2 | DRY | R1 | P2 |
| R20 | **`changeFloor` accepter `mapData + floorIdx`** (supprimer le refactor TODO in situ ligne 3099) | 3 | Clarté, supprime dette explicite | Aucune | P2 |
| R21 | **State machine explicite** (XState-lite ou switch-case centralisé) pour transitions `game.state` | 6 | Prévention bugs transitions, lisibilité | R2 | P2 |
| R22 | **Config-driven balance** : extraire `WEAPONS`, `ENEMY_TYPES`, `ALL_UPGRADES`, `CFG` dans `balance.json` chargé au démarrage | 6 | Itération live sans rebuild, feature flags | R2 | P3 |

---

## F. RECOMMENDED NEW FEATURES (roadmap)

Top 18 features du rapport Feature discovery, classées par ROI (effort / impact).

| # | Feature | Effort (h) | Impact | Priorité | Source |
|---|---------|-----------|--------|----------|--------|
| 1 | **Fix upgrade `stamina` morte + rareté/exclusion** (`rarity: common/rare/epic`, `offeredThisRun: Set`) | 2 | Élevé | P0 | Features 3.1 (= F-16) |
| 2 | **Comportements IA par subtype** : Snipers kiting 8-12u, Grunts charge melee (×2 dmg <2u), Hussars circle | 4 | Élevé | P0 | Features 4.4 |
| 3 | **Frag grenade « Brass Pineapple »** (touche `Q`, reuse `explodeBarrel` + `spawnProjectile`, limite 3/niveau) | 3 | Élevé | P1 | Features 2.3 |
| 4 | **Headshots pour Void Cannon** (1 ligne dans `updateProjectiles` : `hitY` comme `raycast`) | 1 | Moyen | P1 | Features 2.2 |
| 5 | **Auto-pickup aimant « Brass Magnet »** (à <3u, pickup glisse vers joueur ; 3 lignes dans `updatePickups`) | 1 | Moyen | P1 | Features 6.2 |
| 6 | **Leaderboard in-game** (lire `localStorage` au splash, écran scores depuis menu ; `saveHighScore` déjà écrit) | 2 | Élevé | P1 | Features 12.3 |
| 7 | **Seed partage** (`?seed=12345` URL fixe RNG via LCG seedable) | 3 | Élevé (viralité communauté) | P1 | Features 12.2 |
| 8 | **Mutateurs de run** (« Brass Modifiers » : 3 modificateurs au choix style Hades, multiplicateurs de score) | 4 | Élevé (rejouabilité ×10 quasi-gratuit) | P1 | Features 20.1 |
| 9 | **Mode « Iron Descent » infini** après `MAX_LEVEL` (scaling ×1.2/niveau, leaderboard séparé) | 2 | Élevé (endgame auto-généré) | P1 | Features 11.1 |
| 10 | **Daily seed** (seed fixe par jour, leaderboard du jour) | 4 | Élevé (rétention quotidienne) | P1 | Features 11.2 |
| 11 | **Aether Echo (bullet-time sur headshot combo)** : `multiplier` réduit `timeScale` de 5% (max -40%), 1 multiplicateur `dt` dans `update` | 2 | Élevé (signature gameplay unique) | P1 | Features 19.1 |
| 12 | **Boss de biome « Ironclad Wardens »** tous les 5 niveaux (phases `charge/volley/summon`, 500-1500 HP, reuse `ENEMY_TYPES` + `arenaState`) | 24 | Transformationnel (climax) | P2 | Features 4.1 |
| 13 | **IA pathfinding par flows** (Dijkstra précomputée depuis joueur, reuse `bfsGraphDist` mapgen L221 + steering) | 8 | Élevé (IA crédible, moins bête) | P2 | Features 4.2 |
| 14 | **Persistance inter-run « Heirloom Cog »** (1 upgrade mineur conservé dans `localStorage`, appliqué au prochain run) | 4 | Élevé (meta-progression roguelite) | P1 | Features 3.3 |
| 15 | **Menu settings** (sensibilité, volume SFX/ambient, FOV, persistance localStorage) | 4 | Moyen (standard attendu) | P1 | Features 6.1 |
| 16 | **Cartes à points d'intérêt « Brass Map »** (pickup « carte » révèle salles non visitées sur minimap, reuse `rooms` mapgen) | 2 | Moyen (récompense exploration) | P2 | Features 7.2 |
| 17 | **Steam Overclock** (maintenir clic droit accumule vapeur, relâcher = tir surchargé +50% dmg, surchauffe 1.5s) | 6 | Moyen (profondeur tactique) | P2 | Features 1.1 |
| 18 | **Backend scores serverless (Vercel)** : `POST /api/score` + `GET /api/leaderboard` (KV ou Postgres), fetch opt-in | 8 | Moyen (leaderboard global persistant) | P2 | Features 21.1 |

---

## G. OPTIMIZATION ROADMAP

Top 10 optimisations (Performance + Features), classées par impact perf.

| # | Optimisation | Effort (h) | Impact perf | Priorité | Fichier/livrable |
|---|--------------|-----------|-------------|----------|------------------|
| 1 | **`InstancedMesh` pour murs** (400 draw calls → 1) | 6 | **Critique** (GPU submit-bound résolu) | P0 | `src/main.ts:870` |
| 2 | **Object pooling particules** (zéro alloc/frame en combat) | 8 | **Critique** (GC pauses éliminées) | P0 | `src/main.ts:2333` |
| 3 | **Light budget system** (K PointLights les + proches, eye lights → sprites emissive) | 8 | **Critique** (évite crash shader) | P0 | `src/main.ts:946, 1804` |
| 4 | **Spatial hash + DDA pour `raycast`** (remplace O(steps × N_enemis)) | 8 | **Élevé** (-50 à -80% CPU raycast) | P0 | `src/main.ts:2297` |
| 5 | **Map indexé `doors`** (O(1) au lieu de O(n) dans collision/minimap/raycast) | 1 | **Élevé** (500 `find`/frame → 0) | P0 | `src/main.ts:2273, 2727` |
| 6 | **Fix `clearLevel`** : ne disposer que les assets locaux (évite rendu cassé) + disposer ennemis morts dans `killEnemy` | 4 | **Élevé** (stabilité longue session) | P0 | `src/main.ts:784, 2524` |
| 7 | **Partage matériaux ennemis par subtype** (au lieu de ~10 matériaux uniques par ennemi) | 3 | **Moyen** (moins de VRAM/state changes) | P1 | `src/main.ts:1798-1819` |
| 8 | **Merge décor par type** (tous les pipes en 1 mesh, etc.) | 8 | **Moyen** (-1000 draw calls) | P1 | `src/main.ts:1003-1308` |
| 9 | **GPU particles** (`THREE.Points` + shader, -150 draw calls) | 16 | **Moyen** | P2 | `src/main.ts:3001` |
| 10 | **Web Worker pour `generateMap`** (débloque main thread au chargement de niveau) | 12 | **Moyen** (jank de chargement) | P1 | `src/mapgen.ts:629` |

**Bonus perf (effort trivial)** :
- Clé numérique pour `furnitureGridKey` (remplace string alloc) — `src/main.ts:1920`
- `camera.far` 100 → 60 (plus de frustum cull) — `src/main.ts:245`
- Lampes hors FOV : `frustumCulled` flag — `src/main.ts:956`
- `performance.now()` au lieu de `Date.now()` pour `frameNow` (précision) — `src/main.ts:3441`
- Activer `renderer.info` pour mesurer draw calls en dev — instrumentation

---

## H. TECHNICAL DEBT ROADmap

| Dette | Priorité | Effort (h) | Solution |
|-------|----------|-----------|----------|
| **Monolithe `main.ts` 3913 lignes** (39 systèmes en 1 fichier, merge conflicts, non-testable) | P1 | 40 | Modularisation R1 (sections existent déjà) |
| **`tsconfig.json:6 strict: false`** (types cosmétiques, `vite build` ne typecheck pas via esbuild) | P2 | 24 | `strict: true` progressif par module R12 |
| **13 occurrences `any`/`Record<string,any>`/`as any`** (`game` non typé, propriétés dynamiques) | P1 | 8 | Interface `Game` typée R2 |
| **109 magic numbers hex couleurs** (`0x444444`, `0x222222` en dur dans level builder) | P2 | 3 | Centraliser palette par biome R18 |
| **`setTimeout` orphelins** (barils, arènes, damage flash, blackout, fade — 9 occurrences) | P0 | 4 | Tracker IDs + `clearTimeout` dans `clearLevel` OU timers dt-driven R9 |
| **Code mort** : `CFG.GRAVITY`, `player.vz`, `player.z` (pas de saut), `formatWeaponStats`, `compareStats` (jamais appelés) | P2 | 0.5 | Supprimer OU implémenter (feature Steam Vent 19.3) |
| **Duplication `buildLevel`/`buildMenuScene`** (~60 lignes : sol/plafond/murs identiques) | P2 | 2 | Extraire `buildFloor/walls/lamps` partagés R19 |
| **Duplication nudge anti-furniture** (`main.ts:1696` spawn + `main.ts:3376` arena) | P3 | 0.5 | Fonction `nudgeFromFurniture(x, z)` |
| **`changeFloor` contient refactor TODO in situ** (`main.ts:3099` « Actually let's refactor... For now ») | P2 | 3 | Faire accepter `mapData + floorIdx` à `buildLevel` R20 |
| **Plans `docs/superpowers` référencés par n° de ligne** (obsolètes après 1 commit) | P3 | 1 | Référencer par nom de section/constante |
| **Commentaire "Cap lamps at 40" mais code cap à 20** (`main.ts:945-948`) | P3 | 0.1 | Corriger le commentaire |
| **State machine `game.state` implicite** (chaînes brutes lues à 20 endroits) | P1 | 6 | Union littérale typée R2 + state machine explicite R21 |
| **`Math.random()` non seedé** (bugs non reproductibles) | P3 | 2 | PRNG seedable (mulberry32) F-33 |
| **`child: any` dans `scene.traverse`** (hérité du JS, 3 occurrences) | P2 | 1 | Typer `THREE.Object3D` |
| **Triple nommage** repo/package/remote (`iron-reich`/`Wolfenstom3D`/`Wolfenstom`) | P2 | 0.5 | Aligner nom canonique F-30 |
| **Pas de CONTRIBUTING/coding standards outillés** (pas de ESLint/Prettier/EditorConfig) | P2 | 3 | ESLint + Prettier + `.editorconfig` + Husky pre-commit |

---

## I. PRODUCTION ROADMAP

### Étape 1 — CI/CD (0/100 → 80/100) — P1, ~3 h
- Créer `.github/workflows/ci.yml` : `npm ci && npm run typecheck && npm run build` sur chaque push/PR.
- Ajouter script `"typecheck": "tsc --noEmit"` dans `package.json:7`.
- Ajouter `"engines": {"node": ">=18"}` dans `package.json`.
- Activer branch protection `main` sur GitHub (require PR + status checks).

### Étape 2 — Tests (12/100 → 60/100) — P1, ~8 h
- Installer Vitest (`devDependencies`).
- Tests unitaires `mapgen.ts` (module pur, testable sans mock) : `generateMap` produit map valide, `validate` BFS atteignabilité, `fallbackMap` toujours défini, `placeStairs` non-null.
- Tests E2E Playwright : charge la page, démarre partie, vérifie absence d'erreur console, joue 1 niveau.
- Ajouter script `"test": "vitest"` + `"test:e2e": "playwright test"`.

### Étape 3 — Release/Versioning (15/100 → 75/100) — P2, ~3 h
- `npm version patch/minor/major` + `git tag v1.0.0` à chaque release.
- Installer `release-please` (lit les conventional commits existants → génère CHANGELOG.md + tag auto).
- Badge README version dynamique via shields.io `/package.json/v` (remplace badge hardcoded `VERSION-1.0.0`).

### Étape 4 — Déploiement — P1, ~1 h
- Connecter repo à Vercel (auto-détecte Vite, auto-deploy `dist/` sur push `main` = production, sur PR = preview URL).
- Configurer `base: './'` dans `vite.config.js` si déploiement sous-path.
- Ajouter `build.target: 'es2020'`, `rollupOptions.output.manualChunks` (split three.js), `chunkSizeWarningLimit`, `build.sourcemap: 'hidden'` (prod debug).

### Étape 5 — Documentation/Onboarding — P2, ~3 h
- Créer `CONTRIBUTING.md` (setup, conventions commit, lint, tests, branches).
- Créer fichier `LICENSE` (MIT/Apache OU « All Rights Reserved » explicite — actuellement ambigu pour repo public).
- Ajouter section « Documentation interne » dans README pointant vers `docs/superpowers/`.
- Corriger URL clone README (`Wolfenstom3D.git` → remote réel `Wolfenstom.git`) F-30.
- Créer `ARCHITECTURE.md` documentant le monolithe comme choix assumé + roadmap modularisation.

### Étape 6 — Coding Standards — P2, ~4 h
- Installer ESLint (`@typescript-eslint/eslint-plugin`) + Prettier + `.editorconfig`.
- Ajouter Husky + lint-staged : `tsc --noEmit && eslint --fix` sur fichiers staged.
- `commitlint` + `@commitlint/config-conventional` + hook `commit-msg`.

### Étape 7 — Nommage — P2, ~0.5 h
- Aligner nom canonique : `package.json:2` `"name"`, remote GitHub, README URL clone (F-30).

---

## J. RELEASE READINESS CHECKLIST

Bloquants à corriger **avant** release publique. Effort total estimé : **~45 h (5-6 jours-homme)** pour release propre ; **~10 h (1-2 jours)** pour release « beta privée » (P0 uniquement).

| # | Bloquant | Effort (h) | Priorité | Statut |
|---|----------|-----------|----------|--------|
| 1 | Fix F-05 (upgrades persistis → cheat restart) | 1 | P0 | À faire |
| 2 | Fix F-01 (hitEnemy guard dead) | 0.2 | P0 | À faire |
| 3 | Fix F-02 (updateArena spawn exponentiel) | 0.5 | P0 | À faire |
| 4 | Fix F-04 (playerDeath guard dead) | 0.1 | P0 | À faire |
| 5 | Fix F-09 + F-10 (fuites mémoire + clearLevel assets locaux) | 4 | P0 | À faire |
| 6 | Fix F-16 (PRESSURE TANK inopérant) | 0.5 | P0 | À faire |
| 7 | Fix F-12 (audio biome figé) | 0.1 | P0 | À faire |
| 8 | Fix F-06 (pointerLockGrace closeWeaponSwap) | 0.1 | P0 | À faire |
| 9 | Fix F-07 (audioCtx lazy-init) | 1 | P0 | À faire |
| 10 | Fix F-21 (cleanup setTimeout orphelins) | 4 | P0 | À faire |
| 11 | Fix F-11 (collectPickup collected) | 0.1 | P0 | À faire |
| 12 | Fix F-15 (HUD dash cooldown) | 0.1 | P0 | À faire |
| 13 | Fix F-03 (explodeBarrel guard) | 0.5 | P0 | À faire |
| 14 | Gestionnaire d'erreur global (F-32) | 2 | P1 | À faire |
| 15 | Fallback WebGL (F-31) | 2 | P1 | À faire |
| 16 | CI GitHub Actions minimale | 2 | P1 | À faire |
| 17 | Script `typecheck` | 0.2 | P1 | À faire |
| 18 | Déploiement Vercel auto | 0.5 | P1 | À faire |
| 19 | Tests Vitest `mapgen.ts` | 6 | P1 | À faire |
| 20 | Tests E2E Playwright (smoke) | 6 | P1 | À faire |
| 21 | CONTRIBUTING + LICENSE | 2 | P2 | À faire |
| 22 | Tags SemVer + release-please | 3 | P2 | À faire |
| 23 | Captures d'écran README | 2 | P2 | À faire |
| 24 | Corriger README (`R — Reload`) | 0.2 | P0 | À faire |
| 25 | Fix F-08 (changeFloor soft-lock) | 1 | P1 | À faire |
| 26 | Fix F-29 (light budget system) | 8 | P1 (perf critique) | À faire |
| 27 | Fix F-19 (save mid-run) | 8 | P1 (gameplay) | À faire |

**Total release propre** : ~52 h (~6.5 jours-homme).
**Total beta privée (P0 seulement, items 1-13, 24)** : ~12 h (~1.5 jours-homme).

---

## K. DEVELOPMENT TIMELINE (phases)

### Phase 1 — Critical Bugs Hotfix (P0) — **2 jours**
**Livrables** : F-01, F-02, F-03, F-04, F-05, F-06, F-07, F-08, F-09, F-10, F-11, F-12, F-15, F-16, F-21, F-24 (README R).
**Effort** : ~14 h. **Résultat** : bugs player-facing critiques éliminés, jeu stable sur sessions longues, leaderboard honnête.

### Phase 2 — Performance & Memory (P0/P1) — **4 jours**
**Livrables** : R3 (pooling particules), R4 (InstancedMesh murs), R5 (light budget), R6 (spatial hash raycast), R7 (Map doors), R8 (clearLevel assets locaux), R10 (matériaux ennemis partagés), R11 (texture floor/ceil partagée), F-29 (light budget).
**Effort** : ~46 h. **Résultat** : FPS stable, zéro fuite mémoire, draw calls divisés par 10, raycast -60%.

### Phase 3 — Content & Balance (P1) — **6 jours**
**Livrables** : 3 nouveaux types d'ennemis + comportements IA par subtype (F-20), 1 boss de biome, save mid-run (F-19), 3 niveaux de difficulté, rééquilibrage 3 armes (pistol viable), plafonnement taille maps, scaling ennemi par paliers (par biome), unlocks méta inter-runs (Heirloom Cog), headshots Void Cannon, auto-pickup aimant, leaderboard in-game, mutateurs de run.
**Effort** : ~50 h. **Résultat** : combat varié, rétention forte, accessibilité large.

### Phase 4 — Production/CI (P1/P2) — **2 jours**
**Livrables** : CI GitHub Actions, script `typecheck`, déploiement Vercel, Vitest + tests `mapgen.ts`, E2E Playwright smoke, tags SemVer + release-please + CHANGELOG, CONTRIBUTING + LICENSE, lien `docs/superpowers` depuis README, ESLint + Prettier + Husky, correction nommage (F-30), captures d'écran.
**Effort** : ~20 h. **Résultat** : production readiness 52 → 80, filet de sécurité, releases traçables.

### Phase 5 — Features (P1/P2) — **5 jours**
**Livrables** : seed partage (`?seed=`), daily seed, mode « Iron Descent » infini, Aether Echo (bullet-time), frag grenade, Steam Overclock, menu settings, persistance inter-run, backend scores serverless (Vercel), cartes à points d'intérêt.
**Effort** : ~45 h. **Résultat** : rejouabilité ×10, endgame auto-généré, viralité communauté.

### Phase 6 — Polish & Modularisation (P2) — **8 jours**
**Livrables** : R1 (modularisation `main.ts` → 7-8 modules), R2 (GameState typé), R12 (`strict: true`), R16 (GPU particles), R17 (LOD ennemis), R18 (palette centralisée), R19 (buildFloor/walls partagés), R20 (changeFloor refactor), R21 (state machine explicite), accessibilité (daltonisme, réduction mouvement, sous-titres), support mobile/touch.
**Effort** : ~80 h. **Résultat** : maintainabilité 38 → 75, scalability 35 → 70, code lisible et testable, audience élargie (mobile).

**Total timeline** : ~27 jours-homme répartis sur 6 phases (≈ 5-6 semaines de dev solo à temps plein). Phase 1 + 2 + 4 peuvent être menées en parallèle partiellement.

---

## L. FINAL MASTER ACTION PLAN — Top 20 actions priorisées

| # | Action | Catégorie | Effort (h) | Priorité | Dépendances | Bénéfice attendu |
|---|--------|----------|-----------|----------|-------------|------------------|
| 1 | **Fix F-05 : sauver/restaurer `WEAPONS`/`CFG` originaux dans `initGameState`** | Bug critique | 1 | **P0** | Aucune | Élimine cheat involontaire au restart, leaderboard honnête |
| 2 | **Fix F-01 : guard `dead` dans `hitEnemy`** | Bug critique | 0.2 | **P0** | Aucune | Élimine résurrection + double-kill + score illimité |
| 3 | **Fix F-02 : flag `wavePending` dans `updateArena`** | Bug critique | 0.5 | **P0** | Aucune | Élimine spawn exponentiel (jusqu'à 90 vagues) |
| 4 | **Fix F-04 : guard `dead` dans `playerDeath`** | Bug critique | 0.1 | **P0** | Aucune | Élimine pollution leaderboard |
| 5 | **Fix F-09 + F-10 : `clearLevel` assets locaux + `killEnemy` dispose + stop clone material `hitEnemy`** | Bug + perf | 4 | **P0** | Aucune | Stabilité longue session, zéro fuite GPU |
| 6 | **Fix F-16 : `player.maxStamina = 100 * game.staminaMult` partout** | Bug | 0.5 | **P0** | Aucune | Upgrade PRESSURE TANK enfin fonctionnelle |
| 7 | **Fix F-12 : `startAmbient(getBiome(game.level).name)` dans `nextLevel`** | Bug | 0.1 | **P0** | Aucune | Audio biome change avec le niveau (promesse README) |
| 8 | **Fix F-21 : cleanup `setTimeout` orphelins (tracker IDs + `clearTimeout` dans `clearLevel`)** | Bug | 4 | **P0** | F-03, F-13, F-14 | Évite dangling timers, état corrompu |
| 9 | **Fix F-07 : try/catch + lazy-init `audioCtx` à la 1re user gesture** | Bug | 1 | **P0** | Aucune | Évite crash Safari iOS, audio menu fonctionnel |
| 10 | **Fix F-06 : `pointerLockGrace = 1.0` avant `requestPointerLock` dans `closeWeaponSwap`** | Bug | 0.1 | **P0** | Aucune | Évite auto-pause Safari/Firefox après swap arme |
| 11 | **CI GitHub Actions minimale (build + typecheck sur push/PR) + script `typecheck`** | Production | 2 | **P1** | Aucune | Filet de sécurité, qualité continue |
| 12 | **Déploiement Vercel auto (auto-détecte Vite)** | Production | 0.5 | **P1** | Aucune | Preview par commit, prod stable |
| 13 | **Object pooling particules (R3)** | Perf | 8 | **P0** | Aucune | Zéro alloc/frame en combat, GC pauses éliminées |
| 14 | **`InstancedMesh` pour murs (R4)** | Perf | 6 | **P0** | Aucune | 400 draw calls → 1, GPU submit-bound résolu |
| 15 | **Light budget system (R5, F-29)** | Perf | 8 | **P0** | Aucune | FPS stable, évite crash shader `too many uniforms` |
| 16 | **Map indexé `doors` par `"x,y"` (R7, F-26)** | Perf | 1 | **P0** | Aucune | O(1) lookups (minimap, collision, raycast) |
| 17 | **Save mid-run + checkpoint par niveau (F-19)** | Gameplay | 8 | **P1** | Aucune | Rétention massive, runs repreneables |
| 18 | **Ajouter 3 types d'ennemis + comportements IA par subtype (F-20, Features 4.4)** | Gameplay | 12 | **P1** | Aucune | Combat varié, identité ennemie, rétention |
| 19 | **Vitest + tests `mapgen.ts` (module pur testable)** | Production | 6 | **P1** | Aucune | Filet pour le module le plus bug-prone |
| 20 | **Modularisation `main.ts` → 7-8 modules (R1)** | Refactor | 40 | **P1** | Aucune (sections existent) | Testabilité, lisibilité, parallélisation travail |

---

## RÉSUMÉ EXÉCUTIF

**Score global pondéré : 48/100** — MVP abouti, jouable, techniquement remarquable pour 4577 LOC, mais **non prêt pour release publique corrigée**.

**Top 5 actions P0** (à exécuter en priorité absolue, effort total ~6 h) :

1. **Fix F-05** (1 h) — Sauver/restaurer `WEAPONS`/`CFG` originaux dans `initGameState` (`src/main.ts:3807`). Élimine le cheat involontaire au restart (run 2+ hérite des upgrades), bug reproductible à 100%, confirmé par 4 agents.
2. **Fix F-01** (0.2 h) — Guard `if (enemy.state === 'dead') return;` dans `hitEnemy` (`src/main.ts:2414`). Élimine résurrection + double-kill + score illimité sur chaîne de barils.
3. **Fix F-02** (0.5 h) — Flag `arenaState.wavePending=true` dans `updateArena` (`src/main.ts:3389`). Élimine le spawn exponentiel (jusqu'à 90 vagues simultanées).
4. **Fix F-04** (0.1 h) — Guard `if (game.state === 'dead') return;` dans `playerDeath` (`src/main.ts:2925`). Élimine la pollution du leaderboard (saveHighScore appelé en boucle).
5. **Fix F-09 + F-10** (4 h) — `clearLevel` ne dispose que les assets locaux (pas `wallMat.map` global) + `killEnemy` traverse et dispose geometry/material + stop cloner material dans `hitEnemy`. Élimine les fuites mémoire GPU sur sessions longues.

**Fichier écrit** : `/Users/tombariteaupeter/Desktop/Perso/Wolfenstom3D/docs/AUDIT-FINAL.md`

**Verdict** : Les 5 correctifs P0 ci-dessus (+ 7 autres P0 triviaux : F-06, F-07, F-11, F-12, F-15, F-16, F-21) représentent ~12 h de travail et font passer le projet de « jouable mais triché/fuyant » à « release beta privée propre ». La Phase 1 (2 jours) + Phase 2 (4 jours) + Phase 4 (2 jours) = ~8 jours pour une release publique honnête à 75-80/100. La modularisation (Phase 6) est le prochain refactor structurant naturel — facilité par les 39 sections déjà balisées dans `main.ts`.
