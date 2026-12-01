// Draws one frame of the world into the low-resolution buffer: ground, then everything
// that stands on it sorted back to front, then weather and the night over the top.

import { ENEMIES, ITEMS, STRUCTURES, TILE, VIEW } from './config.js';
import { MOONLIGHT, PALETTE } from './palette.js';
import { Lighting } from './lighting.js';
import { isLit, lightRadius } from './structures.js';
import { playerBlinking } from './combat.js';
import { swingPoint, torchRadius } from './player.js';

/**
 * Everything on screen that needs sorting by its feet, gathered once per frame. The
 * island holds thousands of nodes, so anything outside the camera's margin is dropped
 * before the sort rather than drawn and clipped.
 */
function collectDrawables(world, camX, camY) {
  const list = [];
  const { nodes, structures, enemies, player, drops } = world;
  const x0 = camX - 48, x1 = camX + VIEW.w + 48;
  const y0 = camY - 64, y1 = camY + VIEW.h + 48;
  const onScreen = (o) => o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1;

  for (const n of nodes) if (onScreen(n)) list.push({ y: n.y, kind: 'node', ref: n });
  for (const s of structures) if (onScreen(s)) list.push({ y: s.y, kind: 'structure', ref: s });
  for (const e of enemies) if (onScreen(e)) list.push({ y: e.y, kind: 'enemy', ref: e });
  for (const d of drops) if (onScreen(d)) list.push({ y: d.y, kind: 'drop', ref: d });
  list.push({ y: player.y, kind: 'player', ref: player });
  list.sort((a, b) => a.y - b.y);
  return list;
}

export function renderWorld(ctx, world) {
  const { camera, terrainCache, clock, weather, lighting, particles, builder } = world;
  const camX = camera.drawX, camY = camera.drawY;
  const sky = clock.sky();

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  terrainCache.draw(ctx, camX, camY, VIEW.w, VIEW.h);

  // Build ghost sits on the ground, under everything that stands on it.
  if (builder.active) drawGhost(ctx, world, camX, camY);

  // Gather the light for this frame before anything is drawn over it.
  lighting.begin();
  collectLights(world, lighting, weather.lightPenalty);

  for (const item of collectDrawables(world, camX, camY)) {
    if (item.kind === 'node') drawNode(ctx, world, item.ref, camX, camY);
    else if (item.kind === 'structure') drawStructure(ctx, world, item.ref, camX, camY);
    else if (item.kind === 'enemy') drawEnemy(ctx, world, item.ref, camX, camY);
    else if (item.kind === 'drop') drawDrop(ctx, world, item.ref, camX, camY);
    else drawPlayer(ctx, world, camX, camY);
  }

  particles.draw(ctx, camX, camY);
  weather.drawFog(ctx);
  Lighting.ambientWash(ctx, sky);
  Lighting.moonWash(ctx, sky, MOONLIGHT);
  lighting.render(ctx, camX, camY, sky);
  if (sky.dark > 0.2) drawEyeGlow(ctx, world, camX, camY);
  particles.drawGlow(ctx, camX, camY);
  drawFloaters(ctx, world, camX, camY);
  weather.drawRain(ctx);
  Lighting.vignette(ctx, 0.22 + sky.dark * 0.2);
}

/** Fills the lighting rig: the sky itself at midday, every fire, the torch, the totems. */
function collectLights(world, lighting, penalty) {
  const { structures, player, clock } = world;
  const sky = clock.sky();

  // By day the world is lit everywhere, so the survival meter reads as safe.
  if (sky.dark < 0.3) lighting.add(player.x, player.y, 9999, 0.2, 1 - sky.dark / 0.3);

  for (const s of structures) {
    const r = lightRadius(s, penalty);
    if (r <= 0) continue;
    const flicker = s.kind === 'campfire' ? Math.sin(s.flicker) * 0.055 + Math.sin(s.flicker * 2.7) * 0.03 : 0;
    lighting.add(s.x, s.y - 4, r, s.kind === 'campfire' ? 1 : 0.1, 1, flicker);
  }

  const tr = torchRadius(player) * penalty;
  if (tr > 0) {
    const flicker = Math.sin(performance.now() / 70) * 0.07;
    lighting.add(player.x, player.y - 6, tr, 1, 0.95, flicker);
  }

  // Creature eyes are their own small lamps. They throw almost no useful light, but at
  // night they are how a player spots what is coming before it has a shape.
  for (const e of world.enemies) {
    const spec = ENEMIES[e.kind];
    if (!e.alive || !spec.eyeGlow) continue;
    lighting.add(e.x, e.y - 12, spec.eyeGlow.radius, 0.0, 0.5, Math.sin(e.animTime * 5) * 0.12);
  }
}

/** The hot core of each creature's eyes, added over the darkness so they truly glow. */
function drawEyeGlow(ctx, world, camX, camY) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const e of world.enemies) {
    const spec = ENEMIES[e.kind];
    if (!e.alive || !spec.eyeGlow) continue;
    const r = spec.eyeGlow.radius * 0.55;
    const sx = e.x - camX, sy = e.y - camY - 12;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    const pulse = e.state === 'windup' ? 0.85 : 0.45;
    g.addColorStop(0, spec.eyeGlow.colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = pulse;
    ctx.fillStyle = g;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawNode(ctx, world, n, camX, camY) {
  const { atlas } = world;
  const shake = n.shake > 0 ? Math.sin(n.shake * 60) * n.shake * 7 : 0;
  const sway = Math.sin(n.sway + world.weather.time * 1.4) * (world.weather.wind * (n.tall ? 1.5 : 0.7));

  if (!n.alive) {
    if (n.cleared) return; // a node a scene cleared away entirely, not one just felled
    if (n.kind === 'tree') ctx.drawImage(atlas.stump, Math.round(n.x - 19 - camX), Math.round(n.y - 52 - camY));
    else if (n.kind === 'bush') ctx.drawImage(atlas.bushPicked[n.variant], Math.round(n.x - 11 - camX), Math.round(n.y - 16 - camY));
    return;
  }

  const x = Math.round(n.x - camX + shake + sway);
  const y = Math.round(n.y - camY);
  if (n.kind === 'tree') ctx.drawImage(atlas.tree[n.variant], x - 19, y - 52);
  else if (n.kind === 'rock') ctx.drawImage(atlas.rock[n.variant], x - 14, y - 22);
  else if (n.kind === 'bush') ctx.drawImage(atlas.bush[n.variant], x - 11, y - 16);
  else ctx.drawImage(atlas.fern[n.variant], x - 10, y - 15);
}

function drawStructure(ctx, world, s, camX, camY) {
  const { atlas } = world;
  const x = Math.round(s.x - camX), y = Math.round(s.y - camY);
  const rise = Math.round((1 - s.built) * 7);

  if (s.kind === 'campfire') {
    ctx.drawImage(atlas.campfire, x - 13, y - 14 + rise);
    if (isLit(s)) drawFlame(ctx, x, y - 10, s.flicker, Math.min(1, 0.45 + s.fuel / 13));
  } else if (s.kind === 'shelter') {
    ctx.drawImage(atlas.shelter, x - 22, y - 35 + rise);
  } else {
    ctx.drawImage(atlas.totem, x - 11, y - 28 + rise);
    const pulse = 0.6 + 0.4 * Math.sin(s.flicker * 0.4);
    ctx.save();
    ctx.globalAlpha = pulse * 0.8;
    ctx.fillStyle = PALETTE.light[2];
    ctx.fillRect(x - 2, y - 24, 4, 2);
    ctx.restore();
  }
}

/** A campfire's flame, drawn fresh each frame so it never stops moving. */
function drawFlame(ctx, x, y, t, strength) {
  const h = (5 + Math.sin(t) * 1.6 + Math.sin(t * 2.3) * 1.1) * strength;
  const w = 3 + Math.sin(t * 1.7) * 0.8;
  ctx.fillStyle = PALETTE.fireLow;
  ctx.fillRect(x - w - 1, y - h, w * 2 + 2, h + 3);
  ctx.fillStyle = PALETTE.fireMid;
  ctx.fillRect(x - w, y - h + 1, w * 2, h);
  ctx.fillStyle = PALETTE.fireCore;
  ctx.fillRect(x - 1, y - h + 2, 2, Math.max(1, h - 2));
}

function drawEnemy(ctx, world, e, camX, camY) {
  const { atlas } = world;
  const spec = ENEMIES[e.kind];
  const frames = atlas[e.kind];
  const img = frames[((e.frame % frames.length) + frames.length) % frames.length];
  const x = Math.round(e.x - camX - img.width / 2);
  const y = Math.round(e.y - camY - img.height + 4);

  ctx.save();
  if (!e.alive) ctx.globalAlpha = Math.max(0, e.deathTime / 0.4);

  // The wind-up tell: a halo gathers behind the creature and its own pixels brighten,
  // so the player reads "about to strike" without a block of colour covering the shape.
  const tell = e.state === 'windup' ? Math.min(1, e.stateTime / spec.windup) : 0;
  if (tell > 0) {
    const colour = spec.eyeGlow ? spec.eyeGlow.colour : '#9df0d6';
    const cx = x + img.width / 2, cy = y + img.height / 2;
    const r = img.width * (0.7 + tell * 0.4);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.16 + tell * 0.3;
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
  }

  ctx.drawImage(img, x, y);
  if (tell > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.25 + tell * 0.45;
    ctx.drawImage(img, x, y);
    ctx.restore();
  }

  if (e.hurtFlash > 0) {
    ctx.save();
    ctx.globalAlpha = e.hurtFlash * 0.85;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(img, x, y);
    ctx.drawImage(img, x, y);
    ctx.restore();
  }
  ctx.restore();

  // A health pip only once it has been hurt, so an untouched forest stays clean.
  if (e.alive && e.health < e.maxHealth) {
    const w = 16;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x + img.width / 2 - w / 2, y - 5, w, 3);
    ctx.fillStyle = '#d8434f';
    ctx.fillRect(x + img.width / 2 - w / 2, y - 5, Math.round((w * e.health) / e.maxHealth), 3);
  }
}

function drawDrop(ctx, world, d, camX, camY) {
  const bob = Math.sin(d.bob + performance.now() / 320) * 1.6;
  ctx.drawImage(world.atlas.drops[d.id], Math.round(d.x - 5 - camX), Math.round(d.y - 9 - camY + bob));
}

function drawPlayer(ctx, world, camX, camY) {
  const { player, atlas } = world;
  // The mercy window fades the figure rather than hiding it: a player who blinks out
  // entirely is a player who cannot see where they are standing.
  const blinking = playerBlinking(player);

  const lit = player.torchBurn > 0;
  const set = atlas.player[player.dir][lit ? 'lit' : 'plain'];
  const img = set[((player.frame % set.length) + set.length) % set.length];
  const x = Math.round(player.x - camX - 10);
  const y = Math.round(player.y - camY - 25);

  ctx.save();
  if (blinking) ctx.globalAlpha = 0.4;
  ctx.drawImage(img, x, y);
  ctx.restore();

  if (player.hurtFlash > 0) {
    ctx.save();
    ctx.globalAlpha = player.hurtFlash * 0.8;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ff5a5a';
    ctx.fillRect(x, y, img.width, img.height);
    ctx.restore();
  }

  if (player.swing > 0) drawSwing(ctx, world, camX, camY);
}

/** The swing arc: a bright crescent that sweeps where the hit box actually is. */
function drawSwing(ctx, world, camX, camY) {
  const { player, inventory } = world;
  const p = swingPoint(player);
  const t = 1 - player.swing / 0.3;
  const axe = inventory.hasAxe;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.75 * (1 - t * 0.5);
  ctx.strokeStyle = axe ? '#fff0b8' : '#cfe6de';
  ctx.lineWidth = axe ? 3 : 2;
  ctx.beginPath();
  ctx.arc(player.x - camX, player.y - 4 - camY, 14, p.angle - 0.55, p.angle + 0.2);
  ctx.stroke();
  ctx.restore();
  if (axe) {
    ctx.fillStyle = PALETTE.rockHigh;
    ctx.fillRect(Math.round(p.x - camX) - 1, Math.round(p.y - camY) - 1, 3, 3);
  }
}

/** The build ghost: the footprint, its reach ring, and red when the spot is no good. */
function drawGhost(ctx, world, camX, camY) {
  const { builder } = world;
  const g = builder.ghost;
  const spec = STRUCTURES[g.kind];
  const x = Math.round(g.x - camX), y = Math.round(g.y - camY);
  const ok = g.valid;

  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = ok ? '#7ee0c4' : '#e06a6a';
  ctx.fillRect(x - spec.radius, y - spec.radius / 2, spec.radius * 2, spec.radius);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = ok ? '#7ee0c4' : '#e06a6a';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.strokeRect(x - TILE / 2 + 0.5, y - TILE / 2 + 0.5, TILE - 1, TILE - 1);

  // The light a campfire would throw from here, so the player can plan a camp.
  if (ok && spec.light > 0) {
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(x, y, spec.light * 0.75, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawFloaters(ctx, world, camX, camY) {
  ctx.save();
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    const a = Math.min(1, f.life / f.max * 1.5);
    ctx.globalAlpha = a;
    ctx.font = `700 ${Math.round(8 * f.size)}px ui-monospace, Menlo, monospace`;
    ctx.fillStyle = '#05090c';
    ctx.fillText(f.text, Math.round(f.x - camX) + 1, Math.round(f.y - camY) + 1);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, Math.round(f.x - camX), Math.round(f.y - camY));
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

export { ITEMS };
