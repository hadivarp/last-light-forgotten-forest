// One pooled particle system for every puff of the game: wood chips, stone grit, berry
// juice, embers, smoke, the dust a footfall lifts and the burst a creature leaves.

const MAX = 620;

export class Particles {
  constructor() {
    this.pool = [];
    for (let i = 0; i < MAX; i++) this.pool.push({ alive: false });
    this.next = 0;
  }

  /** Takes the next slot, overwriting the oldest once the pool is full. */
  spawn(opts) {
    const p = this.pool[this.next];
    this.next = (this.next + 1) % MAX;
    p.alive = true;
    p.x = opts.x; p.y = opts.y;
    p.vx = opts.vx ?? 0; p.vy = opts.vy ?? 0;
    p.life = opts.life ?? 0.6; p.max = p.life;
    p.size = opts.size ?? 1;
    p.colour = opts.colour ?? '#ffffff';
    p.fade = opts.fade ?? 'out';
    p.gravity = opts.gravity ?? 0;
    p.drag = opts.drag ?? 1.6;
    p.glow = opts.glow ?? false;
    p.rise = opts.rise ?? 0;
    return p;
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; continue; }
      p.vy += p.gravity * dt;
      p.vx -= p.vx * p.drag * dt;
      p.vy -= p.vy * p.drag * dt;
      p.x += p.vx * dt;
      p.y += (p.vy - p.rise) * dt;
    }
  }

  /** Draws the dull particles. Glowing ones are left for the lighting pass. */
  draw(ctx, camX, camY) {
    for (const p of this.pool) {
      if (!p.alive || p.glow) continue;
      const t = p.life / p.max;
      ctx.globalAlpha = p.fade === 'out' ? Math.min(1, t * 1.6) : 1;
      ctx.fillStyle = p.colour;
      const s = Math.max(1, Math.round(p.size * (p.fade === 'shrink' ? t : 1)));
      ctx.fillRect(Math.round(p.x - camX), Math.round(p.y - camY), s, s);
    }
    ctx.globalAlpha = 1;
  }

  /** Draws the glowing ones additively, after the darkness has been laid down. */
  drawGlow(ctx, camX, camY) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.pool) {
      if (!p.alive || !p.glow) continue;
      const t = p.life / p.max;
      ctx.globalAlpha = Math.min(1, t * 1.8);
      ctx.fillStyle = p.colour;
      const s = Math.max(1, Math.round(p.size * t));
      ctx.fillRect(Math.round(p.x - camX), Math.round(p.y - camY), s, s);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ---- the named bursts the rest of the game asks for ----

  burst(x, y, count, colours, speed = 46, opts = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.spawn({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.3 + Math.random() * 0.45,
        colour: colours[(Math.random() * colours.length) | 0],
        size: opts.size ?? 2, gravity: opts.gravity ?? 70, glow: opts.glow ?? false,
        fade: opts.fade ?? 'shrink',
      });
    }
  }

  woodChips(x, y) { this.burst(x, y, 7, ['#8a5f36', '#6b4a2a', '#c49a62'], 52); }
  stoneGrit(x, y) { this.burst(x, y, 8, ['#8d94a1', '#5d636e', '#c6ccd6'], 48); }
  berryJuice(x, y) { this.burst(x, y, 7, ['#c9415a', '#ef6b80', '#7e2437'], 40); }
  fiberTuft(x, y) { this.burst(x, y, 6, ['#9db070', '#5e7a46', '#cbd79c'], 36, { gravity: 30 }); }

  hitSpark(x, y, tint = '#ffe9a8') {
    this.burst(x, y, 9, [tint, '#ffffff', '#ffb45c'], 74, { glow: true, size: 2, gravity: 10 });
  }

  creatureDeath(x, y, colours) {
    this.burst(x, y, 16, colours, 62, { gravity: 24, size: 2 });
    this.burst(x, y, 7, [colours[colours.length - 1]], 40, { glow: true, size: 2, gravity: -10 });
  }

  /** A campfire's steady output: embers that rise and smoke that spreads as it climbs. */
  fire(x, y, strength) {
    if (Math.random() < 0.72 * strength) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 5, y: y - 2,
        vx: (Math.random() - 0.5) * 9, vy: 0, rise: 20 + Math.random() * 20,
        life: 0.5 + Math.random() * 0.7, colour: Math.random() < 0.4 ? '#fff0b8' : '#ff8a3c',
        size: 1, glow: true, drag: 0.6, fade: 'shrink',
      });
    }
    if (Math.random() < 0.3 * strength) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 6, y: y - 6,
        vx: (Math.random() - 0.5) * 6, rise: 13 + Math.random() * 9,
        life: 1.3 + Math.random(), colour: '#4a4f58', size: 2, drag: 0.4, fade: 'out',
      });
    }
  }

  /** Dust kicked up by a running footfall. */
  footfall(x, y, tint) {
    this.spawn({ x: x + (Math.random() - 0.5) * 4, y, vx: (Math.random() - 0.5) * 11, vy: -5, life: 0.3, colour: tint, size: 1, drag: 3, fade: 'out' });
  }

  /** The drifting motes that make a sunbeam or a moonlit clearing feel like air. */
  mote(x, y, night) {
    this.spawn({
      x, y, vx: (Math.random() - 0.5) * 6, rise: 3 + Math.random() * 5,
      life: 2.4 + Math.random() * 2, size: 1, drag: 0.2, fade: 'out',
      colour: night ? '#9ecfe8' : '#e8e0b4', glow: night,
    });
  }
}
