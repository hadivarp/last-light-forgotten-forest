// Gathering: finding the node under the player's reach, knocking it down a hit at a
// time, paying out what it holds, and letting the forest grow it back.

import { NODES } from './config.js';

/** The node nearest a point within `reach`, preferring whatever is closest. */
export function nodeInReach(nodes, x, y, reach) {
  let best = null, bestD = Infinity;
  for (const n of nodes) {
    if (!n.alive) continue;
    const d = Math.hypot(n.x - x, n.y - (y - (n.tall ? 8 : 2)));
    if (d < reach + n.radius && d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/**
 * Swings at a node once. Returns what was gained, or null when the node held on.
 * An axe takes two hits off at a time and doubles the yield.
 */
export function gather(node, inventory, player, particles, hasAxe, now) {
  const spec = NODES[node.kind];
  node.shake = 0.26;
  const bite = hasAxe && (node.kind === 'tree' || node.kind === 'rock') ? 2 : 1;
  node.hits -= bite;

  splinter(node, particles);

  if (node.hits > 0) return null;

  const gained = {};
  // An axe doubles what a tree or a boulder gives; it is no help picking berries or ferns.
  const multiplier = hasAxe && (node.kind === 'tree' || node.kind === 'rock') ? 2 : 1;
  for (const [id, n] of Object.entries(spec.yields)) {
    const amount = n * multiplier;
    inventory.add(id, amount);
    gained[id] = amount;
    player.gathered += amount;
  }
  node.alive = false;
  node.respawnAt = now + spec.respawn;
  bigSplinter(node, particles);
  return gained;
}

/** The small puff a hit makes, coloured for what is being hit. */
function splinter(node, particles) {
  if (node.kind === 'tree') particles.woodChips(node.x, node.y - 18);
  else if (node.kind === 'rock') particles.stoneGrit(node.x, node.y - 6);
  else if (node.kind === 'bush') particles.berryJuice(node.x, node.y - 6);
  else particles.fiberTuft(node.x, node.y - 4);
}

/** The bigger burst when a node finally gives. */
function bigSplinter(node, particles) {
  if (node.kind === 'tree') {
    particles.burst(node.x, node.y - 22, 18, ['#2a4433', '#3a6a44', '#8a5f36'], 58, { gravity: 46 });
  } else if (node.kind === 'rock') {
    particles.burst(node.x, node.y - 8, 14, ['#8d94a1', '#5d636e'], 56, { gravity: 80 });
  } else if (node.kind === 'bush') {
    particles.burst(node.x, node.y - 7, 12, ['#c9415a', '#ef6b80', '#2d4a32'], 44, { gravity: 50 });
  } else {
    particles.burst(node.x, node.y - 5, 10, ['#9db070', '#5e7a46'], 38, { gravity: 28 });
  }
}

/** Brings back every node whose respawn time has come, and settles the hit shake. */
export function updateNodes(nodes, dt, now) {
  for (const n of nodes) {
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt * 2.4);
    n.sway += dt * 0.6;
    if (!n.alive && now >= n.respawnAt) {
      n.alive = true;
      n.hits = NODES[n.kind].hits;
    }
  }
}

/** A line for the HUD saying what the node under the cursor is and what it gives. */
export function nodePrompt(node, hasAxe) {
  const names = { tree: 'Pine', rock: 'Boulder', bush: 'Berry bush', fern: 'Fern' };
  const gives = { tree: 'wood', rock: 'stone', bush: 'berries', fern: 'fiber' };
  const left = node.hits > 1 ? `  (${node.hits} left)` : '';
  return `E  Gather ${names[node.kind]} — ${gives[node.kind]}${left}${hasAxe && (node.kind === 'tree' || node.kind === 'rock') ? '  [axe]' : ''}`;
}
