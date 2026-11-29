import { DIRS, mulberry32, tileKey } from './hex';
import { LANDMARKS, landmarkForTerrain } from './landmarks';
import type { TerrainId, Tile } from './types';

const RADIUS = 6;

const distOf = (q: number, r: number) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;

/** Generates the planet surface: guaranteed starter nodes, then organic clusters. */
export function generateMap(seed: number): Record<string, Tile> {
  const rnd = mulberry32(seed);
  const tiles: Record<string, Tile> = {};

  for (let q = -RADIUS; q <= RADIUS; q++) {
    for (let r = -RADIUS; r <= RADIUS; r++) {
      if (Math.abs(q + r) > RADIUS) continue;
      const k = tileKey(q, r);
      tiles[k] = { q, r, key: k, terrain: 'ash', richness: 0, building: null };
    }
  }

  const all = Object.values(tiles);

  const paint = (q: number, r: number, terrain: TerrainId) => {
    const t = tiles[tileKey(q, r)];
    if (!t || distOf(q, r) < 1) return;
    t.terrain = terrain;
  };

  /** Grows a blob of terrain from a seed tile through a random frontier. */
  const grow = (sq: number, sr: number, terrain: TerrainId, size: number) => {
    paint(sq, sr, terrain);
    const frontier: [number, number][] = DIRS.map(([dq, dr]) => [sq + dq, sr + dr]);
    let placed = 1;
    let guard = 0;
    while (placed < size && frontier.length && guard++ < 120) {
      const i = Math.floor(rnd() * frontier.length);
      const [q, r] = frontier.splice(i, 1)[0];
      if (distOf(q, r) < 1) continue;
      const t = tiles[tileKey(q, r)];
      if (!t || t.terrain !== 'ash') continue;
      t.terrain = terrain;
      placed++;
      for (const [dq, dr] of DIRS) frontier.push([q + dq, r + dr]);
    }
  };

  // -- Guaranteed starter nodes: the first economic loop must always be solvable.
  const node = (d: number, terrain: TerrainId, blob: number) => {
    const start = Math.floor(rnd() * 6);
    let q = 0;
    let r = 0;
    for (let attempt = 0; attempt < 6; attempt++) {
      const [dq, dr] = DIRS[(start + attempt) % 6];
      q = dq * d;
      r = dr * d;
      if (tiles[tileKey(q, r)]?.terrain === 'ash') break;
    }
    grow(q, r, terrain, blob);
    const t = tiles[tileKey(q, r)];
    if (t) t.richness = 3;
  };

  node(2, 'xenoflore', 5);
  node(2, 'ice', 4);
  node(3, 'iron', 6);
  node(3, 'crystal', 5);

  const shuffle = <T,>(arr: T[]) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // -- Wild clusters further out
  const wild: TerrainId[] = ['xenoflore', 'crystal', 'iron', 'ice', 'xenoflore', 'crystal', 'iron'];
  const spots = shuffle(all.filter((t) => distOf(t.q, t.r) >= 4 && t.terrain === 'ash'));
  let cursor = 0;
  for (const terrain of wild) {
    const t = spots[cursor++];
    if (!t || t.terrain !== 'ash') continue;
    grow(t.q, t.r, terrain, 4 + Math.floor(rnd() * 5));
  }

  // -- Rifts and ruins
  const riftSpots = shuffle(all.filter((t) => distOf(t.q, t.r) >= 4 && t.terrain === 'ash'));
  for (let i = 0; i < 3; i++) {
    const t = riftSpots[i];
    if (t) grow(t.q, t.r, 'rift', 3 + Math.floor(rnd() * 3));
  }
  const ruinSpots = shuffle(all.filter((t) => distOf(t.q, t.r) >= 3 && t.terrain === 'ash'));
  for (let i = 0; i < 2; i++) {
    const t = ruinSpots[i];
    if (t) grow(t.q, t.r, 'ruins', 2 + Math.floor(rnd() * 2));
  }

  // -- Richness: the further you venture, the richer the ground.
  const resourceTiles: TerrainId[] = ['xenoflore', 'crystal', 'ice', 'iron'];
  for (const t of all) {
    if (!resourceTiles.includes(t.terrain)) {
      t.richness = 0;
      continue;
    }
    if (t.richness === 3) continue;
    const d = distOf(t.q, t.r);
    let rich = 1;
    if (rnd() < 0.42) rich++;
    if (rnd() < 0.18 + d * 0.03) rich++;
    t.richness = Math.min(3, rich);
  }

  // -- Landmarks: two or three authored stories per seed, one use each.
  const landmarkSpots = shuffle(
    all.filter((t) => distOf(t.q, t.r) >= 3 && t.terrain !== 'rift' && !t.building),
  ).slice(0, 3);
  const usedLandmarks = new Set<string>();
  const landmarkOrder = Object.keys(LANDMARKS);
  for (const spot of landmarkSpots) {
    const preferred = landmarkForTerrain(spot.terrain);
    const id =
      usedLandmarks.has(preferred)
        ? landmarkOrder.find((candidate) => !usedLandmarks.has(candidate)) ?? preferred
        : preferred;
    usedLandmarks.add(id);
    spot.landmark = id;
    spot.landmarkUsed = false;
  }

  // Keep a clean landing pad.
  for (const [dq, dr] of DIRS) {
    const t = tiles[tileKey(dq, dr)];
    if (t && t.terrain === 'rift') t.terrain = 'ash';
  }

  return tiles;
}
