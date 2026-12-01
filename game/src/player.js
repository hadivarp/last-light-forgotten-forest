// The survivor: how they move, which way they face, when they swing, and the torch
// burning down in their off hand.

import { ITEMS, PLAYER, TILE } from './config.js';
import { isBlocking } from './worldgen.js';

export function makePlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0,
    dir: 'down',
    frame: 0,
    animTime: 0,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    light: PLAYER.maxLight,
    swing: 0,
    swingAngle: 0,
    invuln: 0,
    hurtFlash: 0,
    torchBurn: 0,
    sprinting: false,
    stepTimer: 0,
    alive: true,
    daysSurvived: 0,
    kills: 0,
    built: 0,
    gathered: 0,
  };
}

/** Steers, slides along blocked tiles, and keeps the walk cycle in step with the speed. */
export function movePlayer(player, axis, dt, terrain, wantSprint, grid) {
  const canSprint = wantSprint && player.hunger > 6 && (axis.x !== 0 || axis.y !== 0);
  player.sprinting = canSprint;
  const top = canSprint ? PLAYER.sprintSpeed : PLAYER.speed;

  if (axis.x !== 0 || axis.y !== 0) {
    player.vx += axis.x * PLAYER.accel * dt;
    player.vy += axis.y * PLAYER.accel * dt;
    if (Math.abs(axis.x) > Math.abs(axis.y)) player.dir = axis.x < 0 ? 'left' : 'right';
    else player.dir = axis.y < 0 ? 'up' : 'down';
  } else {
    const drop = PLAYER.friction * dt;
    const len = Math.hypot(player.vx, player.vy);
    if (len <= drop) { player.vx = 0; player.vy = 0; }
    else { player.vx -= (player.vx / len) * drop; player.vy -= (player.vy / len) * drop; }
  }

  const speed = Math.hypot(player.vx, player.vy);
  if (speed > top) { player.vx = (player.vx / speed) * top; player.vy = (player.vy / speed) * top; }

  slide(player, player.vx * dt, 0, terrain, grid);
  slide(player, 0, player.vy * dt, terrain, grid);

  // Four-frame walk cycle; frames 1 and 3 are the strides, 0 and 2 the passes.
  if (speed > 6) {
    player.animTime += dt * (speed / 26);
    player.frame = Math.floor(player.animTime * 4) % 4;
    player.stepTimer -= dt * (speed / 48);
  } else {
    player.animTime = 0;
    player.frame = 0;
  }
}

/**
 * Moves one axis and gives the step back if it would end in water or inside a trunk.
 * Axis at a time is what lets a player slide along a shoreline or round a boulder
 * instead of sticking to it.
 */
function slide(player, dx, dy, terrain, grid) {
  const nx = player.x + dx, ny = player.y + dy;
  const r = PLAYER.radius;
  const corners = [[nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r]];
  for (const [cx, cy] of corners) {
    if (isBlocking(terrain, Math.floor(cx / TILE), Math.floor(cy / TILE))) return;
  }
  if (grid && grid.blocks(nx, ny, r)) return;
  player.x = nx;
  player.y = ny;
}

/** Starts a swing toward a world point. Ignored while one is already running. */
export function startSwing(player, aimX, aimY) {
  if (player.swing > 0) return false;
  player.swing = PLAYER.swingTime;
  player.swingAngle = Math.atan2(aimY - player.y, aimX - player.x);
  return true;
}

/** Counts down the swing, the hurt flash, the mercy window and the torch. */
export function tickPlayerTimers(player, dt, inventory) {
  if (player.swing > 0) player.swing = Math.max(0, player.swing - dt);
  if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
  if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt * 3.4);
  if (player.torchBurn > 0) {
    player.torchBurn = Math.max(0, player.torchBurn - dt);
    if (player.torchBurn === 0) return 'torch-out';
  }
  return null;
}

/** Lights a carried torch, spending one from the pack. */
export function lightTorch(player, inventory) {
  if (player.torchBurn > 0 || !inventory.take('torch', 1)) return false;
  player.torchBurn = ITEMS.torch.burn;
  return true;
}

/** How far the carried torch throws light, guttering as it burns down. */
export function torchRadius(player) {
  if (player.torchBurn <= 0) return 0;
  const left = Math.min(1, player.torchBurn / 14);
  return ITEMS.torch.radius * (0.5 + left * 0.5);
}

/** Where the swing's hit box sits this frame. */
export function swingPoint(player) {
  const t = 1 - player.swing / PLAYER.swingTime;
  const a = player.swingAngle - PLAYER.swingArc / 2 + PLAYER.swingArc * t;
  return { x: player.x + Math.cos(a) * 14, y: player.y - 4 + Math.sin(a) * 14, angle: a };
}
