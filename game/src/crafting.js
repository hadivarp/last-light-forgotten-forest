// The crafting book: what can be made from what is carried, and the state of the panel
// that shows it.

import { RECIPES } from './config.js';

export class Crafting {
  constructor() {
    this.open = false;
    this.cursor = 0;
    this.flash = 0;
    this.flashId = null;
  }

  toggle() { this.open = !this.open; }

  move(delta) {
    this.cursor = (this.cursor + delta + RECIPES.length) % RECIPES.length;
  }

  get current() { return RECIPES[this.cursor]; }

  /** Recipes in book order, each tagged with whether it can be made right now. */
  list(inventory) {
    return RECIPES.map((r, i) => ({
      ...r,
      index: i,
      affordable: inventory.canAfford(r.cost),
      selected: i === this.cursor,
      held: inventory.count(Object.keys(r.out)[0]),
    }));
  }

  /**
   * Spends the cost and hands over the output. Returns the recipe when it worked, so the
   * caller can play a sound and float a message, or null when the cost was short.
   */
  craft(inventory, recipe = this.current) {
    if (!inventory.canAfford(recipe.cost)) return null;
    inventory.pay(recipe.cost);
    for (const [id, n] of Object.entries(recipe.out)) inventory.add(id, n);
    this.flash = 0.5;
    this.flashId = recipe.id;
    return recipe;
  }

  update(dt) { if (this.flash > 0) this.flash -= dt; }
}
