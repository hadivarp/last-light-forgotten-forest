// Bakes the ground into reusable chunk canvases. A chunk is drawn once, pixel by pixel,
// then blitted every frame, which is what keeps a 240x240 tile island cheap to show.

import { GROUND, TILE } from './config.js';
import { GROUND_RAMPS, PALETTE } from './palette.js';
import { hash3 } from './rng.js';

const CHUNK = 16; // tiles per chunk side

/** Caches baked chunks and hands them back by chunk coordinate. */
export class TerrainCache {
  constructor(terrain, seed) {
    this.terrain = terrain;
    this.seed = seed;
    this.chunks = new Map();
  }

  get(cx, cy) {
    const key = cx + ',' + cy;
    let c = this.chunks.get(key);
    if (!c) {
      c = bakeChunk(this.terrain, this.seed, cx, cy);
      this.chunks.set(key, c);
      if (this.chunks.size > 240) this.chunks.delete(this.chunks.keys().next().value);
    }
    return c;
  }

  /** Blits every chunk the camera rectangle touches. */
  draw(ctx, camX, camY, viewW, viewH) {
    const size = CHUNK * TILE;
    const c0 = Math.floor(camX / size), c1 = Math.floor((camX + viewW) / size);
    const r0 = Math.floor(camY / size), r1 = Math.floor((camY + viewH) / size);
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        const canvas = this.get(cx, cy);
        if (canvas) ctx.drawImage(canvas, Math.round(cx * size - camX), Math.round(cy * size - camY));
      }
    }
  }
}

/** Draws one chunk: the tile ramps, dithered seams between kinds, then scattered detail. */
function bakeChunk(terrain, seed, cx, cy) {
  const size = CHUNK * TILE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const { width, height, ground, shade, wet } = terrain;

  ctx.fillStyle = PALETTE.water[0];
  ctx.fillRect(0, 0, size, size);

  for (let ly = 0; ly < CHUNK; ly++) {
    for (let lx = 0; lx < CHUNK; lx++) {
      const tx = cx * CHUNK + lx, ty = cy * CHUNK + ly;
      if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
      const i = ty * width + tx;
      const g = ground[i];
      const ramp = GROUND_RAMPS[g];
      const px = lx * TILE, py = ly * TILE;

      ctx.fillStyle = ramp[1];
      ctx.fillRect(px, py, TILE, TILE);

      // A sparse 2px speckle gives the ground grain without a texture file.
      const tone = shade[i];
      ctx.fillStyle = ramp[tone > 1 ? 2 : 0];
      for (let k = 0; k < 7; k++) {
        const h = hash3(tx * 31 + k, ty * 17 + k * 7, seed);
        const sx = px + Math.floor(h * 8) * 2;
        const sy = py + Math.floor(hash3(k, tx + ty * 3, seed + 5) * 8) * 2;
        ctx.fillRect(sx, sy, 2, 2);
      }

      ditherSeams(ctx, terrain, tx, ty, px, py, g, seed);
      if (g === GROUND.WATER) drawWaterGlints(ctx, px, py, tx, ty, seed);
      else drawGroundDetail(ctx, px, py, tx, ty, g, wet[i], seed);
    }
  }
  return canvas;
}

/** Scatters a checker of the neighbour's colour along a tile border, so kinds blend. */
function ditherSeams(ctx, terrain, tx, ty, px, py, g, seed) {
  const { width, height, ground } = terrain;
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dy] of sides) {
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
    const ng = ground[ny * width + nx];
    if (ng === g) continue;
    const ramp = GROUND_RAMPS[ng];
    ctx.fillStyle = ramp[1];
    for (let k = 0; k < TILE; k += 2) {
      if (hash3(tx * 13 + k, ty * 7 + dx * 3 + dy * 5, seed + 91) < 0.5) continue;
      const ox = dx === 1 ? TILE - 2 : dx === -1 ? 0 : k;
      const oy = dy === 1 ? TILE - 2 : dy === -1 ? 0 : k;
      ctx.fillRect(px + ox, py + oy, 2, 2);
    }
  }
}

/** Grass tufts, pebbles, cracks and mire scum: the small marks that stop ground reading flat. */
function drawGroundDetail(ctx, px, py, tx, ty, g, wet, seed) {
  const r = hash3(tx, ty, seed + 404);
  if (g === GROUND.GRASS || g === GROUND.MOSS) {
    if (r < 0.34) {
      const ox = px + 3 + Math.floor(hash3(tx, ty, seed + 1) * 9);
      const oy = py + 4 + Math.floor(hash3(ty, tx, seed + 2) * 8);
      ctx.fillStyle = g === GROUND.MOSS ? '#2f5a3a' : '#3c6540';
      ctx.fillRect(ox, oy, 1, 3);
      ctx.fillRect(ox + 2, oy + 1, 1, 2);
      ctx.fillStyle = '#4a7a4c';
      ctx.fillRect(ox + 1, oy - 1, 1, 2);
    }
    if (r > 0.93) {
      const ox = px + 5 + Math.floor(hash3(tx, ty, seed + 9) * 6);
      const oy = py + 5 + Math.floor(hash3(ty, tx, seed + 8) * 6);
      ctx.fillStyle = r > 0.97 ? '#c9d6a0' : '#7fa0c4';
      ctx.fillRect(ox, oy, 2, 2);
    }
  } else if (g === GROUND.STONE) {
    if (r < 0.4) {
      const ox = px + 2 + Math.floor(hash3(tx, ty, seed + 3) * 10);
      const oy = py + 3 + Math.floor(hash3(ty, tx, seed + 4) * 9);
      ctx.fillStyle = PALETTE.rockHigh;
      ctx.fillRect(ox, oy, 3, 2);
      ctx.fillStyle = PALETTE.rockLow;
      ctx.fillRect(ox, oy + 2, 3, 1);
    }
  } else if (g === GROUND.DIRT) {
    if (r < 0.26) {
      const ox = px + 2 + Math.floor(hash3(tx, ty, seed + 6) * 10);
      ctx.fillStyle = '#56442f';
      ctx.fillRect(ox, py + 6 + Math.floor(r * 6), 4, 1);
    }
  } else if (g === GROUND.MIRE) {
    if (r < 0.5) {
      const ox = px + 1 + Math.floor(hash3(tx, ty, seed + 7) * 11);
      const oy = py + 2 + Math.floor(hash3(ty, tx, seed + 7) * 11);
      ctx.fillStyle = '#374d33';
      ctx.fillRect(ox, oy, 4, 2);
      ctx.fillStyle = '#44603c';
      ctx.fillRect(ox + 1, oy, 2, 1);
    }
  } else if (g === GROUND.SHORE && wet) {
    ctx.fillStyle = '#5d6a52';
    ctx.fillRect(px + Math.floor(r * 10), py + Math.floor(r * 12), 2, 1);
  }
}

/** Still highlights on open water, so the sea is not a flat slab. */
function drawWaterGlints(ctx, px, py, tx, ty, seed) {
  const r = hash3(tx, ty, seed + 220);
  if (r > 0.72) {
    ctx.fillStyle = PALETTE.water[2];
    ctx.fillRect(px + Math.floor(r * 9), py + Math.floor(hash3(ty, tx, seed + 7) * 12), 4, 1);
  }
}
