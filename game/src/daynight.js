// The clock that drives everything else: how dark the world is, what may spawn in it,
// and how long the player has before the light goes.

import { CLOCK } from './config.js';
import { SKY, mix } from './palette.js';

export class DayNight {
  constructor(startPhase = 0.12) {
    this.phase = startPhase; // 0 at dawn, wraps at 1
    this.day = 1;
  }

  advance(dt) {
    this.phase += dt / CLOCK.daySeconds;
    while (this.phase >= 1) { this.phase -= 1; this.day += 1; }
  }

  get isNight() { return this.phase >= CLOCK.night || this.phase < CLOCK.dawn + 0.02; }
  get isDusk() { return this.phase >= CLOCK.dusk && this.phase < CLOCK.night; }
  get isDeepNight() { return this.phase >= CLOCK.lateNight || this.phase < 0.02; }

  /** A name for the HUD clock. */
  get label() {
    if (this.phase < CLOCK.morning) return 'Dawn';
    if (this.phase < 0.3) return 'Morning';
    if (this.phase < CLOCK.dusk) return 'Afternoon';
    if (this.phase < CLOCK.night) return 'Dusk';
    if (this.phase < CLOCK.lateNight) return 'Night';
    return 'Deep Night';
  }

  /** Seconds until the sun comes back, or 0 while it is up. */
  get secondsToDawn() {
    if (!this.isNight) return 0;
    const left = this.phase >= CLOCK.night ? 1 - this.phase : -this.phase;
    return Math.max(0, left * CLOCK.daySeconds);
  }

  /**
   * The sky at this moment: a tint to wash the world with, and `dark`, how much of the
   * frame the lighting pass blacks out before light sources are punched back through it.
   */
  sky() {
    const p = this.phase;
    const seg = (a, b, from, to) => {
      const t = Math.max(0, Math.min(1, (p - a) / (b - a)));
      const ease = t * t * (3 - 2 * t);
      return {
        tint: mix(from.tint, to.tint, ease),
        warm: mix(from.warm, to.warm, ease),
        dark: from.dark + (to.dark - from.dark) * ease,
        warmth: from.warmth + (to.warmth - from.warmth) * ease,
      };
    };
    if (p < CLOCK.morning) return seg(0, CLOCK.morning, SKY.dawn, SKY.morning);
    if (p < 0.3) return seg(CLOCK.morning, 0.3, SKY.morning, SKY.noon);
    if (p < CLOCK.dusk) return seg(0.3, CLOCK.dusk, SKY.noon, SKY.dusk);
    if (p < CLOCK.night) return seg(CLOCK.dusk, CLOCK.night, SKY.dusk, SKY.night);
    if (p < CLOCK.lateNight) return seg(CLOCK.night, CLOCK.lateNight, SKY.night, SKY.deepNight);
    return seg(CLOCK.lateNight, 1, SKY.deepNight, SKY.dawn);
  }

  /** Jumps the clock forward to the next dawn, as resting in a lean-to does. */
  skipToDawn() {
    this.phase = 0.02;
    this.day += 1;
  }
}
