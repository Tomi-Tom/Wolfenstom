/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                    gameplay/pathfinding.ts */
/*                                                                            */
/*   Recherche de chemin A* sur la grille du niveau.                          */
/*                                                                            */
/*   Les automates marchaient droit vers leur cible et s'arretaient au        */
/*   premier mur : coince dans un angle, l'un d'eux n'en sortait que par son   */
/*   minuteur. Le chemin passe desormais par les cases, avec les huit         */
/*   directions et l'interdiction de couper un angle en diagonale.            */
/*                                                                            */
/*   Aucune dependance a la scene ni a l'etat du jeu : la grille est passee   */
/*   en argument, ce qui rend la recherche verifiable hors navigateur         */
/*   (scripts/check-path.ts).                                                 */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/** Grille de recherche : dimensions et test de praticabilite par case. */
export interface PathGrid {
  width: number;
  height: number;
  /** Vrai si un automate peut traverser cette case. */
  walkable: (gx: number, gy: number) => boolean;
}

/**
 * Cout d'un pas diagonal. La racine de deux, plutot que 1, sans quoi l'A*
 * prefere les escaliers de diagonales aux lignes droites et les automates
 * avancent en biais permanent.
 */
const DIAGONAL_COST = Math.SQRT2;

/** Les huit voisins, droits d'abord. */
const NEIGHBORS: [number, number][] = [
  [0, -1], [0, 1], [-1, 0], [1, 0],
  [-1, -1], [1, -1], [-1, 1], [1, 1],
];

/* ---------- Tampons ---------- */

/**
 * Tampons de travail, alloues une fois pour la plus grande grille rencontree.
 * `stamp` evite de les reinitialiser : une case dont le tampon ne porte pas la
 * generation courante n'a pas encore ete visitee par cette recherche.
 */
let capacity = 0;
let gScore = new Float32Array(0);
let fScore = new Float32Array(0);
let cameFrom = new Int32Array(0);
let stamp = new Int32Array(0);
let closed = new Uint8Array(0);
/** Praticabilite memorisee pour la duree d'une recherche, et son marquage. */
let walkable = new Uint8Array(0);
let walkStamp = new Int32Array(0);
let generation = 0;

function reserve(size: number): void {
  if (size <= capacity) return;
  capacity = size;
  gScore = new Float32Array(size);
  fScore = new Float32Array(size);
  cameFrom = new Int32Array(size);
  stamp = new Int32Array(size);
  closed = new Uint8Array(size);
  walkable = new Uint8Array(size);
  walkStamp = new Int32Array(size);
  // Les tampons neufs sont a zero : la generation ne doit jamais y ressembler.
  generation = 0;
}

/* ---------- Tas binaire ---------- */

/** File de priorite, indexee sur fScore. Reutilisee d'une recherche a l'autre. */
const heap: number[] = [];

function heapPush(node: number): void {
  heap.push(node);
  let child = heap.length - 1;
  while (child > 0) {
    const parent = (child - 1) >> 1;
    if (fScore[heap[parent]] <= fScore[heap[child]]) break;
    [heap[parent], heap[child]] = [heap[child], heap[parent]];
    child = parent;
  }
}

function heapPop(): number {
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    heap[0] = last;
    let parent = 0;
    for (;;) {
      const left = parent * 2 + 1;
      const right = left + 1;
      let smallest = parent;
      if (left < heap.length && fScore[heap[left]] < fScore[heap[smallest]]) smallest = left;
      if (right < heap.length && fScore[heap[right]] < fScore[heap[smallest]]) smallest = right;
      if (smallest === parent) break;
      [heap[parent], heap[smallest]] = [heap[smallest], heap[parent]];
      parent = smallest;
    }
  }
  return top;
}

/* ---------- Recherche ---------- */

/**
 * Distance octile : le cout exact d'un trajet sans obstacle en huit
 * directions. Admissible, donc l'A* reste optimal ; plus informee que la
 * distance de Manhattan, il visite donc bien moins de cases.
 */
function heuristic(dx: number, dy: number): number {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  return ax + ay + (DIAGONAL_COST - 2) * Math.min(ax, ay);
}

/**
 * Praticabilite d'une case, retenue le temps de la recherche.
 *
 * Chaque case est interrogee jusqu'a six fois — une par voisin qui la regarde,
 * plus les deux tests d'angle des diagonales — et le test du jeu consulte la
 * grille, la table des portes et celle des meubles. Le memoriser fait de ce
 * cout le poste dominant du contournement au poste negligeable.
 */
function isWalkableCached(grid: PathGrid, gx: number, gy: number, width: number): boolean {
  const index = gy * width + gx;
  if (walkStamp[index] !== generation) {
    walkStamp[index] = generation;
    walkable[index] = grid.walkable(gx, gy) ? 1 : 0;
  }
  return walkable[index] === 1;
}

/**
 * Chemin entre deux cases, ou `null` s'il n'en existe aucun dans le budget.
 *
 * Renvoie les index de cases, depart exclu et arrivee comprise : un automate
 * deja sur sa case de depart n'a rien a en faire. `maxNodes` borne l'effort —
 * une cible enfermee ferait sinon visiter tout l'etage, a chaque appel.
 */
export function findPath(
  grid: PathGrid,
  startX: number, startY: number,
  goalX: number, goalY: number,
  maxNodes = 900,
): number[] | null {
  const { width, height } = grid;
  if (startX < 0 || startX >= width || startY < 0 || startY >= height) return null;
  if (goalX < 0 || goalX >= width || goalY < 0 || goalY >= height) return null;

  const start = startY * width + startX;
  const goal = goalY * width + goalX;
  if (start === goal) return [];

  reserve(width * height);
  generation++;
  heap.length = 0;

  if (!isWalkableCached(grid, goalX, goalY, width)) return null;

  gScore[start] = 0;
  fScore[start] = heuristic(goalX - startX, goalY - startY);
  cameFrom[start] = -1;
  stamp[start] = generation;
  closed[start] = 0;
  heapPush(start);

  let visited = 0;
  while (heap.length > 0) {
    const current = heapPop();
    // Le tas peut contenir plusieurs entrees pour une meme case : la premiere
    // depilee porte le meilleur cout, les suivantes sont a jeter.
    if (closed[current] === 1 && stamp[current] === generation) continue;
    closed[current] = 1;

    if (current === goal) {
      const path: number[] = [];
      for (let node = goal; node !== start; node = cameFrom[node]) path.push(node);
      path.reverse();
      return path;
    }

    if (++visited > maxNodes) return null;

    const cx = current % width;
    const cy = (current - cx) / width;

    for (let i = 0; i < NEIGHBORS.length; i++) {
      const [dx, dy] = NEIGHBORS[i];
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      if (!isWalkableCached(grid, nx, ny, width)) continue;
      // Une diagonale ne doit pas traverser l'angle de deux murs : le modele
      // est plus large qu'un point et resterait accroche au coin.
      if (dx !== 0 && dy !== 0
        && (!isWalkableCached(grid, cx + dx, cy, width)
          || !isWalkableCached(grid, cx, cy + dy, width))) {
        continue;
      }

      const neighbor = ny * width + nx;
      if (stamp[neighbor] === generation && closed[neighbor] === 1) continue;

      const tentative = gScore[current] + (dx !== 0 && dy !== 0 ? DIAGONAL_COST : 1);
      const known = stamp[neighbor] === generation;
      if (known && tentative >= gScore[neighbor]) continue;

      stamp[neighbor] = generation;
      closed[neighbor] = 0;
      cameFrom[neighbor] = current;
      gScore[neighbor] = tentative;
      fScore[neighbor] = tentative + heuristic(goalX - nx, goalY - ny);
      heapPush(neighbor);
    }
  }

  return null;
}
