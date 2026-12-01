// Health, hunger and the Last Light meter: the three clocks running against the player
// and the way they feed each other.

import { ITEMS, PLAYER, SURVIVAL } from './config.js';

/**
 * Advances every meter for one frame.
 * `lit` is how much light falls on the player, 0 in open dark to 1 beside a fire.
 * Returns the events the rest of the game should react to (a sound, a flash, a death).
 */
export function tickSurvival(player, dt, lit, isNight, sheltered) {
  const events = [];

  // Hunger falls always, and faster while sprinting.
  const burn = player.sprinting ? SURVIVAL.sprintHungerPerSecond : SURVIVAL.hungerPerSecond;
  player.hunger = Math.max(0, player.hunger - burn * dt);

  // The Last Light meter. In the dark it drains; in light it comes back quickly.
  const darkness = isNight ? 1 - lit : 0;
  if (darkness > 0.05 && !sheltered) {
    player.light = Math.max(0, player.light - SURVIVAL.lightDrainPerSecond * darkness * dt);
  } else {
    const before = player.light;
    player.light = Math.min(PLAYER.maxLight, player.light + SURVIVAL.lightRecoverPerSecond * dt);
    if (before < 25 && player.light >= 25) events.push('light-safe');
  }

  // An empty meter bites. Starving and standing in the dark both cost health.
  let damage = 0;
  if (player.hunger <= 0) damage += SURVIVAL.starveDamagePerSecond;
  if (player.light <= 0) damage += SURVIVAL.darkDamagePerSecond;
  if (damage > 0) {
    player.health -= damage * dt;
    if (player.hurtFlash < 0.25) player.hurtFlash = 0.25;
  } else if (player.hunger > SURVIVAL.healHungerFloor && player.health < PLAYER.maxHealth) {
    // Well fed and safe, wounds close slowly.
    player.health = Math.min(PLAYER.maxHealth, player.health + SURVIVAL.healPerSecondFed * dt);
  }

  if (player.health <= 0 && player.alive) {
    player.health = 0;
    player.alive = false;
    events.push('death');
  }
  return events;
}

/**
 * Eats one of whatever food is held. Returns false when there is none or the player is
 * already full. Roast berries feed more than twice what the raw ones do, which is the
 * whole reason a fire is worth keeping fed past nightfall.
 */
export function eat(player, inventory, id = 'berry') {
  const food = ITEMS[id];
  if (!food || food.kind !== 'food') return false;
  if (player.hunger >= PLAYER.maxHunger - 0.5) return false;
  if (!inventory.take(id, 1)) return false;
  player.hunger = Math.min(PLAYER.maxHunger, player.hunger + food.feeds);
  player.health = Math.min(PLAYER.maxHealth, player.health + food.heals);
  return true;
}

/** Applies a hit, honouring the mercy window after the last one. */
export function damagePlayer(player, amount) {
  if (player.invuln > 0 || !player.alive) return false;
  player.health -= amount;
  player.invuln = PLAYER.invulnTime;
  player.hurtFlash = 1;
  if (player.health <= 0) {
    player.health = 0;
    player.alive = false;
  }
  return true;
}

/** A night spent in a lean-to: time passes, hunger is spent, and the light comes back. */
export function restInShelter(player) {
  player.hunger = Math.max(0, player.hunger - 22);
  player.light = PLAYER.maxLight;
  player.health = Math.min(PLAYER.maxHealth, player.health + 18);
}

/** Which meter is in the worst trouble, for the HUD's warning line. */
export function worstWarning(player, isNight) {
  if (player.health < 25) return { text: 'Badly hurt', tone: 'bad' };
  if (player.hunger < 15) return { text: 'Starving — eat something', tone: 'bad' };
  if (player.light < 25 && isNight) return { text: 'The dark is taking you — find light', tone: 'bad' };
  if (player.hunger < 35) return { text: 'Hungry', tone: 'warn' };
  if (player.light < 55 && isNight) return { text: 'Light fading', tone: 'warn' };
  return null;
}
