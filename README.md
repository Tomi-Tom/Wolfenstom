<div align="center">

# ⚙️ WOLFENSTOM 3D ⚙️

### *~ A Steampunk Descent ~*

<br>

![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![WebGL](https://img.shields.io/badge/WebGL-990000?style=for-the-badge&logo=webgl&logoColor=white)

<br>

> **Un FPS rétro-steampunk dans ton navigateur.**
> Plonge dans les profondeurs d'une forteresse mécanique, élimine des hordes d'automates
> et survis à 30 niveaux de chaos cuivré — le tout propulsé par Three.js et du pur TypeScript.

<br>

---

<img src="https://img.shields.io/badge/STATUS-EN%20D%C3%89VELOPPEMENT-e8b84b?style=flat-square&labelColor=1e1610" />
<img src="https://img.shields.io/badge/VERSION-1.0.0-c8922a?style=flat-square&labelColor=1e1610" />
<img src="https://img.shields.io/badge/LICENCE-PERSO-9b5e2a?style=flat-square&labelColor=1e1610" />

---

</div>

<br>

## 📸 Captures d'écran

<div align="center">

> *Les captures d'écran seront ajoutées prochainement.*
>
> `[ Écran titre ]` &nbsp;&nbsp; `[ Gameplay ]` &nbsp;&nbsp; `[ Combat ]` &nbsp;&nbsp; `[ Écran d'upgrade ]`

</div>

<br>

## 🎮 Fonctionnalités

### 🗡️ Combat intense
- **3 armes uniques** — Aether Pistol, Steam Repeater & Void Cannon (hitscan + projectiles)
- **3 types d'ennemis** — Clockwork Grunt, Steam Hussar & Aether Sniper, chacun avec son IA propre
- **Système de combo** avec score multiplicateur pour les chaînes de kills
- **Headshots** avec zone de précision améliorable
- **Indicateurs directionnels** de dégâts et hit markers

### 🏰 30 niveaux à traverser
- **Niveau 1 crafté à la main** pour l'apprentissage, puis **génération procédurale** progressive
- **6 biomes distincts** : Foundry, Laboratory, Catacombs, Void, Inferno & Abyss
- **Système multi-étages** avec escaliers montants et descendants
- **Portes normales & verrouillées** nécessitant des clés
- **Arènes verrouillées** avec système de vagues d'ennemis

### ⚡ Système de progression roguelite
- **10 améliorations** entre les niveaux : Brass Rounds, Iron Plating, Steam Pistons, Aether Siphon, Deep Magazines, Gear Overclock, Pressure Tank, Flash Step, Precision Gears, Chain Reaction
- **Swap d'armes** avec comparaison côte à côte
- **Statistiques de run** : précision, taux de headshot, meilleur combo, secrets trouvés

### 🎨 Ambiance steampunk immersive
- **Rendu 3D complet** via Three.js avec éclairage dynamique, brouillard par biome et particules
- **Textures procédurales** (pas un seul fichier image !)
- **Audio synthétisé** en temps réel via Web Audio API — aucun fichier son externe
- **Décors contextuels** par biome : tuyaux, engrenages, cristaux, crânes, jauges, câbles...
- **Effets visuels** : vignette, flash de dégâts, screen shake, muzzle flash, impact decals

### 🗺️ HUD complet
- **Minimap circulaire** avec légende couleur (joueur, ennemis, sortie, escaliers)
- **Barres de vie & stamina** stylisées
- **Compteur de munitions**, indicateur d'arme, système de clés
- **Cooldown de dash** visuel
- **Fil de kills** en temps réel

<br>

## 🛠️ Stack technique

| Composant | Technologie |
|-----------|------------|
| **Moteur 3D** | [Three.js](https://threejs.org/) `v0.183` |
| **Langage** | TypeScript `v5.9` |
| **Bundler** | [Vite](https://vitejs.dev/) `v8.0` |
| **Audio** | Web Audio API (synthèse procédurale) |
| **Rendu** | WebGL via Three.js |
| **Assets** | 100% procédural — zéro fichier externe |

<br>

## 🚀 Installation & Lancement

### Prérequis

- [Node.js](https://nodejs.org/) (v18+)
- npm

### Démarrage rapide

```bash
# 1. Cloner le dépôt
git clone https://github.com/Tomi-Tom/Wolfenstom3D.git
cd Wolfenstom3D

# 2. Installer les dépendances
npm install

# 3. Lancer en mode développement
npm run dev
```

Le jeu sera accessible sur `http://localhost:5173` (port par défaut de Vite).

### Build de production

```bash
# Compiler le projet
npm run build

# Prévisualiser le build
npm run preview
```

Les fichiers compilés seront dans le dossier `dist/`.

<br>

## 🎮 Contrôles

| Touche | Action |
|--------|--------|
| `W A S D` | Se déplacer |
| `Souris` | Regarder autour |
| `Clic gauche` | Tirer |
| `1 / 2 / 3` | Changer d'arme |
| `E` | Interagir (portes) |
| `Shift` | Sprinter |
| `Espace` | Dash (esquive) |
| `Échap` | Pause |

<br>

## 📁 Structure du projet

```
Wolfenstom3D/
├── index.html            # Point d'entrée — UI complète (HUD, menus, écrans)
├── src/
│   ├── main.ts           # Coeur du jeu (~3900 lignes)
│   │                       → Config, armes, biomes, rendu 3D, IA ennemie,
│   │                         combat, particules, upgrades, boucle de jeu
│   ├── mapgen.ts          # Générateur procédural de cartes (~700 lignes)
│   │                       → Placement de salles, couloirs, portes, entités,
│   │                         arènes, escaliers, multi-étages
│   └── style.css          # Styles complets — thème steampunk cuivré
├── docs/
│   └── superpowers/
│       ├── plans/         # Notes de conception & planification
│       └── specs/         # Spécifications techniques (IA ennemie, mapgen)
├── dist/                  # Build de production
├── package.json           # Dépendances & scripts npm
├── tsconfig.json          # Configuration TypeScript
└── vite.config.js         # Configuration Vite
```

<br>

## 🧬 Architecture du code

Le jeu est structuré en **sections clairement délimitées** dans `main.ts` :

```
CONFIG → BIOMES → MAP DATA → GAME STATE → SCREEN SHAKE → COMBO SYSTEM
→ THREE.JS SETUP → PROCEDURAL TEXTURES → MATERIALS → AUDIO ENGINE
→ LEVEL BUILDER → ENEMIES → PICKUPS → EXPLOSIVE BARRELS → WEAPON RENDERING
→ WEAPON SWAP UI → COLLISION DETECTION → PARTICLES → PROJECTILES → SHOOTING
→ INPUT → DOOR INTERACTION → HUD → MINIMAP → ENEMY AI → EXIT CHECK
→ UPGRADE SYSTEM → RUN STATS → KILL FEED → DAMAGE INDICATORS → MUZZLE LIGHT
→ ARENA WAVE SYSTEM → LEVEL TRANSITIONS → GAME LOOP → MENU SCENE → GAME FLOW
```

Le **générateur de cartes** (`mapgen.ts`) est un module pur sans dépendances DOM/Three.js, exportant une interface propre pour produire des niveaux multi-étages avec salles, couloirs, portes et entités.

<br>

## ✍️ Auteur

<div align="center">

Créé avec 🔧 et beaucoup de cuivre par

### **Tomi-Tom**

[![GitHub](https://img.shields.io/badge/GitHub-Tomi--Tom-1e1610?style=for-the-badge&logo=github&logoColor=e8b84b)](https://github.com/Tomi-Tom)

</div>

<br>

## 📜 Licence

Ce projet est un projet personnel. Tous droits réservés.

---

<div align="center">

*« Dans les entrailles de la machine, seul l'acier survit. »*

**⚙️ WOLFENSTOM 3D ⚙️**

</div>
