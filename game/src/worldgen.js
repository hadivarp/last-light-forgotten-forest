// Grows the Forgotten Forest from a seed: an island of ground tiles, then the trees,
// rocks, bushes and ferns that stand on it.

import { GROUND, NODES, WORLD } from './config.js';
import { fbm, makeRng, valueNoise } from './rng.js';

/**
 * A falloff that pulls the map's edge down into water, so the island is ringed by shore
 * instead of ending at a straight line.
 */
function islandMask(tx, ty, seed) {
  const nx = (tx / WORLD.w) * 2 - 1;
  const ny = (ty / WORLD.h) * 2 - 1;
  const d = Math.sqrt(nx * nx + ny * ny);
  const wobble = (fbm(tx * 0.025, ty * 0.025, seed + 777, 3) - 0.5) * 0.42;
  return 1 - Math.min(1, Math.max(0, d + wobble));
}

/** Builds the tile grid and the per-tile variation the renderer bakes into its chunks. */
export function generateTerrain(seed) {
  const { w, h } = WORLD;
  const ground = new Uint8Array(w * h);
  const shade = new Uint8Array(w * h);
  const wet = new Uint8Array(w * h);

  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      const i = ty * w + tx;
      const mask = islandMask(tx, ty, seed);
      const height = fbm(tx * 0.032, ty * 0.032, seed, 4) * 0.72 + mask * 0.55;
      const damp = fbm(tx * 0.018 + 40, ty * 0.018 - 40, seed + 311, 3);
      const rocky = fbm(tx * 0.055 - 90, ty * 0.055 + 90, seed + 913, 3);

      let g;
      if (height < 0.38) g = GROUND.WATER;
      else if (height < 0.445) g = GROUND.SHORE;
      else if (damp > 0.63 && height < 0.6) g = GROUND.MIRE;
      else if (rocky > 0.68 && height > 0.62) g = GROUND.STONE;
      else if (damp < 0.38) g = GROUND.DIRT;
      else if (damp > 0.52) g = GROUND.MOSS;
      else g = GROUND.GRASS;

      ground[i] = g;
      shade[i] = Math.floor(valueNoise(tx * 0.7, ty * 0.7, seed + 55) * 4);
      wet[i] = damp > 0.58 ? 1 : 0;
    }
  }
  return { ground, shade, wet, width: w, height: h };
}

/** True where a tile cannot be walked on or built on. */
export function isBlocking(terrain, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= terrain.width || ty >= terrain.height) return true;
  return terrain.ground[ty * terrain.width + tx] === GROUND.WATER;
}

/** The ground kind under a world-pixel position. */
export function groundAt(terrain, x, y, tile) {
  const tx = Math.floor(x / tile), ty = Math.floor(y / tile);
  if (tx < 0 || ty < 0 || tx >= terrain.width || ty >= terrain.height) return GROUND.WATER;
  return terrain.ground[ty * terrain.width + tx];
}

/**
 * Scatters resource nodes by biome: deep moss grows thick woods, dirt grows scrub and
 * rock, mire grows ferns, and nothing grows in water or on bare shore.
 */
export function scatterNodes(terrain, seed, tile) {
  const rng = makeRng(seed ^ 0x5bf03635);
  const nodes = [];
  const { width, height } = terrain;
  let id = 1;

  for (let ty = 2; ty < height - 2; ty++) {
    for (let tx = 2; tx < width - 2; tx++) {
      const g = terrain.ground[ty * width + tx];
      if (g === GROUND.WATER || g === GROUND.SHORE) continue;

      // Two noise fields decide what grows: `density` thickens and thins the wood, and
      // `clearing` punches glades through it. Without the glades the island comes out as
      // wall-to-wall canopy with no ground to read, build on or fight in.
      const density = fbm(tx * 0.06, ty * 0.06, seed + 2024, 3);
      const clearing = fbm(tx * 0.021 - 300, ty * 0.021 + 300, seed + 4096, 2);
      const open = clearing < 0.42 ? 0.12 : 1;

      let kind = null;
      if (g === GROUND.MOSS) {
        if (rng() < density * 0.26 * open) kind = rng() < 0.78 ? 'tree' : 'fern';
      } else if (g === GROUND.GRASS) {
        if (rng() < density * 0.17 * open) kind = rng() < 0.42 ? 'tree' : rng() < 0.62 ? 'bush' : 'fern';
      } else if (g === GROUND.DIRT) {
        if (rng() < density * 0.22 * open) kind = rng() < 0.54 ? 'rock' : rng() < 0.62 ? 'bush' : 'tree';
      } else if (g === GROUND.MIRE) {
        if (rng() < density * 0.2 * open) kind = rng() < 0.74 ? 'fern' : 'tree';
      } else if (g === GROUND.STONE) {
        if (rng() < density * 0.22 * open) kind = rng() < 0.78 ? 'rock' : 'fern';
      }
      if (!kind) continue;

      const spec = NODES[kind];
      nodes.push({
        id: id++,
        kind,
        x: tx * tile + tile * 0.5 + rng.range(-4, 4),
        y: ty * tile + tile * 0.5 + rng.range(-4, 4),
        hits: spec.hits,
        radius: spec.radius,
        tall: spec.tall,
        variant: rng.int(3),
        sway: rng() * Math.PI * 2,
        respawnAt: 0,
        alive: true,
        shake: 0,
      });
    }
  }
  return nodes;
}

/** Finds a dry, open tile near the island's middle for the player to wake up on. */
export function findSpawn(terrain, nodes, tile) {
  const cx = Math.floor(terrain.width / 2);
  const cy = Math.floor(terrain.height / 2);
  for (let r = 0; r < 60; r++) {
    for (let a = 0; a < 24; a++) {
      const tx = cx + Math.round(Math.cos(a) * r);
      const ty = cy + Math.round(Math.sin(a) * r);
      if (isBlocking(terrain, tx, ty)) continue;
      const g = terrain.ground[ty * terrain.width + tx];
      if (g === GROUND.MIRE || g === GROUND.STONE) continue;
      const x = tx * tile + tile / 2, y = ty * tile + tile / 2;
      const crowded = nodes.some((n) => n.alive && Math.hypot(n.x - x, n.y - y) < 26);
      if (!crowded) return { x, y };
    }
  }
  return { x: cx * tile, y: cy * tile };
}
