// The three creatures of the Forgotten Forest, their behaviour, and the director that
// decides how many of them the night sends.

import { ENEMIES, SPAWNS, TILE, WORLD } from './config.js';
import { isBlocking } from './worldgen.js';
import { wardAt } from './structures.js';
import { makeRng } from './rng.js';

let nextId = 1;

export function makeEnemy(kind, x, y) {
  const spec = ENEMIES[kind];
  return {
    id: nextId++,
    kind, x, y,
    vx: 0, vy: 0,
    health: spec.health,
    maxHealth: spec.health,
    state: 'roam',
    stateTime: 0,
    cooldown: 0,
    frame: 0,
    animTime: 0,
    hurtFlash: 0,
    wanderAngle: Math.random() * Math.PI * 2,
    alive: true,
    deathTime: 0,
    chargeVX: 0,
    chargeVY: 0,
  };
}

/** One creature's turn: roam, chase, wind up, strike — or flee the light and the wards. */
export function updateEnemy(e, dt, world, onAttack) {
  const spec = ENEMIES[e.kind];
  const { player, terrain, lighting, structures } = world;
  e.stateTime += dt;
  if (e.cooldown > 0) e.cooldown -= dt;
  if (e.hurtFlash > 0) e.hurtFlash = Math.max(0, e.hurtFlash - dt * 4);

  const dx = player.x - e.x, dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const lit = lighting.litAt(e.x, e.y);
  const ward = wardAt(structures, e.x, e.y);

  // Light and wards push a Hollow or a Stalker out before they ever reach the player.
  // A held screenshot scene keeps them where it placed them, at the rim of the light.
  const scared = !world.screenshot && spec.fearsLight && (lit > 0.42 || ward > 0.1);
  if (scared && e.state !== 'flee') { e.state = 'flee'; e.stateTime = 0; }

  let speed = spec.speed;
  let tx = 0, ty = 0;

  if (e.state === 'flee') {
    tx = -dx / dist; ty = -dy / dist;
    const push = wardPush(structures, e);
    tx += push.x * 1.6; ty += push.y * 1.6;
    speed = spec.speed * 1.25;
    if (!scared && e.stateTime > 1.3) { e.state = 'roam'; e.stateTime = 0; }
  } else if (e.state === 'windup') {
    speed = 0;
    if (e.stateTime >= spec.windup) {
      if (spec.charge || spec.leap) {
        const rush = spec.charge ?? spec.leap;
        e.state = 'rush';
        e.stateTime = 0;
        e.chargeVX = (dx / dist) * rush.speed;
        e.chargeVY = (dy / dist) * rush.speed;
      } else {
        e.state = 'strike';
        e.stateTime = 0;
        if (dist < spec.attackRange + 6) onAttack(e, spec.damage);
        e.cooldown = spec.attackDelay;
      }
    }
  } else if (e.state === 'rush') {
    const rush = spec.charge ?? spec.leap;
    e.x += e.chargeVX * dt;
    e.y += e.chargeVY * dt;
    if (dist < spec.attackRange && e.cooldown <= 0) {
      onAttack(e, spec.damage);
      e.cooldown = spec.attackDelay;
    }
    if (e.stateTime > rush.time || blocked(terrain, e.x, e.y) || (world.nodeGrid && world.nodeGrid.blocks(e.x, e.y, spec.radius * 0.6))) {
      e.x -= e.chargeVX * dt; e.y -= e.chargeVY * dt;
      e.state = 'chase'; e.stateTime = 0; e.cooldown = Math.max(e.cooldown, 0.55);
    }
    stepAnim(e, dt, 150);
    return;
  } else if (e.state === 'strike') {
    speed = 0;
    if (e.stateTime > 0.22) { e.state = 'chase'; e.stateTime = 0; }
  } else if (e.state === 'chase') {
    tx = dx / dist; ty = dy / dist;
    if (dist <= spec.attackRange && e.cooldown <= 0) {
      e.state = 'windup'; e.stateTime = 0;
    } else if (dist > spec.sight * 1.5) {
      e.state = 'roam'; e.stateTime = 0;
    }
  } else {
    // Roaming: a slow drift that turns every couple of seconds.
    if (e.stateTime > 2.2) { e.wanderAngle += (Math.random() - 0.5) * 2.4; e.stateTime = 0; }
    tx = Math.cos(e.wanderAngle); ty = Math.sin(e.wanderAngle);
    speed = spec.speed * 0.36;
    const canSee = dist < spec.sight && (!spec.fearsLight || lit < 0.5) && ward < 0.1;
    if (canSee) { e.state = 'chase'; e.stateTime = 0; }
  }

  if (speed > 0) {
    const len = Math.hypot(tx, ty) || 1;
    stepTowards(e, (tx / len) * speed, (ty / len) * speed, dt, terrain, world.nodeGrid);
  }
  stepAnim(e, dt, speed);
}

/** Moves one axis at a time so a creature slides along the shore instead of sticking. */
function stepTowards(e, vx, vy, dt, terrain, grid) {
  const r = ENEMIES[e.kind].radius * 0.6;
  const free = (x, y) => !blocked(terrain, x, y) && !(grid && grid.blocks(x, y, r));
  e.vx = vx; e.vy = vy;
  const nx = e.x + vx * dt;
  if (free(nx, e.y)) e.x = nx;
  else e.wanderAngle += 1.9;
  const ny = e.y + vy * dt;
  if (free(e.x, ny)) e.y = ny;
  else e.wanderAngle += 1.9;
}

function blocked(terrain, x, y) {
  return isBlocking(terrain, Math.floor(x / TILE), Math.floor(y / TILE));
}

function stepAnim(e, dt, speed) {
  e.animTime = Math.max(0, e.animTime + dt * (0.6 + speed / 40));
  e.frame = Math.floor(e.animTime * 4) % 4;
}

/** The direction the nearest ward is shoving a creature. */
function wardPush(structures, e) {
  let x = 0, y = 0;
  for (const s of structures) {
    const d = Math.hypot(s.x - e.x, s.y - e.y);
    if (d < 110 && d > 0.01) {
      const w = 1 - d / 110;
      x -= ((s.x - e.x) / d) * w;
      y -= ((s.y - e.y) / d) * w;
    }
  }
  return { x, y };
}

/** What the forest sends and when: pressure climbs by day, and nothing spawns on screen. */
export class SpawnDirector {
  constructor(seed) {
    this.rng = makeRng(seed ^ 0x77aa33cc);
    this.timer = 4;
    this.nightPeak = 0;
  }

  /** How many may be abroad at once: one on day one, climbing with every day survived. */
  cap(clock) {
    if (!clock.isNight) {
      return Math.min(SPAWNS.dayCapMax, SPAWNS.dayCapBase + Math.floor((clock.day - 1) * SPAWNS.dayCapPerDay));
    }
    return Math.min(SPAWNS.nightCapMax, SPAWNS.nightCapBase + Math.floor((clock.day - 1) * SPAWNS.nightCapPerDay));
  }

  update(dt, world) {
    const { enemies, clock, player, terrain } = world;
    // A held screenshot scene composes its own cast; the director stays out of it.
    if (world.screenshot) return;
    this.timer -= dt;

    // Creatures that wandered far away are taken off the board to keep the frame cheap.
    for (const e of enemies) {
      if (e.alive && Math.hypot(e.x - player.x, e.y - player.y) > SPAWNS.cullDistance) e.alive = false;
    }

    if (this.timer > 0) return;
    const living = enemies.filter((e) => e.alive).length;
    const cap = this.cap(clock);
    const interval = clock.isNight
      ? Math.max(1.1, SPAWNS.intervalNightBase - (clock.day - 1) * 0.22)
      : SPAWNS.intervalDay;
    this.timer = interval * (0.7 + this.rng() * 0.6);
    if (living >= cap) return;

    const kind = this.pickKind(clock);
    if (!kind) return;
    const spot = this.findSpot(player, terrain, world.nodeGrid);
    if (spot) enemies.push(makeEnemy(kind, spot.x, spot.y));
  }

  /** Night sends Hollows, and Stalkers once the player has lasted a couple of days. */
  pickKind(clock) {
    if (clock.isNight) {
      if (clock.day >= 2 && this.rng() < 0.3) return 'stalker';
      return this.rng() < 0.86 ? 'hollow' : 'bramblehog';
    }
    // Nothing hunts in the first morning: the opening minutes are for learning the woods.
    if (clock.day === 1 && clock.phase < 0.25) return null;
    return this.rng() < 0.82 ? 'bramblehog' : null;
  }

  /** A walkable spot on a ring just outside the view, so nothing pops in on screen. */
  findSpot(player, terrain, grid) {
    for (let i = 0; i < 26; i++) {
      const a = this.rng() * Math.PI * 2;
      const d = SPAWNS.ringMin + this.rng() * (SPAWNS.ringMax - SPAWNS.ringMin);
      const x = player.x + Math.cos(a) * d;
      const y = player.y + Math.sin(a) * d;
      if (x < TILE * 2 || y < TILE * 2 || x > (WORLD.w - 2) * TILE || y > (WORLD.h - 2) * TILE) continue;
      if (!blocked(terrain, x, y) && !(grid && grid.blocks(x, y, 8))) return { x, y };
    }
    return null;
  }
}
