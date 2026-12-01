// Swings landing, creatures dying, and the floating numbers that make both read at a
// glance.

import { ENEMIES, ITEMS, PLAYER } from './config.js';
import { PALETTE } from './palette.js';
import { swingPoint } from './player.js';
import { damagePlayer } from './survival.js';

const DEATH_COLOURS = {
  hollow: [PALETTE.hollowEdge, '#243048', PALETTE.hollowEye],
  bramblehog: [PALETTE.hogBody, PALETTE.hogBristle, PALETTE.hogEye],
  stalker: [PALETTE.stalkerBody, PALETTE.stalkerLimb, PALETTE.stalkerEye],
};

/** A short-lived number or word that rises off whatever it belongs to. */
export function makeFloater(x, y, text, colour, size = 1) {
  return { x, y, text, colour, size, life: 0.95, max: 0.95 };
}

export function updateFloaters(floaters, dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt;
    f.y -= dt * 17;
    if (f.life <= 0) floaters.splice(i, 1);
  }
}

/**
 * Resolves a swing: everything inside the arc takes a hit, is knocked back, and flashes.
 * The bare-handed damage is deliberately poor, so an axe is worth the stone it costs.
 */
/** Scatters what a felled creature leaves, for the player to walk over and pick up. */
function spillDrops(world, enemy) {
  const spoils = ENEMIES[enemy.kind].drops;
  if (!spoils) return;
  for (const [id, n] of Object.entries(spoils)) {
    const a = Math.random() * Math.PI * 2;
    world.drops.push({
      id, n,
      x: enemy.x + Math.cos(a) * 7,
      y: enemy.y + Math.sin(a) * 5,
      bob: Math.random() * 6.3,
    });
  }
}

export function resolveSwing(world) {
  const { player, enemies, particles, floaters, camera, audio, inventory } = world;
  const hasAxe = inventory.hasAxe;
  const damage = hasAxe ? ITEMS.axe.damage : 11;
  const point = swingPoint(player);
  let landed = 0;

  for (const e of enemies) {
    if (!e.alive) continue;
    const spec = ENEMIES[e.kind];
    const d = Math.hypot(e.x - point.x, e.y - point.y);
    if (d > spec.radius + 12) continue;

    e.health -= damage;
    e.hurtFlash = 1;
    landed++;

    const kb = hasAxe ? 108 : 72;
    const a = Math.atan2(e.y - player.y, e.x - player.x);
    e.x += Math.cos(a) * kb * 0.055;
    e.y += Math.sin(a) * kb * 0.055;

    particles.hitSpark(e.x, e.y - 6, hasAxe ? '#fff0b8' : '#dfeae4');
    floaters.push(makeFloater(e.x, e.y - 14, String(damage), '#ffd9a0'));

    if (e.health <= 0) {
      e.alive = false;
      e.deathTime = 0.4;
      player.kills++;
      particles.creatureDeath(e.x, e.y - 6, DEATH_COLOURS[e.kind]);
      spillDrops(world, e);
      floaters.push(makeFloater(e.x, e.y - 22, ENEMIES[e.kind].name + ' felled', PALETTE.light[2], 0.85));
      audio.play('kill');
      camera.kick(0.5);
    }
  }

  if (landed > 0) {
    camera.kick(hasAxe ? 0.34 : 0.2);
    audio.play(hasAxe ? 'chop' : 'punch');
  } else {
    audio.play('whiff');
  }
  return landed;
}

/** A creature's blow landing on the player. */
export function enemyStrike(world, enemy, amount) {
  const { player, particles, floaters, camera, audio } = world;
  // A screenshot scenario holds its composed frame: creatures still close in and wind
  // up, but nothing lands, so the shot shows the scene it was set up to show.
  if (world.screenshot) return false;
  if (!damagePlayer(player, amount)) return false;

  const a = Math.atan2(player.y - enemy.y, player.x - enemy.x);
  player.vx += Math.cos(a) * 125;
  player.vy += Math.sin(a) * 125;

  particles.burst(player.x, player.y - 8, 10, ['#d8434f', '#8e2b3a', '#ff7b7b'], 62, { gravity: 60 });
  floaters.push(makeFloater(player.x, player.y - 20, '-' + Math.round(amount), '#ff8a8a'));
  camera.kick(0.8);
  audio.play('hurt');
  return true;
}

/** Fades the corpses out, then drops them from the list. */
export function cullDead(enemies, dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.alive) continue;
    e.deathTime -= dt;
    if (e.deathTime <= 0) enemies.splice(i, 1);
  }
}

/** The creature nearest the player, used by the HUD's danger arrow. */
export function nearestThreat(enemies, player, within = 210) {
  let best = null, bestD = within;
  for (const e of enemies) {
    if (!e.alive || e.state === 'roam' || e.state === 'flee') continue;
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best ? { enemy: best, distance: bestD } : null;
}

/** True while the player's mercy window is blinking them. */
export function playerBlinking(player) {
  return player.invuln > 0 && Math.floor(player.invuln * 14) % 2 === 0;
}

export { PLAYER };
