/**
 * A* pathfinding on a 2D grid. Used for route skeleton (zone-to-zone) and connectivity validation.
 * @module pathfind
 */

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

/**
 * A* search from (sx,sy) to (ex,ey). Passable: (grid, x, y) => boolean.
 * Returns path as array of [x,y] including start and end, or null if no path.
 * @param {number} width
 * @param {number} height
 * @param {number} sx
 * @param {number} sy
 * @param {number} ex
 * @param {number} ey
 * @param {(x: number, y: number) => boolean} passable
 * @returns {[number, number][]|null}
 */
export function astar(width, height, sx, sy, ex, ey, passable) {
  if (!passable(sx, sy) || !passable(ex, ey)) return null;
  if (sx === ex && sy === ey) return [[sx, sy]];

  const key = (x, y) => y * width + x;
  /** @type {Array<{ x: number, y: number, f: number }>} */
  const open = [];
  const cameFrom = new Map();
  const gScore = new Map();
  const closed = new Set();

  gScore.set(key(sx, sy), 0);
  heapPush(open, { x: sx, y: sy, f: heuristic(sx, sy, ex, ey) });

  while (open.length > 0) {
    const current = heapPop(open);
    if (!current) break;
    const cx = current.x;
    const cy = current.y;
    const ck = key(cx, cy);
    if (closed.has(ck)) continue;

    if (cx === ex && cy === ey) {
      const path = [];
      let k = ck;
      while (k !== undefined) {
        const yy = Math.floor(k / width);
        const xx = k % width;
        path.unshift([xx, yy]);
        k = cameFrom.get(k);
      }
      return path;
    }
    closed.add(ck);

    const gCurrent = gScore.get(ck) ?? Infinity;
    for (let i = 0; i < 4; i++) {
      const nx = cx + DX[i];
      const ny = cy + DY[i];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      if (!passable(nx, ny)) continue;
      const nk = key(nx, ny);
      if (closed.has(nk)) continue;
      const tentative = gCurrent + 1;
      if (tentative >= (gScore.get(nk) ?? Infinity)) continue;
      cameFrom.set(nk, ck);
      gScore.set(nk, tentative);
      heapPush(open, { x: nx, y: ny, f: tentative + heuristic(nx, ny, ex, ey) });
    }
  }
  return null;
}

function heuristic(x, y, ex, ey) {
  return Math.abs(x - ex) + Math.abs(y - ey);
}

/**
 * Binary min-heap push by `f`.
 * @param {Array<{ x: number, y: number, f: number }>} heap
 * @param {{ x: number, y: number, f: number }} item
 */
function heapPush(heap, item) {
  heap.push(item);
  let i = heap.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p].f <= heap[i].f) break;
    [heap[p], heap[i]] = [heap[i], heap[p]];
    i = p;
  }
}

/**
 * Binary min-heap pop by `f`.
 * @param {Array<{ x: number, y: number, f: number }>} heap
 * @returns {{ x: number, y: number, f: number }|undefined}
 */
function heapPop(heap) {
  if (heap.length === 0) return undefined;
  const top = heap[0];
  const last = heap.pop();
  if (heap.length > 0 && last) {
    heap[0] = last;
    let i = 0;
    while (true) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < heap.length && heap[left].f < heap[smallest].f) smallest = left;
      if (right < heap.length && heap[right].f < heap[smallest].f) smallest = right;
      if (smallest === i) break;
      [heap[i], heap[smallest]] = [heap[smallest], heap[i]];
      i = smallest;
    }
  }
  return top;
}

/**
 * Flood fill from (sx, sy). Passable: (x, y) => boolean.
 * Returns Set of keys "x,y" for all reachable cells.
 * @param {number} width
 * @param {number} height
 * @param {number} sx
 * @param {number} sy
 * @param {(x: number, y: number) => boolean} passable
 * @returns {Set<string>}
 */
export function floodFill(width, height, sx, sy, passable) {
  const reached = new Set();
  const stack = [[sx, sy]];
  const key = (x, y) => `${x},${y}`;
  if (!passable(sx, sy)) return reached;
  reached.add(key(sx, sy));
  while (stack.length > 0) {
    const [x, y] = stack.pop();
    for (let i = 0; i < 4; i++) {
      const nx = x + DX[i];
      const ny = y + DY[i];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const k = key(nx, ny);
      if (reached.has(k) || !passable(nx, ny)) continue;
      reached.add(k);
      stack.push([nx, ny]);
    }
  }
  return reached;
}
