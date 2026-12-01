// A uniform grid over the island's resource nodes, so "what solid thing is at this
// point" costs nine cell lookups instead of a walk over three thousand nodes.
//
// Only boulders are solid. Play-testing with solid trunks as well snagged every mover
// in the thick woods — the player on the way to a tree, and the creatures pressed
// against trunks instead of closing in — which cost far more than it bought. A boulder
// is sparse enough to never trap anything and is the one thing you expect to stop you.

const CELL = 48;

/** How wide a thing is at the ground, in world pixels. 0 means you can walk through it. */
const SOLID_RADIUS = { tree: 0, rock: 6.5, bush: 0, fern: 0 };

export class NodeGrid {
  constructor(nodes) {
    this.cells = new Map();
    for (const n of nodes) {
      if (!SOLID_RADIUS[n.kind]) continue;
      const key = this.key(n.x, n.y);
      let bucket = this.cells.get(key);
      if (!bucket) this.cells.set(key, (bucket = []));
      bucket.push(n);
    }
  }

  key(x, y) {
    return (Math.floor(x / CELL) << 16) ^ (Math.floor(y / CELL) & 0xffff);
  }

  /**
   * True when a body of `radius` centred on (x, y) would overlap a standing trunk or
   * boulder. A felled node stops blocking the moment it is gone, so a cleared camp is
   * walkable without the grid having to be rebuilt.
   */
  blocks(x, y, radius) {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let gy = cy - 1; gy <= cy + 1; gy++) {
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        const bucket = this.cells.get((gx << 16) ^ (gy & 0xffff));
        if (!bucket) continue;
        for (const n of bucket) {
          if (!n.alive) continue;
          const r = SOLID_RADIUS[n.kind] + radius;
          const dx = n.x - x, dy = (n.y - 2) - y;
          if (dx * dx + dy * dy < r * r) return true;
        }
      }
    }
    return false;
  }
}
