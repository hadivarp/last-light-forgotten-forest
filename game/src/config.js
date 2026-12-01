// Every tunable number of LAST LIGHT in one place, so balance can be read and changed
// without hunting through the systems that use it.

/** The low-resolution buffer the world is drawn into, and the integer factor it is upscaled by. */
export const VIEW = { w: 384, h: 216, scale: 3 };

/** Side of one terrain tile, in world pixels. */
export const TILE = 16;

/** The island's size in tiles. Beyond its shore the water never ends. */
export const WORLD = { w: 240, h: 240 };

/** Terrain kinds. The order is the draw order of their blend, lowest first. */
export const GROUND = {
  WATER: 0,
  SHORE: 1,
  MIRE: 2,
  DIRT: 3,
  GRASS: 4,
  MOSS: 5,
  STONE: 6,
};

/** How long one in-game day lasts, and how the clock splits it. */
export const CLOCK = {
  daySeconds: 168,
  dawn: 0.0,
  morning: 0.08,
  dusk: 0.56,
  night: 0.66,
  lateNight: 0.9,
};

/** Player movement, reach and stamina. */
export const PLAYER = {
  speed: 62,
  sprintSpeed: 104,
  accel: 680,
  friction: 620,
  radius: 5,
  reach: 26,
  swingTime: 0.3,
  swingArc: 1.5,
  invulnTime: 0.7,
  maxHealth: 100,
  maxHunger: 100,
  maxLight: 100,
};

/** The three survival meters: how fast each falls, and what it costs when empty. */
export const SURVIVAL = {
  hungerPerSecond: 0.62,
  sprintHungerPerSecond: 2.4,
  starveDamagePerSecond: 3.2,
  lightDrainPerSecond: 5.5,
  lightRecoverPerSecond: 26.0,
  darkDamagePerSecond: 3.6,
  healPerSecondFed: 1.4,
  healHungerFloor: 55,
};

/** Resource nodes: how much they hold, how long a swing takes and how fast they come back. */
export const NODES = {
  tree: { hits: 4, yields: { wood: 2 }, respawn: 95, radius: 7, tall: true },
  rock: { hits: 5, yields: { stone: 2 }, respawn: 130, radius: 7, tall: false },
  bush: { hits: 1, yields: { berry: 2 }, respawn: 42, radius: 5, tall: false },
  fern: { hits: 1, yields: { fiber: 2 }, respawn: 30, radius: 5, tall: false },
};

/** Everything the player can hold. `place` names a structure in STRUCTURES. */
export const ITEMS = {
  wood: { name: 'Wood', kind: 'resource', tint: '#8a5a32' },
  stone: { name: 'Stone', kind: 'resource', tint: '#8d94a1' },
  berry: { name: 'Berries', kind: 'food', tint: '#d94f67', heals: 4, feeds: 17 },
  cooked: { name: 'Roast Berries', kind: 'food', tint: '#e8903c', heals: 14, feeds: 38 },
  fiber: { name: 'Fiber', kind: 'resource', tint: '#9db070' },
  torch: { name: 'Torch', kind: 'light', tint: '#ffb44a', burn: 85, radius: 62 },
  axe: { name: 'Stone Axe', kind: 'tool', tint: '#b9c2cf', damage: 26, gather: 2 },
  campfire: { name: 'Campfire', kind: 'build', tint: '#ff9a3c', place: 'campfire' },
  shelter: { name: 'Lean-to', kind: 'build', tint: '#7d6a4a', place: 'shelter' },
  totem: { name: 'Ward Totem', kind: 'build', tint: '#7ee0c4', place: 'totem' },
};

/** The crafting book, in the order the panel lists it. */
export const RECIPES = [
  { id: 'torch', out: { torch: 1 }, cost: { wood: 2, fiber: 1 }, blurb: 'Carried light. Burns down.' },
  { id: 'axe', out: { axe: 1 }, cost: { wood: 3, stone: 2, fiber: 2 }, blurb: 'Hits harder, gathers twice.' },
  { id: 'campfire', out: { campfire: 1 }, cost: { wood: 5, stone: 3 }, blurb: 'A pool of safe light. Eats wood.' },
  { id: 'shelter', out: { shelter: 1 }, cost: { wood: 12, fiber: 8 }, blurb: 'Rest by a fire until dawn.' },
  { id: 'totem', out: { totem: 1 }, cost: { stone: 10, fiber: 6, wood: 4 }, blurb: 'Hollows will not cross it.' },
];

/** Placed structures: what they cost to keep, how far their light or ward reaches. */
export const STRUCTURES = {
  campfire: {
    name: 'Campfire', radius: 8, light: 78, warmth: 1,
    fuelPerSecond: 0.1, fuelMax: 30, fuelStart: 12, repels: 1,
    cookFuel: 2.5, cookBerries: 3,
  },
  shelter: { name: 'Lean-to', radius: 13, light: 0, warmth: 0, repels: 0 },
  totem: { name: 'Ward Totem', radius: 9, light: 22, warmth: 0, repels: 2, wardRadius: 96 },
};

/** The three creatures of the Forgotten Forest. */
export const ENEMIES = {
  hollow: {
    name: 'Hollow', health: 44, speed: 30, damage: 11, radius: 6,
    sight: 118, attackRange: 15, attackDelay: 0.9, windup: 0.42,
    fearsLight: true, nightOnly: true, xp: 1,
    eyeGlow: { colour: '#9df0d6', radius: 17 },
    drops: { fiber: 1 },
  },
  bramblehog: {
    name: 'Bramblehog', health: 62, speed: 36, damage: 12, radius: 7,
    sight: 96, attackRange: 18, attackDelay: 1.9, windup: 0.55,
    charge: { speed: 150, time: 0.85 }, fearsLight: false, nightOnly: false, xp: 2,
    eyeGlow: { colour: '#ff7a4a', radius: 11 },
    drops: { berry: 2 },
  },
  stalker: {
    name: 'Gloom Stalker', health: 36, speed: 58, damage: 9, radius: 5,
    sight: 160, attackRange: 14, attackDelay: 0.75, windup: 0.3,
    leap: { speed: 190, time: 0.4 }, fearsLight: true, nightOnly: true, xp: 2,
    eyeGlow: { colour: '#cf74ff', radius: 19 },
    drops: { fiber: 2 },
  },
};

/** How the spawn director scales the pressure across nights. */
export const SPAWNS = {
  ringMin: 150,
  ringMax: 230,
  cullDistance: 460,
  dayCapBase: 1,
  dayCapPerDay: 1,
  dayCapMax: 4,
  nightCapBase: 4,
  nightCapPerDay: 2.5,
  nightCapMax: 26,
  intervalDay: 9.5,
  intervalNightBase: 3.2,
};

/** Weather: how often it turns, and how hard it blows when it does. */
export const WEATHER = {
  clearSeconds: [55, 130],
  rainSeconds: [35, 80],
  fogSeconds: [40, 95],
  rainLightPenalty: 0.72,
};
