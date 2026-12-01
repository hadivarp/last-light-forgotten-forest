// What the survivor is carrying: counted stacks, the hotbar, and the rules for
// eating, lighting and placing whatever is selected.

import { ITEMS } from './config.js';

export const HOTBAR = ['berry', 'cooked', 'torch', 'axe', 'campfire', 'shelter', 'totem'];

export class Inventory {
  constructor() {
    this.counts = { wood: 0, stone: 0, berry: 0, cooked: 0, fiber: 0, torch: 0, axe: 0, campfire: 0, shelter: 0, totem: 0 };
    this.slot = 0;
    this.lastGain = null;
    this.gainTimer = 0;
  }

  has(id, n = 1) { return (this.counts[id] ?? 0) >= n; }
  count(id) { return this.counts[id] ?? 0; }

  add(id, n = 1) {
    this.counts[id] = (this.counts[id] ?? 0) + n;
    this.lastGain = { id, n };
    this.gainTimer = 1.5;
  }

  take(id, n = 1) {
    if (!this.has(id, n)) return false;
    this.counts[id] -= n;
    return true;
  }

  /** True when every line of a recipe's cost is covered. */
  canAfford(cost) {
    return Object.entries(cost).every(([id, n]) => this.has(id, n));
  }

  pay(cost) {
    if (!this.canAfford(cost)) return false;
    for (const [id, n] of Object.entries(cost)) this.counts[id] -= n;
    return true;
  }

  get selectedId() { return HOTBAR[this.slot]; }
  get selected() { return ITEMS[this.selectedId]; }
  get selectedCount() { return this.count(this.selectedId); }

  /** True when the player is holding an axe, whichever slot is selected. */
  get hasAxe() { return this.has('axe'); }

  selectSlot(i) { if (i >= 0 && i < HOTBAR.length) this.slot = i; }

  cycle(delta) {
    this.slot = (this.slot + delta + HOTBAR.length) % HOTBAR.length;
  }

  update(dt) { if (this.gainTimer > 0) this.gainTimer -= dt; }

  /** Everything the player holds, for the death screen's tally. */
  totalGathered() {
    return this.count('wood') + this.count('stone') + this.count('berry') + this.count('fiber');
  }
}
