// A camera that leads the player toward where they are heading, so a threat comes into
// view before it reaches them, and shakes when something lands.

import { TILE, VIEW, WORLD } from './config.js';

export class Camera {
  constructor() {
    this.x = 0; this.y = 0;
    this.shake = 0;
    this.offX = 0; this.offY = 0;
  }

  /** Snaps to a target with no easing, used when a world is first entered. */
  jumpTo(target) {
    this.x = target.x - VIEW.w / 2;
    this.y = target.y - VIEW.h / 2;
  }

  /** Eases toward the player plus a lead in their facing, then clamps to the island. */
  follow(player, dt) {
    const leadX = player.vx * 0.34;
    const leadY = player.vy * 0.34;
    const tx = player.x + leadX - VIEW.w / 2;
    const ty = player.y + leadY - VIEW.h / 2;
    const k = 1 - Math.pow(0.0016, dt);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;

    const maxX = WORLD.w * TILE - VIEW.w;
    const maxY = WORLD.h * TILE - VIEW.h;
    this.x = Math.max(0, Math.min(maxX, this.x));
    this.y = Math.max(0, Math.min(maxY, this.y));

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 5.2);
      const a = Math.random() * Math.PI * 2;
      this.offX = Math.cos(a) * this.shake * 3.4;
      this.offY = Math.sin(a) * this.shake * 3.4;
    } else {
      this.offX = 0; this.offY = 0;
    }
  }

  kick(strength) { this.shake = Math.min(1.6, this.shake + strength); }

  /** The rounded top-left the renderer draws from, shake included. */
  get drawX() { return Math.round(this.x + this.offX); }
  get drawY() { return Math.round(this.y + this.offY); }

  /** Turns a point on the upscaled canvas into a world position. */
  screenToWorld(sx, sy) {
    return { x: sx / VIEW.scale + this.drawX, y: sy / VIEW.scale + this.drawY };
  }
}
