// Scenario set-ups the game can boot straight into, so a screenshot shows a real frame
// of a real run instead of an empty first second. Everything here drives the same
// systems play does: it only decides where the run has got to.

import { ITEMS, NODES, PLAYER, STRUCTURES, TILE } from './config.js';
import { makeRng } from './rng.js';
import { makeStructure } from './structures.js';
import { makeEnemy } from './enemies.js';
import { isBlocking } from './worldgen.js';

/** Reads ?shot=<name>&seed=<n> off the page URL. */
export function readScenario() {
  const q = new URLSearchParams(location.search);
  const seedParam = q.get('seed');
  return {
    name: q.get('shot'),
    seed: seedParam === null ? (Math.random() * 0xffffffff) >>> 0 : (Number(seedParam) >>> 0),
  };
}

/** A spot at a chosen offset from a point, nudged along if it is water or occupied. */
function spotAt(world, x, y, dx, dy) {
  for (let i = 0; i < 24; i++) {
    const k = 1 + i * 0.07;
    const px = x + dx * k;
    const py = y + dy * k;
    if (isBlocking(world.terrain, Math.floor(px / TILE), Math.floor(py / TILE))) continue;
    const clash = world.structures.some((s) => Math.hypot(s.x - px, s.y - py) < s.radius + 18);
    if (!clash) return { x: px, y: py };
  }
  return { x: x + dx, y: y + dy };
}

/**
 * Plants scrub and boulders in a ring around a scene. A clearing edged by nothing but
 * pine trunks reads as empty; bushes and rock give the middle distance something to be.
 */
function scatterRing(world, x, y, inner, outer, wants) {
  const rng = makeRng(Math.round(x * 31 + y * 17));
  for (const [kind, count] of wants) {
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const d = inner + rng() * (outer - inner);
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      if (isBlocking(world.terrain, Math.floor(px / TILE), Math.floor(py / TILE))) continue;
      const spec = NODES[kind];
      world.nodes.push({
        id: 90000 + world.nodes.length, kind, x: px, y: py,
        hits: spec.hits, radius: spec.radius, tall: spec.tall,
        variant: rng.int(3), sway: rng() * 6.3, respawnAt: 0, alive: true, shake: 0,
      });
    }
  }
}

/** Puts the forest back around a camp, so a cleared scene is not ringed by bare ground. */
function regrowRing(world, x, y, inner, outer, want) {
  let placed = 0;
  for (const n of world.nodes) {
    if (placed >= want) break;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d > inner && d < outer && !n.alive) { n.alive = true; n.respawnAt = 0; placed++; }
  }
}

/** Clears a camp's ground, leaving a couple of stumps as the mark of the wood it cost. */
function clearCamp(world, x, y, radius, keepStumps = 2) {
  let stumps = 0;
  for (const n of world.nodes) {
    if (!n.alive || Math.hypot(n.x - x, n.y - y) >= radius) continue;
    n.alive = false;
    n.respawnAt = 9e9;
    const keep = n.kind === 'tree' && stumps < keepStumps;
    if (keep) stumps++;
    else n.cleared = true;
  }
}

/** Pins a scene's creatures where it put them, so a held shot keeps its composition. */
function pinCreatures(world, poses) {
  world.scenarioTick = (w) => {
    poses.forEach(([e, px, py]) => {
      e.x = px; e.y = py;
      e.state = 'chase';
      e.alive = true;
    });
  };
}

/** Drops a structure into the world, already finished building. */
function build(world, kind, x, y) {
  for (const n of world.nodes) {
    if (Math.hypot(n.x - x, n.y - y) < 24) { n.alive = false; n.cleared = true; n.respawnAt = 9e9; }
  }
  const s = makeStructure(kind, x, y);
  s.built = 1;
  if (kind === 'campfire') s.fuel = STRUCTURES.campfire.fuelMax * 0.72;
  world.structures.push(s);
  world.player.built++;
  return s;
}

/** Puts a creature in mid-hunt so it reads as a live threat, not scenery. */
function hunter(world, kind, x, y, state = 'chase') {
  const e = makeEnemy(kind, x, y);
  e.state = state;
  e.stateTime = state === 'windup' ? 0.18 : 0.4;
  e.frame = 1;
  world.enemies.push(e);
  return e;
}

const SCENARIOS = {
  /** The cover: night, a full camp, and three creatures at the rim of the firelight. */
  camp(world) {
    const { player, inventory, clock } = world;
    clock.phase = 0.74;
    clock.day = 4;
    world.wasNight = true;
    world.weather.kind = 'fog';
    world.weather.strength = 0.45;
    world.weather.target = 0.45;

    // A camp the player has clearly worked: the ground cleared, the wood pushed back.
    clearCamp(world, player.x, player.y, 62);
    regrowRing(world, player.x, player.y, 64, 190, 40);
    scatterRing(world, player.x, player.y, 70, 150, [['bush', 5], ['rock', 4], ['fern', 5]]);

    const fire = spotAt(world, player.x, player.y, 30, 6);
    build(world, 'campfire', fire.x, fire.y);
    build(world, 'shelter', ...Object.values(spotAt(world, player.x, player.y, 6, -46)));
    build(world, 'totem', ...Object.values(spotAt(world, player.x, player.y, -46, 26)));

    Object.assign(inventory.counts, { wood: 23, stone: 14, berry: 7, cooked: 4, fiber: 11, torch: 2, axe: 1, campfire: 1, shelter: 0, totem: 0 });
    inventory.slot = 2;
    player.torchBurn = ITEMS.torch.burn * 0.7;
    player.health = 72;
    player.hunger = 58;
    player.light = 84;
    player.kills = 9;
    player.gathered = 148;
    player.dir = 'right';
    player.frame = 1;

    // Three creatures held at the rim of the firelight, close enough to read and to
    // matter, far enough that the camp they are circling is still the subject.
    const poses = [
      [hunter(world, 'hollow', player.x + 92, player.y - 44), player.x + 92, player.y - 44],
      [hunter(world, 'hollow', player.x + 112, player.y + 40), player.x + 112, player.y + 40],
      [hunter(world, 'stalker', player.x - 84, player.y - 20), player.x - 84, player.y - 20],
    ];
    pinCreatures(world, poses);
    world.toasts.push({ text: 'Night falls — the Hollows are waking', colour: '#9fc2ff', life: 2.2 });
    return 'playing';
  },

  /** Daylight gathering: the forest at its greenest, an axe swing landing on a pine. */
  gather(world) {
    const { player, inventory, clock } = world;
    clock.phase = 0.22;
    clock.day = 2;
    world.weather.kind = 'clear';
    world.weather.strength = 0;

    Object.assign(inventory.counts, { wood: 9, stone: 5, berry: 4, cooked: 1, fiber: 6, torch: 1, axe: 1, campfire: 0, shelter: 0, totem: 0 });
    inventory.slot = 2;
    player.health = 94;
    player.hunger = 71;
    player.light = PLAYER.maxLight;
    player.gathered = 42;
    player.dir = 'right';
    player.frame = 1;

    // Line the player up on a pine standing in its own glade, so the act of chopping is
    // the subject of the frame instead of one more trunk in a wall of them.
    const tree = world.nodes
      .filter((n) => n.alive && n.kind === 'tree')
      .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
    if (tree) {
      for (const n of world.nodes) {
        const d = Math.hypot(n.x - tree.x, n.y - tree.y);
        if (n !== tree && n.alive && d < 56) { n.alive = false; n.cleared = true; n.respawnAt = 9e9; }
      }
      // A felled stump and the wood it gave, lying where the player left them.
      const stump = world.nodes.find((n) => n.kind === 'tree' && n.cleared && Math.hypot(n.x - tree.x, n.y - tree.y) < 56);
      if (stump) { stump.cleared = false; }
      world.drops.push({ id: 'wood', n: 2, x: tree.x - 54, y: tree.y + 26, bob: 0.4 });
      world.drops.push({ id: 'berry', n: 2, x: tree.x - 68, y: tree.y + 14, bob: 1.9 });

      player.x = tree.x - 20;
      player.y = tree.y + 6;
      player.swing = PLAYER.swingTime * 0.45;
      player.swingAngle = -0.25;
      tree.shake = 0.22;
      tree.hits = 2;
      for (let i = 0; i < 3; i++) world.particles.woodChips(tree.x - 4, tree.y - 20);
      world.floaters.push({ x: tree.x, y: tree.y - 30, text: '+4 Wood', colour: '#7ee0c4', size: 1.15, life: 1, max: 1 });
      world.camera.jumpTo(player);

      // Hold the gather going: the swing re-arms and the chips keep flying, so the
      // frame shows the act rather than the second after it.
      let sinceChips = 0;
      world.scenarioTick = (w, dt) => {
        if (w.player.swing <= 0.02) {
          w.player.swing = PLAYER.swingTime * 0.55;
          w.player.swingAngle = -0.25;
          tree.shake = 0.22;
        }
        sinceChips += dt;
        if (sinceChips > 0.7) { sinceChips = 0; w.particles.woodChips(tree.x - 4, tree.y - 20); }
        if (w.floaters.length === 0) {
          w.floaters.push({ x: tree.x, y: tree.y - 30, text: '+4 Wood', colour: '#7ee0c4', size: 1.15, life: 1, max: 1 });
        }
      };
    }
    // A Bramblehog already charging in from the open ground, so the day is not safe.
    const hog = hunter(world, 'bramblehog', player.x + 104, player.y + 52, 'chase');
    const outer = world.scenarioTick;
    world.scenarioTick = (w, dt) => {
      if (outer) outer(w, dt);
      hog.x = w.player.x + 104;
      hog.y = w.player.y + 52;
    };
    return 'playing';
  },

  /** The fight: a Hollow winding up on a torch-lit player, blood and sparks in the air. */
  fight(world) {
    const { player, inventory, clock } = world;
    clock.phase = 0.7;
    clock.day = 5;
    world.wasNight = true;
    world.weather.kind = 'rain';
    world.weather.strength = 0.85;
    world.weather.target = 0.85;

    clearCamp(world, player.x, player.y, 40);
    regrowRing(world, player.x, player.y, 42, 170, 30);
    scatterRing(world, player.x, player.y, 54, 140, [['bush', 4], ['rock', 3], ['fern', 4]]);
    const hearth = build(world, 'campfire', ...Object.values(spotAt(world, player.x, player.y, -34, 20)));
    hearth.fuel = STRUCTURES.campfire.fuelMax;

    Object.assign(inventory.counts, { wood: 16, stone: 9, berry: 3, cooked: 2, fiber: 8, torch: 1, axe: 1, campfire: 1, shelter: 1, totem: 0 });
    inventory.slot = 2;
    player.torchBurn = ITEMS.torch.burn * 0.45;
    player.health = 41;
    player.hunger = 33;
    player.light = 47;
    player.kills = 14;
    player.gathered = 203;
    player.dir = 'right';
    player.swing = PLAYER.swingTime * 0.5;
    player.swingAngle = -0.1;

    const near = hunter(world, 'hollow', player.x + 28, player.y - 4, 'windup');
    near.health = near.maxHealth * 0.45;
    near.hurtFlash = 0.8;
    const far = hunter(world, 'hollow', player.x + 86, player.y + 44);
    const stalker = hunter(world, 'stalker', player.x - 20, player.y - 58);
    world.particles.hitSpark(player.x + 24, player.y - 10);
    world.particles.burst(player.x + 26, player.y - 8, 10, ['#1a2030', '#9df0d6'], 58, { gravity: 30 });
    world.floaters.push({ x: player.x + 26, y: player.y - 22, text: '26', colour: '#ffd9a0', size: 1, life: 1, max: 1 });

    // Hold the exchange: the cast stays put, the axe keeps swinging, and the Hollow
    // keeps winding up to answer.
    const poses = [[near, player.x + 28, player.y - 4], [far, player.x + 86, player.y + 44], [stalker, player.x - 20, player.y - 58]];
    let sinceSpark = 0;
    world.scenarioTick = (w, dt) => {
      poses.forEach(([e, px, py]) => { e.x = px; e.y = py; });
      if (w.player.swing <= 0.02) {
        w.player.swing = PLAYER.swingTime * 0.62;
        w.player.swingAngle = -0.1;
      }
      // The sparks land on their own beat. Re-fired every swing they stack into a
      // column of glowing pixels instead of reading as one blow connecting.
      sinceSpark += dt;
      if (sinceSpark > 0.8) {
        sinceSpark = 0;
        w.particles.hitSpark(w.player.x + 24, w.player.y - 8);
        w.floaters.push({ x: w.player.x + 26, y: w.player.y - 22, text: '26', colour: '#ffd9a0', size: 1, life: 1, max: 1 });
      }
      near.state = 'windup';
      near.stateTime = Math.min(near.stateTime, 0.3);
      near.hurtFlash = Math.max(near.hurtFlash, 0.5);
    };
    return 'playing';
  },

  /** The crafting book open over a lit camp at dusk. */
  craft(world) {
    SCENARIOS.camp(world);
    // Daylight behind the panel: at contact-sheet size a night shot of a dark UI box
    // reads as nothing at all, while the same panel over a green wood reads as a game.
    world.clock.phase = 0.3;
    world.clock.day = 3;
    world.wasNight = false;
    world.weather.kind = 'clear';
    world.weather.strength = 0;
    world.weather.target = 0;
    world.enemies.length = 0;
    world.scenarioTick = null;
    world.toasts.length = 0;
    world.crafting.open = true;
    world.crafting.cursor = 3;
    Object.assign(world.inventory.counts, { wood: 19, stone: 12, berry: 6, cooked: 3, fiber: 10, torch: 2, axe: 1, campfire: 1, shelter: 0, totem: 0 });
    return 'playing';
  },

  /** The title card over a living world. */
  title(world) {
    world.clock.phase = 0.7;
    world.clock.day = 3;
    world.weather.kind = 'fog';
    world.weather.strength = 0.6;
    world.weather.target = 0.6;
    clearCamp(world, world.player.x, world.player.y, 34);
    build(world, 'campfire', ...Object.values(spotAt(world, world.player.x, world.player.y, 34, 10)));
    hunter(world, 'hollow', world.player.x + 96, world.player.y - 30, 'roam');
    return 'title';
  },
};

/** Applies a named scenario and says which mode to boot into; unknown names fall back. */
export function applyScenario(world, scenario, hooks) {
  const fn = SCENARIOS[scenario.name];
  if (!fn) return 'title';
  world.screenshot = true;
  world.scenarioTick = null;
  const mode = fn(world);
  world.camera.jumpTo(world.player);
  hooks.refreshLights(world);
  return mode;
}

/** The names a screenshot run can ask for. */
export const SCENARIO_NAMES = Object.keys(SCENARIOS);
