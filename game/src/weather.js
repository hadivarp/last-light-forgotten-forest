// Turns the weather over on its own and draws it: drifting fog banks, slanting rain and
// the wind that bends every blade of grass in the game.

import { VIEW, WEATHER } from './config.js';
import { makeRng } from './rng.js';

export class Weather {
  constructor(seed) {
    this.rng = makeRng(seed ^ 0x2f1a77c3);
    this.kind = 'clear';
    this.timer = this.rng.range(...WEATHER.clearSeconds);
    this.strength = 0;
    this.target = 0;
    this.wind = 0.4;
    this.windTarget = 0.4;
    this.time = 0;
    this.drops = [];
    this.banks = [];
    for (let i = 0; i < 160; i++) {
      this.drops.push({ x: this.rng() * VIEW.w, y: this.rng() * VIEW.h, v: this.rng.range(230, 330), len: this.rng.range(5, 11) });
    }
    for (let i = 0; i < 7; i++) {
      this.banks.push({ x: this.rng() * VIEW.w, y: this.rng() * VIEW.h, r: this.rng.range(60, 130), v: this.rng.range(3, 9), a: this.rng.range(0.05, 0.14) });
    }
  }

  update(dt, isNight) {
    this.time += dt;
    this.timer -= dt;
    if (this.timer <= 0) this.turn(isNight);
    this.strength += (this.target - this.strength) * Math.min(1, dt * 0.45);
    this.wind += (this.windTarget - this.wind) * Math.min(1, dt * 0.3);

    if (this.kind === 'rain') {
      for (const d of this.drops) {
        d.y += d.v * dt;
        d.x += this.wind * 48 * dt;
        if (d.y > VIEW.h) { d.y = -6; d.x = this.rng() * VIEW.w; }
        if (d.x > VIEW.w) d.x -= VIEW.w;
      }
    }
    if (this.kind === 'fog' || this.strength > 0.02) {
      for (const b of this.banks) {
        b.x += (b.v + this.wind * 6) * dt;
        if (b.x - b.r > VIEW.w) b.x = -b.r;
      }
    }
  }

  /** Picks the next spell. Fog favours the night, rain the day. */
  turn(isNight) {
    const roll = this.rng();
    if (this.kind === 'clear') {
      this.kind = isNight ? (roll < 0.62 ? 'fog' : 'rain') : (roll < 0.5 ? 'rain' : 'fog');
      this.timer = this.rng.range(...(this.kind === 'rain' ? WEATHER.rainSeconds : WEATHER.fogSeconds));
      this.target = this.kind === 'rain' ? this.rng.range(0.55, 1) : this.rng.range(0.4, 0.85);
      this.windTarget = this.rng.range(0.3, 1.1) * (this.rng.chance(0.5) ? 1 : -1);
    } else {
      this.kind = 'clear';
      this.timer = this.rng.range(...WEATHER.clearSeconds);
      this.target = 0;
      this.windTarget = this.rng.range(-0.5, 0.5);
    }
  }

  /** How much a campfire's reach is cut by the weather right now. */
  get lightPenalty() {
    return this.kind === 'rain' ? 1 - (1 - WEATHER.rainLightPenalty) * this.strength : 1;
  }

  /** A name for the HUD. */
  get label() {
    if (this.strength < 0.12) return 'Clear';
    return this.kind === 'rain' ? (this.strength > 0.75 ? 'Downpour' : 'Rain') : (this.strength > 0.6 ? 'Thick Fog' : 'Mist');
  }

  /** Fog sits under the lighting pass so that firelight burns a hole through it. */
  drawFog(ctx) {
    const a = this.kind === 'fog' ? this.strength : this.strength * 0.3;
    if (a < 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const b of this.banks) {
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      g.addColorStop(0, `rgba(176,196,206,${b.a * a})`);
      g.addColorStop(1, 'rgba(176,196,206,0)');
      ctx.fillStyle = g;
      ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
    ctx.restore();
  }

  /** Rain is drawn over the lighting pass, in front of everything. */
  drawRain(ctx) {
    if (this.kind !== 'rain' || this.strength < 0.05) return;
    ctx.save();
    ctx.strokeStyle = `rgba(168,198,214,${0.33 * this.strength})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of this.drops) {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + this.wind * 5, d.y + d.len);
    }
    ctx.stroke();
    ctx.restore();
  }
}
