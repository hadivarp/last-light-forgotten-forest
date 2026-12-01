// The system the game is named for. Night is a sheet of darkness laid over the world;
// every fire, torch and totem burns a hole through it and then glows warmly on top.

import { ENEMIES, VIEW } from './config.js';
import { surface } from './sprites.js';
import { isLit, lightRadius } from './structures.js';
import { torchRadius } from './player.js';

/**
 * Fills a lighting rig from the world: daylight as a whole-map fill, every lit
 * structure, the carried torch, and each creature's eyes. Gameplay reads this to decide
 * what is safe and the renderer reads it to decide what is visible, so both must see
 * exactly the same lights — hence one function rather than a copy on each side.
 */
export function gatherLights(world, lighting) {
  const { structures, player, clock, weather, enemies } = world;
  const sky = clock.sky();
  lighting.begin();

  if (sky.dark < 0.3) lighting.add(player.x, player.y, 9999, 0.2, 1 - sky.dark / 0.3);

  for (const s of structures) {
    if (!isLit(s)) continue;
    const r = lightRadius(s, weather.lightPenalty);
    if (r <= 0) continue;
    const flicker = s.kind === 'campfire' ? Math.sin(s.flicker) * 0.055 + Math.sin(s.flicker * 2.7) * 0.03 : 0;
    lighting.add(s.x, s.y - 4, r, s.kind === 'campfire' ? 1 : 0.1, 1, flicker);
  }

  const tr = torchRadius(player) * weather.lightPenalty;
  if (tr > 0) lighting.add(player.x, player.y - 6, tr, 1, 0.95, Math.sin(performance.now() / 70) * 0.07);

  for (const e of enemies) {
    const glow = ENEMIES[e.kind].eyeGlow;
    if (e.alive && glow) lighting.add(e.x, e.y - 12, glow.radius, 0.0, 0.5, Math.sin(e.animTime * 5) * 0.12);
  }
}

export class Lighting {
  constructor() {
    this.mask = surface(VIEW.w, VIEW.h);
    this.sources = [];
  }

  /** Cleared and refilled every frame by whatever is giving light. */
  begin() { this.sources.length = 0; }

  /**
   * @param radius world pixels the light reaches
   * @param warm   0 for a cold light (a totem), 1 for firelight
   * @param flicker 0..1 extra wobble applied to the radius this frame
   */
  add(x, y, radius, warm = 1, intensity = 1, flicker = 0) {
    this.sources.push({ x, y, radius, warm, intensity, flicker });
  }

  /** How lit a world point is, 0 to 1. Survival and the creatures both read this. */
  litAt(x, y) {
    let best = 0;
    for (const s of this.sources) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d >= s.radius) continue;
      best = Math.max(best, (1 - d / s.radius) * s.intensity);
    }
    return Math.min(1, best);
  }

  /**
   * Lays the night over `ctx`, then adds the warm halo. `sky.dark` is how black the
   * frame goes; the tint keeps dusk purple and deep night blue instead of grey.
   */
  render(ctx, camX, camY, sky, ambientBoost = 0) {
    const dark = Math.max(0, sky.dark - ambientBoost);
    const m = this.mask.ctx;

    if (dark > 0.01) {
      m.globalCompositeOperation = 'source-over';
      m.clearRect(0, 0, VIEW.w, VIEW.h);
      m.fillStyle = sky.tint;
      m.globalAlpha = dark;
      m.fillRect(0, 0, VIEW.w, VIEW.h);
      m.globalAlpha = 1;

      // Punch each light through the sheet, softest at its rim.
      m.globalCompositeOperation = 'destination-out';
      for (const s of this.sources) {
        const r = s.radius * (1 + s.flicker);
        const sx = s.x - camX, sy = s.y - camY;
        if (sx + r < 0 || sy + r < 0 || sx - r > VIEW.w || sy - r > VIEW.h) continue;
        const g = m.createRadialGradient(sx, sy, 0, sx, sy, r);
        g.addColorStop(0, `rgba(0,0,0,${0.97 * s.intensity})`);
        g.addColorStop(0.42, `rgba(0,0,0,${0.74 * s.intensity})`);
        g.addColorStop(0.76, `rgba(0,0,0,${0.3 * s.intensity})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = g;
        m.fillRect(sx - r, sy - r, r * 2, r * 2);
      }
      m.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.mask.canvas, 0, 0);
    }

    // The warm halo, added on top so firelight spills colour onto the ground. It is
    // deliberately weak and tight: a strong wide one blows the camp out to white and
    // hides the very thing the light was lit to show.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.sources) {
      if (s.radius > 900) continue; // the daylight source is a fill, not a lamp
      const r = s.radius * (1 + s.flicker) * 0.8;
      const sx = s.x - camX, sy = s.y - camY;
      if (sx + r < 0 || sy + r < 0 || sx - r > VIEW.w || sy - r > VIEW.h) continue;
      const strength = (0.05 + dark * 0.26) * s.intensity;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      const warm = s.warm;
      const cr = Math.round(110 + 145 * warm);
      const cg = Math.round(150 + 50 * warm);
      const cb = Math.round(200 - 130 * warm);
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${strength})`);
      g.addColorStop(0.32, `rgba(${cr},${cg},${cb},${strength * 0.5})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  /**
   * Cold moonlight laid over the frame before the darkness sheet, so shapes outside the
   * firelight stay legible as silhouettes instead of going to flat black.
   */
  static moonWash(ctx, sky, moon) {
    const amount = Math.min(1, sky.dark / 0.7) * moon.strength;
    if (amount < 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = amount * 0.5;
    ctx.fillStyle = moon.colour;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.restore();
  }

  /** A whole-frame wash that keeps midday from looking like a flat noon render. */
  static ambientWash(ctx, sky) {
    if (sky.warmth < 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = sky.warmth;
    ctx.fillStyle = sky.warm;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.restore();
  }

  /** Darkens the frame's corners so the eye is pulled to the middle of the screen. */
  static vignette(ctx, strength) {
    const g = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.28, VIEW.w / 2, VIEW.h / 2, VIEW.w * 0.74);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(2,6,12,${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
}
