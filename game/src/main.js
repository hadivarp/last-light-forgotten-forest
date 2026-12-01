// LAST LIGHT — Forgotten Forest.
// Boots the canvas, builds a world from a seed, and runs the loop: read input, step
// every system, draw the world, draw the HUD.

import { CLOCK, ENEMIES, ITEMS, PLAYER, STRUCTURES, TILE, VIEW } from './config.js';
import { PALETTE } from './palette.js';
import { Input } from './input.js';
import { Camera } from './camera.js';
import { DayNight } from './daynight.js';
import { Weather } from './weather.js';
import { Particles } from './particles.js';
import { Lighting } from './lighting.js';
import { HOTBAR, Inventory } from './inventory.js';
import { Crafting } from './crafting.js';
import { Builder } from './building.js';
import { Audio } from './audio.js';
import { bakeAtlas, surface } from './sprites.js';
import { TerrainCache } from './terrain.js';
import { findSpawn, generateTerrain, scatterNodes } from './worldgen.js';
import { makePlayer, lightTorch, movePlayer, startSwing, tickPlayerTimers, torchRadius } from './player.js';
import { eat, restInShelter, tickSurvival } from './survival.js';
import { gather, nodeInReach, nodePrompt, updateNodes } from './resources.js';
import { SpawnDirector, updateEnemy } from './enemies.js';
import { cullDead, enemyStrike, nearestThreat, resolveSwing, updateFloaters } from './combat.js';
import { cookAtFire, feedFire, isLit, nearestLitFire, promptFor, updateStructure } from './structures.js';
import { renderWorld } from './render.js';
import { drawCrafting, drawHud } from './hud.js';
import { drawDeath, drawFirstLight, drawTitle } from './ui.js';
import { applyScenario, readScenario } from './shots.js';

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w * VIEW.scale;
canvas.height = VIEW.h * VIEW.scale;

const buffer = surface(VIEW.w, VIEW.h);
const input = new Input(canvas);
const audio = new Audio();

let world = null;
let mode = 'title';
let time = 0;
let last = performance.now();

/** Builds a whole new run from a seed. */
function createWorld(seed) {
  const terrain = generateTerrain(seed);
  const nodes = scatterNodes(terrain, seed, TILE);
  const spawn = findSpawn(terrain, nodes, TILE);
  const player = makePlayer(spawn.x, spawn.y);
  const camera = new Camera();
  camera.jumpTo(player);

  return {
    seed,
    terrain,
    terrainCache: new TerrainCache(terrain, seed),
    atlas: bakeAtlas(seed),
    nodes,
    structures: [],
    enemies: [],
    drops: [],
    floaters: [],
    toasts: [],
    particles: new Particles(),
    lighting: new Lighting(),
    inventory: new Inventory(),
    crafting: new Crafting(),
    builder: new Builder(),
    clock: new DayNight(0.1),
    weather: new Weather(seed),
    director: new SpawnDirector(seed),
    camera,
    player,
    audio,
    elapsed: 0,
    prompt: '',
    threat: null,
    wasNight: false,
    screenshot: false,
    scenarioTick: null,
    intro: 6,
  };
}

function toast(text, colour) {
  world.toasts.push({ text, colour, life: 2.6 });
  if (world.toasts.length > 3) world.toasts.shift();
}

function restart(seed = (Math.random() * 0xffffffff) >>> 0) {
  world = createWorld(seed);
  mode = 'playing';
}

// ---- one step of the simulation -------------------------------------------------

function update(dt) {
  const { player, clock, weather, camera, inventory, crafting, builder, particles, lighting } = world;
  world.elapsed += dt;
  if (world.intro > 0) world.intro -= dt;

  clock.advance(dt);
  weather.update(dt, clock.isNight);
  audio.setTension(clock.sky().dark);

  // Nightfall and dawn are announced, because both change what the player should do.
  if (clock.isNight && !world.wasNight) {
    world.wasNight = true;
    audio.play('nightfall');
    toast('Night falls — the Hollows are waking', '#9fc2ff');
  } else if (!clock.isNight && world.wasNight) {
    world.wasNight = false;
    player.daysSurvived++;
    audio.play('dawn');
    toast(`Dawn of day ${clock.day} — you survived the night`, PALETTE.light[2]);
  }

  if (crafting.open) {
    updateCraftingInput();
  } else {
    handlePlayInput(dt);
  }

  movePlayer(player, crafting.open ? { x: 0, y: 0 } : input.axis(), dt, world.terrain, input.down('ShiftLeft') || input.down('ShiftRight'));
  if (player.sprinting && player.stepTimer <= 0) {
    player.stepTimer = 1;
    particles.footfall(player.x, player.y + 8, '#55604f');
  }

  const torchOut = tickPlayerTimers(player, dt, inventory);
  if (torchOut === 'torch-out') toast('Your torch burns out', '#ff9a3c');

  updateNodes(world.nodes, dt, world.elapsed);
  for (const s of world.structures) updateStructure(s, dt, particles);
  world.director.update(dt, world);

  // The lighting rig must be up to date before the creatures read it.
  lighting.begin();
  refreshLights();

  for (const e of world.enemies) {
    if (e.alive) updateEnemy(e, dt, world, (enemy, dmg) => enemyStrike(world, enemy, dmg));
  }
  cullDead(world.enemies, dt);

  if (player.swing > 0 && player.swing > PLAYER.swingTime - dt - 0.0001) resolveSwing(world);

  collectDrops(dt);
  particles.update(dt);
  updateFloaters(world.floaters, dt);
  crafting.update(dt);
  inventory.update(dt);
  builder.update(world, camera.screenToWorld(input.mouse.x, input.mouse.y));

  // A few drifting motes for air. Kept sparse: a sky full of them reads as noise.
  if (Math.random() < 0.12) {
    particles.mote(camera.x + Math.random() * VIEW.w, camera.y + Math.random() * VIEW.h, clock.isNight);
  }

  const lit = lighting.litAt(player.x, player.y);
  const sheltered = world.structures.some((s) => s.kind === 'shelter' && Math.hypot(s.x - player.x, s.y - player.y) < s.radius);
  tickSurvival(player, dt, lit, clock.isNight, sheltered);

  // One place owns the end of a run. A creature's blow clears `alive` inside
  // damagePlayer and the meters clear it inside tickSurvival, so watching the flag
  // here catches every way of dying; watching only the meters missed death in combat.
  if (!player.alive && mode === 'playing') {
    mode = 'dead';
    audio.play('death');
    world.builder.cancel();
    world.crafting.open = false;
  }

  for (let i = world.toasts.length - 1; i >= 0; i--) {
    world.toasts[i].life -= dt;
    if (world.toasts[i].life <= 0) world.toasts.splice(i, 1);
  }

  // A held screenshot scene re-arms its own pose each frame (a swing mid-arc, chips in
  // the air), so the shot does not have to be caught in the first few frames.
  if (world.screenshot && world.scenarioTick) world.scenarioTick(world, dt);

  world.threat = nearestThreat(world.enemies, player);
  world.prompt = currentPrompt();
  camera.follow(player, dt);
}

/** Rebuilds the light list outside the render pass, so gameplay can read it too. */
function refreshLights() {
  const { structures, player, clock, lighting, weather } = world;
  const sky = clock.sky();
  if (sky.dark < 0.3) lighting.add(player.x, player.y, 9999, 0.2, 1 - sky.dark / 0.3);
  for (const s of structures) {
    const spec = STRUCTURES[s.kind];
    if (!isLit(s)) continue;
    const fade = s.kind === 'campfire' ? Math.min(1, 0.45 + s.fuel / 12) : 1;
    lighting.add(s.x, s.y - 4, spec.light * fade * weather.lightPenalty, s.kind === 'campfire' ? 1 : 0.1);
  }
  const tr = torchRadius(player) * weather.lightPenalty;
  if (tr > 0) lighting.add(player.x, player.y - 6, tr, 1, 0.95);
}

/** Walks dropped items toward the player and collects them on contact. */
function collectDrops(dt) {
  const { drops, player, inventory, audio: snd } = world;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    const dist = Math.hypot(d.x - player.x, d.y - player.y);
    if (dist < 34) {
      const pull = (1 - dist / 34) * 190;
      d.x += ((player.x - d.x) / dist) * pull * dt;
      d.y += ((player.y - d.y) / dist) * pull * dt;
    }
    if (dist < 8) {
      inventory.add(d.id, d.n);
      player.gathered += d.n;
      world.floaters.push({ x: d.x, y: d.y - 10, text: `+${d.n} ${ITEMS[d.id].name}`, colour: ITEMS[d.id].tint, size: 0.9, life: 0.9, max: 0.9 });
      snd.play('pickup');
      drops.splice(i, 1);
    }
  }
}

// ---- input ----------------------------------------------------------------------

function handlePlayInput(dt) {
  const { player, inventory, builder, crafting, camera, audio: snd } = world;

  for (let i = 0; i < HOTBAR.length; i++) {
    if (input.hit('Digit' + (i + 1))) {
      inventory.selectSlot(i);
      builder.cancel();
      snd.play('ui');
    }
  }
  if (input.hit('KeyC') || input.hit('Tab')) { crafting.toggle(); builder.cancel(); snd.play('ui'); }
  if (input.hit('KeyM')) toast(snd.toggleMute() ? 'Sound off' : 'Sound on');

  if (input.mouse.clicked) {
    if (builder.active) {
      tryPlace();
    } else {
      const aim = camera.screenToWorld(input.mouse.x, input.mouse.y);
      startSwing(player, aim.x, aim.y);
    }
  }

  if (input.hit('KeyE')) interact();
  if (input.hit('KeyF')) useSelected();
  if (input.hit('KeyR')) roast();
  if (input.hit('Escape')) builder.cancel();
}

function updateCraftingInput() {
  const { crafting, inventory, audio: snd } = world;
  if (input.hit('KeyW') || input.hit('ArrowUp')) { crafting.move(-1); snd.play('ui'); }
  if (input.hit('KeyS') || input.hit('ArrowDown')) { crafting.move(1); snd.play('ui'); }
  if (input.hit('Enter') || input.hit('Space')) {
    const made = crafting.craft(inventory);
    if (made) {
      snd.play('craft');
      toast(`Crafted ${ITEMS[made.id].name}`, PALETTE.light[2]);
    } else {
      snd.play('place-bad');
      toast('Not enough materials', '#e07a7a');
    }
  }
  if (input.hit('KeyC') || input.hit('Tab') || input.hit('Escape')) { crafting.toggle(); snd.play('ui'); }
}

/** E: gather whatever node is in reach, else use whatever structure is. */
function interact() {
  const { player, inventory, nodes, structures, particles, audio: snd } = world;
  const node = nodeInReach(nodes, player.x, player.y, PLAYER.reach);
  if (node) {
    const gained = gather(node, inventory, player, particles, inventory.hasAxe, world.elapsed);
    snd.play('gather');
    world.camera.kick(0.15);
    if (gained) {
      const parts = Object.entries(gained).map(([id, n]) => `+${n} ${ITEMS[id].name}`).join('  ');
      world.floaters.push({ x: node.x, y: node.y - 20, text: parts, colour: PALETTE.light[2], size: 1, life: 1.1, max: 1.1 });
    }
    return;
  }

  const s = structures.find((st) => Math.hypot(st.x - player.x, st.y - player.y) < st.radius + 14);
  if (!s) return;
  if (s.kind === 'campfire') {
    const fed = feedFire(s, inventory, 1);
    if (fed > 0) { snd.play('build'); toast('Fire fed', '#ff9a3c'); }
    else snd.play('place-bad');
  } else if (s.kind === 'shelter') {
    const fire = nearestLitFire(structures, s.x, s.y, 90);
    if (!fire) { snd.play('place-bad'); toast('A lean-to only shelters beside a lit fire', '#e07a7a'); return; }
    restInShelter(player);
    world.clock.skipToDawn();
    world.wasNight = false;
    snd.play('dawn');
    toast(`You rest until dawn — day ${world.clock.day}`, PALETTE.light[2]);
  }
}

/** R: roast raw berries on a fire the player is standing by, spending its fuel. */
function roast() {
  const { player, inventory, structures, audio: snd } = world;
  const fire = structures.find((s) => s.kind === 'campfire' && Math.hypot(s.x - player.x, s.y - player.y) < s.radius + 16);
  if (!fire) return;
  const cooked = cookAtFire(fire, inventory);
  if (cooked > 0) {
    snd.play('eat');
    world.particles.burst(fire.x, fire.y - 8, 8, ['#e8903c', '#ffd08a'], 36, { glow: true, gravity: -14 });
    toast(`Roasted ${cooked} berries — they feed twice as far`, '#e8903c');
  } else {
    snd.play('place-bad');
    toast(inventory.has('berry') ? 'The fire is too low to cook on' : 'No berries to roast', '#e07a7a');
  }
}

/** F: use the selected slot — eat it, light it, or start placing it. */
function useSelected() {
  const { player, inventory, builder, audio: snd } = world;
  const id = inventory.selectedId;
  const item = ITEMS[id];
  if (item.kind === 'food') {
    if (eat(player, inventory, id)) { snd.play('eat'); toast(`You eat ${item.name.toLowerCase()}`); }
    else snd.play('place-bad');
  } else if (item.kind === 'light') {
    if (lightTorch(player, inventory)) { snd.play('torch'); toast('Torch lit', '#ffb44a'); }
    else snd.play('place-bad');
  } else if (item.kind === 'build') {
    if (!inventory.has(id)) { snd.play('place-bad'); toast(`No ${item.name} to place`, '#e07a7a'); return; }
    if (builder.active && builder.itemId === id) tryPlace();
    else { builder.begin(id); snd.play('ui'); }
  } else {
    toast(inventory.has('axe') ? 'The axe is always in hand' : 'Craft a stone axe first');
  }
}

function tryPlace() {
  const { builder, player, audio: snd } = world;
  const built = builder.place(world);
  if (built) {
    player.built++;
    snd.play('build');
    world.camera.kick(0.4);
    world.particles.burst(built.x, built.y, 14, ['#8a5f36', '#9db070', '#5d636e'], 54, { gravity: 70 });
    toast(`${STRUCTURES[built.kind].name} built`, PALETTE.light[2]);
    if (built.kind === 'campfire') snd.play('torch');
  } else {
    snd.play('place-bad');
  }
}

/** The line the HUD shows for whatever is under the player's reach right now. */
function currentPrompt() {
  const { player, nodes, structures, inventory, builder } = world;
  if (builder.active) {
    return builder.ghost.valid
      ? `LEFT CLICK  place ${ITEMS[builder.itemId].name}   ·   ESC cancel`
      : `${builder.ghost.reason}   ·   ESC cancel`;
  }
  const node = nodeInReach(nodes, player.x, player.y, PLAYER.reach);
  if (node) return nodePrompt(node, inventory.hasAxe);
  const s = structures.find((st) => Math.hypot(st.x - player.x, st.y - player.y) < st.radius + 14);
  if (s) {
    const fire = s.kind === 'shelter' ? nearestLitFire(structures, s.x, s.y, 90) : null;
    return promptFor(s, inventory, !!fire);
  }
  return '';
}

// ---- the loop -------------------------------------------------------------------

function frame(now) {
  // The first rAF timestamp can predate this module finishing, so dt is floored at 0:
  // a negative step ran every animation counter backwards.
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  time += dt;

  if (mode === 'playing') update(dt);
  else if (mode === 'dead') {
    world.particles.update(dt);
    world.camera.follow(world.player, dt);
  }

  renderWorld(buffer.ctx, world);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buffer.canvas, 0, 0, canvas.width, canvas.height);

  if (mode === 'playing') {
    drawHud(ctx, world, canvas.width, canvas.height);
    if (world.crafting.open) drawCrafting(ctx, world, canvas.width, canvas.height);
    drawFirstLight(ctx, canvas.width, canvas.height, Math.max(0, Math.min(1, world.intro / 3)));
  } else if (mode === 'title') {
    drawTitle(ctx, canvas.width, canvas.height, time);
  } else {
    drawHud(ctx, world, canvas.width, canvas.height);
    drawDeath(ctx, canvas.width, canvas.height, world, time);
  }

  if (mode === 'title' && (input.hit('Enter') || input.hit('Space') || input.mouse.clicked)) {
    audio.ensure();
    restart(world.seed);
  }
  if (mode === 'dead' && input.hit('KeyR')) restart();

  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- boot -----------------------------------------------------------------------

const scenario = readScenario();
world = createWorld(scenario.seed);
if (scenario.name) {
  mode = applyScenario(world, scenario, { toast, refreshLights });
  if (mode === 'playing') world.intro = 0;
}
requestAnimationFrame(frame);

// Exposed so a scenario or a test harness can look at the running game.
window.LASTLIGHT = { get world() { return world; }, get mode() { return mode; }, restart };
