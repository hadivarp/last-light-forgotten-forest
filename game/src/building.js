// Placing a structure in the world: a ghost that follows the cursor, turns red where it
// cannot go, and snaps to the tile grid so a camp comes out tidy.

import { ITEMS, STRUCTURES, TILE } from './config.js';
import { isBlocking } from './worldgen.js';
import { makeStructure } from './structures.js';

const PLACE_RANGE = 58;

export class Builder {
  constructor() {
    this.active = false;
    this.itemId = null;
    this.ghost = { x: 0, y: 0, valid: false, reason: '' };
  }

  /** Turns build mode on for the held item, if it is something that can be placed. */
  begin(itemId) {
    const item = ITEMS[itemId];
    if (!item || item.kind !== 'build') return false;
    this.active = true;
    this.itemId = itemId;
    return true;
  }

  cancel() { this.active = false; this.itemId = null; }

  /** Snaps the ghost to the cursor's tile and works out whether it may be built there. */
  update(world, cursor) {
    if (!this.active) return;
    const item = ITEMS[this.itemId];
    const x = Math.floor(cursor.x / TILE) * TILE + TILE / 2;
    const y = Math.floor(cursor.y / TILE) * TILE + TILE / 2;
    this.ghost.x = x;
    this.ghost.y = y;
    this.ghost.kind = item.place;

    const { player, terrain, structures, nodes } = world;
    const spec = STRUCTURES[item.place];
    let reason = '';

    if (!world.inventory.has(this.itemId)) reason = 'None left';
    else if (Math.hypot(x - player.x, y - player.y) > PLACE_RANGE) reason = 'Too far away';
    else if (isBlocking(terrain, Math.floor(x / TILE), Math.floor(y / TILE))) reason = 'Not on water';
    else if (structures.some((s) => Math.hypot(s.x - x, s.y - y) < s.radius + spec.radius + 4)) reason = 'Too close to a build';
    else if (nodes.some((n) => n.alive && Math.hypot(n.x - x, n.y - y) < n.radius + spec.radius)) reason = 'Clear the ground first';

    this.ghost.valid = reason === '';
    this.ghost.reason = reason;
  }

  /**
   * Builds at the ghost. Returns the new structure, or null when the spot was no good,
   * so the caller can play the right sound.
   */
  place(world) {
    if (!this.active || !this.ghost.valid) return null;
    const item = ITEMS[this.itemId];
    if (!world.inventory.take(this.itemId, 1)) return null;
    const s = makeStructure(item.place, this.ghost.x, this.ghost.y);
    world.structures.push(s);
    if (!world.inventory.has(this.itemId)) this.cancel();
    return s;
  }
}
