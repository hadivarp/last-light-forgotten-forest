// What the player builds and what it does once it stands: a campfire that eats wood to
// hold back the dark, a lean-to to sleep off a night, and a totem the Hollows will not pass.

import { STRUCTURES } from './config.js';

let nextId = 1;

export function makeStructure(kind, x, y) {
  const spec = STRUCTURES[kind];
  return {
    id: nextId++,
    kind,
    x,
    y,
    radius: spec.radius,
    fuel: kind === 'campfire' ? spec.fuelStart : 0,
    fuelMax: spec.fuelMax ?? 0,
    flicker: Math.random() * Math.PI * 2,
    built: 0.0,
    health: 100,
  };
}

/** True while a campfire still has wood to burn. Other structures are always "on". */
export function isLit(s) {
  return s.kind === 'campfire' ? s.fuel > 0 : STRUCTURES[s.kind].light > 0;
}

/** How far this structure's light reaches now, weather and dying embers included. */
export function lightRadius(s, weatherPenalty) {
  const spec = STRUCTURES[s.kind];
  if (!isLit(s)) return 0;
  const fade = s.kind === 'campfire' ? Math.min(1, 0.45 + s.fuel / 12) : 1;
  return spec.light * fade * weatherPenalty;
}

/** Burns fuel, settles the build-in animation, and feeds the fire's ember particles. */
export function updateStructure(s, dt, particles) {
  const spec = STRUCTURES[s.kind];
  if (s.built < 1) s.built = Math.min(1, s.built + dt * 3.2);
  s.flicker += dt * (6 + Math.random() * 3);
  if (s.kind === 'campfire' && s.fuel > 0) {
    s.fuel = Math.max(0, s.fuel - spec.fuelPerSecond * dt);
    particles.fire(s.x, s.y - 6, Math.min(1, 0.4 + s.fuel / 14));
  }
}

/** Adds wood to a fire. Returns how many logs actually went in. */
export function feedFire(s, inventory, logs = 1) {
  if (s.kind !== 'campfire') return 0;
  const spec = STRUCTURES.campfire;
  let fed = 0;
  for (let i = 0; i < logs; i++) {
    if (s.fuel >= spec.fuelMax || !inventory.take('wood', 1)) break;
    s.fuel = Math.min(spec.fuelMax, s.fuel + 7);
    fed++;
  }
  return fed;
}

/**
 * Roasts berries on a lit fire. It costs fuel, which is wood, which is the same wood a
 * fire needs to keep burning: food and light are bought from the same pile.
 */
export function cookAtFire(s, inventory) {
  const spec = STRUCTURES.campfire;
  if (s.kind !== 'campfire' || s.fuel < spec.cookFuel) return 0;
  const batch = Math.min(spec.cookBerries, inventory.count('berry'));
  if (batch <= 0) return 0;
  inventory.take('berry', batch);
  inventory.add('cooked', batch);
  s.fuel = Math.max(0, s.fuel - spec.cookFuel);
  return batch;
}

/** The prompt a structure shows when the player is close enough to use it. */
export function promptFor(s, inventory, nearLitFire) {
  if (s.kind === 'campfire') {
    if (s.fuel <= 0) return inventory.has('wood') ? 'E  Light the fire (1 wood)' : 'E  Out of fuel — needs wood';
    const full = s.fuel >= STRUCTURES.campfire.fuelMax - 0.5;
    const canCook = inventory.has('berry') && s.fuel >= STRUCTURES.campfire.cookFuel;
    if (!full && inventory.has('wood')) return `E  Feed the fire (1 wood)${canCook ? '   ·   R  Roast berries' : ''}`;
    return canCook ? 'R  Roast berries (costs fuel)' : 'Campfire burning';
  }
  if (s.kind === 'shelter') {
    return nearLitFire ? 'E  Rest until dawn' : 'E  Needs a lit fire nearby';
  }
  if (s.kind === 'totem') return 'Ward Totem — Hollows keep away';
  return '';
}

/** The strongest ward covering a point, used by the creatures to decide where not to go. */
export function wardAt(structures, x, y) {
  let best = 0;
  for (const s of structures) {
    const spec = STRUCTURES[s.kind];
    if (!spec.repels || !isLit(s)) continue;
    const reach = spec.wardRadius ?? spec.light;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < reach) best = Math.max(best, spec.repels * (1 - d / reach));
  }
  return best;
}

/** The nearest lit campfire within `range` of a point, or null. */
export function nearestLitFire(structures, x, y, range) {
  let best = null, bestD = range;
  for (const s of structures) {
    if (s.kind !== 'campfire' || !isLit(s)) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}
