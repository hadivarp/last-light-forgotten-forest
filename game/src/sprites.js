// Every pixel in LAST LIGHT is drawn here, in code, at world resolution and baked once
// into offscreen canvases. Nothing is loaded from a file: the art is the program.

import { PALETTE } from './palette.js';
import { hash3, makeRng } from './rng.js';

/** A small offscreen canvas with a 2D context, used for every baked sprite. */
export function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx, w, h };
}

const px = (ctx, c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w, h); };

/**
 * Traces a one-pixel dark edge around everything already drawn on a surface. This is
 * what lets a creature or a tree keep its shape against a busy forest floor, and what
 * keeps a silhouette readable once the night has taken most of its colour.
 */
function outline(s, colour = 'rgba(6,10,14,0.85)') {
  const { ctx, w, h } = s;
  const src = ctx.getImageData(0, 0, w, h);
  const a = src.data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] > 24;
  ctx.fillStyle = colour;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) ctx.fillRect(x, y, 1, 1);
    }
  }
  return s;
}

/** A flat elliptical shadow, so nothing in the world looks like it is floating. */
function groundShadow(ctx, cx, cy, rx, ry, alpha = 0.3) {
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * A soft radial blob of pixels around a centre, the shape every canopy, boulder and
 * bush is built from. `wobble` warps the radius so no two come out the same.
 */
function blob(ctx, cx, cy, rx, ry, colour, seedFn, wobble = 0.3) {
  for (let y = -ry - 1; y <= ry + 1; y++) {
    for (let x = -rx - 1; x <= rx + 1; x++) {
      const n = seedFn(x, y);
      const r = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (r <= 1 - wobble * 0.5 + n * wobble) px(ctx, colour, cx + x, cy + y);
    }
  }
}

/**
 * A black pine: a bare trunk under four jagged tiers that narrow toward the crown. The
 * ragged outline is what gives the Forgotten Forest its skyline, so each tier's edge is
 * cut by noise rather than drawn as a clean triangle.
 */
function bakePine(variant, seed) {
  const s = surface(38, 56);
  const { ctx } = s;
  const rng = makeRng(seed + variant * 7717);
  const tall = variant === 0 ? 1.1 : variant === 1 ? 0.92 : 1;
  const cx = 19;

  groundShadow(ctx, cx, 52, 11, 3.5, 0.34);

  for (let y = 0; y < 13; y++) {
    px(ctx, PALETTE.trunk[1], cx - 2, 40 + y, 4, 1);
    px(ctx, PALETTE.trunk[2], cx - 2, 40 + y, 1, 1);
    px(ctx, PALETTE.trunk[0], cx + 1, 40 + y, 1, 1);
  }

  const tiers = [
    { y: 44, half: 15, h: 11 },
    { y: 34, half: 13, h: 10 },
    { y: 25, half: 10, h: 9 },
    { y: 16, half: 7, h: 9 },
  ];
  tiers.forEach((t, i) => {
    const baseY = Math.round(t.y * tall - (tall - 1) * 10);
    const deep = PALETTE.canopyDeep[(variant + i) % 3];
    const mid = PALETTE.canopyMid[(variant + i) % 3];
    const lit = PALETTE.canopyLit[(variant + i) % 3];
    for (let row = 0; row < t.h; row++) {
      const k = row / t.h;
      let half = Math.round(t.half * (0.28 + k * 0.72));
      half += rng() < 0.42 ? 1 : 0; // ragged edge
      const y = baseY - t.h + row;
      px(ctx, deep, cx - half, y, half * 2, 1);
      if (row > 1) px(ctx, mid, cx - half + 1, y, half * 2 - 2, 1);
      if (row > 2 && row < t.h - 1) px(ctx, lit, cx - half + 2, y, Math.max(1, half - 1), 1);
    }
    // Drooping needle tips at each tier's corners.
    const baseRow = baseY - 1;
    px(ctx, deep, cx - t.half - 1, baseRow, 2, 2);
    px(ctx, deep, cx + t.half - 1, baseRow, 2, 2);
  });

  outline(s);
  return s.canvas;
}

/** A broadleaf: a round, lighter crown that breaks up a wood of nothing but pines. */
function bakeBroadleaf(variant, seed) {
  const s = surface(38, 56);
  const { ctx } = s;
  const rng = makeRng(seed + variant * 3313);
  const noise = (x, y) => hash3(x + variant * 31, y, seed + 1);
  const cx = 19, cy = 24;
  const lean = variant === 1 ? 1 : -1;

  groundShadow(ctx, cx, 52, 12, 4, 0.34);

  for (let y = 0; y < 20; y++) {
    const w = 5 - Math.floor(y / 9);
    const x = cx + Math.round((lean * y) / 11) - Math.floor(w / 2);
    px(ctx, PALETTE.trunk[1], x, 33 + y, w, 1);
    px(ctx, PALETTE.trunk[2], x, 33 + y, 1, 1);
  }
  // Two branches, so the crown looks held up rather than balanced on a pole.
  px(ctx, PALETTE.trunk[1], cx - 6, 32, 6, 2);
  px(ctx, PALETTE.trunk[1], cx + 2, 30, 6, 2);

  blob(ctx, cx + lean, cy, 16, 12, PALETTE.canopyDeep[variant % 3], noise, 0.42);
  blob(ctx, cx + lean - 1, cy - 3, 13, 9, PALETTE.canopyMid[variant % 3], (x, y) => noise(x + 50, y), 0.44);
  blob(ctx, cx - 5, cy - 6, 7, 5, PALETTE.canopyLit[variant % 3], (x, y) => noise(x + 90, y + 20), 0.46);
  for (let i = 0; i < 20; i++) {
    const a = rng() * Math.PI * 2, d = 9 + rng() * 8;
    px(ctx, PALETTE.canopyDeep[0], cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8);
  }
  outline(s);
  return s.canvas;
}

/** Variants 0 and 1 are pines, variant 2 a broadleaf. */
export function bakeTree(variant, seed) {
  return variant === 2 ? bakeBroadleaf(variant, seed) : bakePine(variant, seed);
}

/** A stump left where a tree was felled, so a cleared wood still reads as worked. */
export function bakeStump() {
  const s = surface(38, 56);
  const { ctx } = s;
  groundShadow(ctx, 19, 52, 9, 3, 0.3);
  px(ctx, PALETTE.trunk[1], 14, 44, 10, 8);
  px(ctx, PALETTE.trunk[2], 14, 44, 2, 8);
  px(ctx, '#4a3b28', 15, 42, 8, 3);
  px(ctx, '#5d4a33', 16, 43, 6, 1);
  px(ctx, '#6d5940', 17, 43, 2, 1);
  outline(s);
  return s.canvas;
}

/** Boulders: stacked blobs with a lit crown, a dark base and a patch of lichen. */
export function bakeRock(variant, seed) {
  const s = surface(28, 28);
  const { ctx } = s;
  const noise = (x, y) => hash3(x + variant * 17, y + 3, seed + 2);
  const w = 10 - variant, h = 7 - (variant % 2);
  blob(ctx, 14, 18, w + 1, h + 1, PALETTE.rockLow, noise, 0.3);
  blob(ctx, 14, 17, w, h, PALETTE.rockMid, (x, y) => noise(x + 30, y), 0.32);
  blob(ctx, 12, 14, w - 4, h - 3, PALETTE.rockHigh, (x, y) => noise(x + 70, y + 9), 0.36);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.7 + variant;
    px(ctx, PALETTE.rockLichen, 14 + Math.cos(a) * (w - 3), 18 + Math.sin(a) * (h - 2), 2, 1);
  }
  px(ctx, '#20262c', 14 - w, 24, w * 2, 2);
  outline(s);
  return s.canvas;
}

/** A berry bush: dark leaf mass with bright fruit, or bare twigs once it is picked. */
export function bakeBush(variant, seed, picked) {
  const s = surface(22, 20);
  const { ctx } = s;
  const noise = (x, y) => hash3(x + variant * 13, y, seed + 3);
  blob(ctx, 11, 12, 8, 6, '#1d2f22', noise, 0.3);
  blob(ctx, 11, 11, 7, 5, PALETTE.leafBush, (x, y) => noise(x + 20, y), 0.34);
  blob(ctx, 9, 9, 4, 3, '#3d6141', (x, y) => noise(x + 60, y + 11), 0.4);
  if (!picked) {
    const rng = makeRng(seed + variant * 991);
    for (let i = 0; i < 7; i++) {
      const bx = 5 + rng.int(13), by = 7 + rng.int(8);
      px(ctx, PALETTE.berry, bx, by, 2, 2);
      px(ctx, PALETTE.berryLit, bx, by, 1, 1);
    }
  }
  px(ctx, '#19241b', 4, 18, 14, 1);
  outline(s);
  return s.canvas;
}

/** A fern: a fan of fronds, the only node that reads as soft. */
export function bakeFern(variant, seed) {
  const s = surface(20, 18);
  const { ctx } = s;
  const rng = makeRng(seed + variant * 331);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.34 + rng.range(-0.08, 0.08);
    const len = 8 + rng.int(4);
    for (let t = 0; t < len; t++) {
      const x = 10 + Math.cos(a) * t, y = 16 + Math.sin(a) * t;
      px(ctx, t > len - 4 ? PALETTE.fernLit : PALETTE.fern, x, y);
      if (t % 2 === 0 && t > 2) {
        px(ctx, PALETTE.fern, x + Math.cos(a + 1.4) * 2, y + Math.sin(a + 1.4) * 2);
        px(ctx, PALETTE.fern, x + Math.cos(a - 1.4) * 2, y + Math.sin(a - 1.4) * 2);
      }
    }
  }
  px(ctx, '#2b3d28', 9, 16, 3, 2);
  outline(s);
  return s.canvas;
}

/**
 * The survivor: a hooded figure in a teal cloak, baked per facing and walk frame so the
 * silhouette stays crisp instead of being redrawn with transforms each frame.
 */
export function bakePlayer(dir, frame, carryingLight) {
  const s = surface(20, 28);
  const { ctx } = s;
  const bob = frame === 1 ? -1 : frame === 3 ? -1 : 0;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const top = 5 + bob;
  const cx = 10;

  groundShadow(ctx, cx, 25, 6, 2.2, 0.36);

  // legs
  px(ctx, PALETTE.bootA, cx - 4 - stride, 20, 3, 5);
  px(ctx, PALETTE.bootA, cx + 1 + stride, 20, 3, 5);
  px(ctx, '#2a211a', cx - 4 - stride, 24, 3, 1);
  px(ctx, '#2a211a', cx + 1 + stride, 24, 3, 1);

  // cloak: a dark shell with a lit face, and a lantern-teal hem that catches the eye
  px(ctx, PALETTE.cloakB, cx - 5, top + 4, 10, 13);
  px(ctx, PALETTE.cloakA, cx - 4, top + 4, 8, 11);
  px(ctx, PALETTE.cloakLit, cx - 4, top + 5, 3, 9);
  px(ctx, PALETTE.cloakTrim, cx - 4, top + 15, 8, 2);
  px(ctx, PALETTE.cloakB, cx - 6, top + 6, 1, 8);
  px(ctx, PALETTE.cloakB, cx + 5, top + 6, 1, 8);

  // hood
  px(ctx, PALETTE.cloakB, cx - 5, top - 1, 10, 8);
  px(ctx, PALETTE.cloakA, cx - 4, top - 1, 8, 5);
  px(ctx, PALETTE.cloakLit, cx - 4, top - 1, 5, 2);
  px(ctx, PALETTE.cloakTrim, cx - 5, top + 6, 10, 2);

  if (dir === 'down') {
    px(ctx, '#1b2730', cx - 4, top + 3, 8, 4);
    px(ctx, PALETTE.skinB, cx - 3, top + 3, 6, 4);
    px(ctx, PALETTE.skinA, cx - 2, top + 3, 4, 2);
    px(ctx, '#141d26', cx - 2, top + 4, 1, 2);
    px(ctx, '#141d26', cx + 1, top + 4, 1, 2);
  } else if (dir === 'up') {
    px(ctx, PALETTE.cloakB, cx - 4, top + 3, 8, 4);
    px(ctx, '#2b4654', cx - 3, top + 4, 6, 2);
  } else {
    const flip = dir === 'left';
    px(ctx, '#1b2730', flip ? cx - 5 : cx - 1, top + 3, 6, 4);
    px(ctx, PALETTE.skinB, flip ? cx - 5 : cx, top + 3, 5, 4);
    px(ctx, PALETTE.skinA, flip ? cx - 5 : cx + 1, top + 3, 3, 2);
    px(ctx, '#141d26', flip ? cx - 4 : cx + 2, top + 4, 1, 2);
  }

  // arm, and the torch it holds when one is lit
  const ax = dir === 'left' ? cx - 8 : cx + 5;
  px(ctx, PALETTE.cloakB, ax, top + 7, 3, 6);
  px(ctx, PALETTE.skinB, ax, top + 12, 3, 2);

  outline(s);

  if (carryingLight) {
    const tx = dir === 'left' ? cx - 8 : cx + 5;
    px(ctx, '#5a3f24', tx, top + 1, 3, 9);
    px(ctx, '#7a5831', tx, top + 1, 1, 9);
    px(ctx, PALETTE.fireLow, tx - 2, top - 5, 7, 6);
    px(ctx, PALETTE.fireMid, tx - 1, top - 7, 5, 6);
    px(ctx, PALETTE.fireCore, tx, top - 6, 3, 5);
    px(ctx, '#ffffff', tx + 1, top - 4, 1, 2);
  }
  return s.canvas;
}

/** Hollow: a tall husk of folded shadow with two cold eyes and no face at all. */
export function bakeHollow(frame) {
  const s = surface(18, 24);
  const { ctx } = s;
  const sway = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  px(ctx, 'rgba(0,0,0,0.34)', 4, 21, 10, 2);
  for (let y = 0; y < 18; y++) {
    const w = 8 - Math.floor(Math.abs(y - 9) / 4);
    const x = 9 - Math.floor(w / 2) + Math.round((sway * (18 - y)) / 14);
    px(ctx, PALETTE.hollowBody, x, 3 + y, w, 1);
    px(ctx, PALETTE.hollowEdge, x, 3 + y, 1, 1);
  }
  for (let i = 0; i < 5; i++) px(ctx, PALETTE.hollowEdge, 4 + i * 2 + sway, 20 - (i % 2), 1, 2);
  px(ctx, PALETTE.hollowBody, 6 + sway, 1, 6, 5);
  px(ctx, PALETTE.hollowEye, 7 + sway, 3, 2, 2);
  px(ctx, PALETTE.hollowEye, 10 + sway, 3, 2, 2);
  px(ctx, '#e4fff6', 7 + sway, 3, 1, 1);
  px(ctx, '#e4fff6', 10 + sway, 3, 1, 1);
  outline(s);
  return s.canvas;
}

/**
 * Bramblehog: a low, heavy forager with a humped back of pale quills and a blunt snout.
 * Broad and earthbound where the Hollow is tall and thin, so the two never read alike.
 */
export function bakeBramblehog(frame) {
  const s = surface(28, 22);
  const { ctx } = s;
  const bob = frame === 1 ? -1 : frame === 3 ? 1 : 0;
  const y0 = 10 + bob;

  groundShadow(ctx, 14, 19, 10, 2.6, 0.34);

  // legs first, so the body sits over them
  for (const lx of [6, 11, 16, 20]) {
    px(ctx, '#33251b', lx, y0 + 4, 2, 5);
    px(ctx, '#241a12', lx, y0 + 8, 2, 1);
  }

  // humped body
  blob(ctx, 13, y0 + 1, 10, 5, PALETTE.hogBody, (x, y) => hash3(x, y, 77), 0.22);
  blob(ctx, 12, y0, 8, 3, '#5c4132', (x, y) => hash3(x, y, 91), 0.3);

  // quills: a dense arch following the hump, longest over the shoulders
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const bx = 5 + i * 1.5;
    const arch = Math.sin(t * Math.PI);
    const len = 3 + arch * 4;
    const top = y0 - 2 - arch * 4;
    px(ctx, PALETTE.hogBristle, bx, top, 1, len);
    px(ctx, '#e0c08a', bx, top, 1, 2);
  }

  // snout and eye
  px(ctx, PALETTE.hogBody, 21, y0 + 1, 6, 5);
  px(ctx, '#5c4132', 22, y0 + 1, 5, 2);
  px(ctx, '#2a1d15', 25, y0 + 4, 3, 2);
  px(ctx, PALETTE.hogEye, 22, y0 + 3, 2, 2);
  px(ctx, '#ffd0a8', 22, y0 + 3, 1, 1);

  outline(s);
  return s.canvas;
}

/**
 * Gloom Stalker: a small violet-eyed body slung under four long angled legs that rise
 * well above it. The legs are the silhouette, which is what makes it read as fast and
 * keeps it from being mistaken for the Hollow or the Bramblehog at a glance.
 */
export function bakeStalker(frame) {
  const s = surface(28, 26);
  const { ctx } = s;
  const crouch = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const cx = 14, bodyY = 15 + crouch;

  groundShadow(ctx, cx, 23, 9, 2.4, 0.32);

  // Four legs, each a knee above the body and a shin back down to the ground.
  const legs = [[-9, -1], [-5, 1], [5, 1], [9, -1]];
  legs.forEach(([off, phase], i) => {
    const lift = (i % 2 === 0 ? crouch : -crouch) * phase;
    const kneeX = cx + off;
    const kneeY = bodyY - 8 + lift;
    const footX = cx + off * 1.5;
    // thigh: body out and up to the knee
    for (let t = 0; t < 7; t++) {
      px(ctx, PALETTE.stalkerLimb, cx + (off * t) / 7, bodyY - (8 * t) / 7 + lift, 2, 1);
    }
    // shin: knee down to the foot
    for (let t = 0; t < 10; t++) {
      px(ctx, PALETTE.stalkerLimb, kneeX + ((footX - kneeX) * t) / 10, kneeY + (10 * t) / 10, 1, 2);
    }
    px(ctx, '#6b45a0', kneeX - 1, kneeY - 1, 3, 2);
    px(ctx, '#1a0f26', footX - 1, 22, 2, 2);
  });

  // The slung body, low and narrow.
  blob(ctx, cx, bodyY, 7, 4, PALETTE.stalkerBody, (x, y) => hash3(x, y, 131), 0.24);
  blob(ctx, cx, bodyY - 1, 5, 2, '#3d2359', (x, y) => hash3(x, y, 149), 0.3);

  // The eye band: four small eyes in a row, the mark of the species.
  px(ctx, '#140b1d', cx - 5, bodyY - 2, 10, 3);
  px(ctx, PALETTE.stalkerEye, cx - 4, bodyY - 1, 2, 2);
  px(ctx, PALETTE.stalkerEye, cx - 1, bodyY - 1, 2, 2);
  px(ctx, PALETTE.stalkerEye, cx + 2, bodyY - 1, 2, 2);
  px(ctx, '#f0c4ff', cx - 4, bodyY - 1, 1, 1);
  px(ctx, '#f0c4ff', cx + 2, bodyY - 1, 1, 1);

  outline(s);
  return s.canvas;
}

/** A built campfire: ring of stones, crossed logs, and flame drawn fresh each frame. */
export function bakeCampfireBase() {
  const s = surface(26, 20);
  const { ctx } = s;
  px(ctx, 'rgba(0,0,0,0.3)', 4, 15, 18, 3);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const x = 13 + Math.cos(a) * 9, y = 14 + Math.sin(a) * 4.5;
    px(ctx, PALETTE.rockMid, x - 1, y - 1, 3, 3);
    px(ctx, PALETTE.rockHigh, x - 1, y - 1, 2, 1);
  }
  px(ctx, '#3b2b1c', 7, 11, 12, 2);
  px(ctx, '#4a3724', 9, 9, 9, 2);
  px(ctx, '#2c2015', 11, 12, 6, 2);
  outline(s);
  return s.canvas;
}

/**
 * The lean-to: a thatch roof sloping back from two front poles, with a dry dark mouth
 * and a bedroll inside. Seen from the game's high angle, so the roof is most of it.
 */
export function bakeShelter() {
  const s = surface(44, 40);
  const { ctx } = s;
  groundShadow(ctx, 22, 35, 18, 4, 0.34);

  // The dark space under the roof, drawn first so the roof overhangs it.
  px(ctx, '#0e1613', 8, 18, 28, 15);
  px(ctx, '#18241d', 9, 19, 26, 13);
  // bedroll
  px(ctx, '#5a4733', 13, 26, 18, 6);
  px(ctx, '#6e5940', 13, 26, 18, 2);
  px(ctx, '#8d7a5c', 14, 27, 5, 2);
  px(ctx, '#2f4a3a', 21, 27, 9, 3);

  // Front poles, lashed with fiber.
  px(ctx, '#7a6446', 6, 16, 3, 18);
  px(ctx, '#5d4a33', 6, 16, 1, 18);
  px(ctx, '#7a6446', 35, 16, 3, 18);
  px(ctx, '#5d4a33', 35, 16, 1, 18);
  px(ctx, '#b4a06a', 6, 21, 3, 1);
  px(ctx, '#b4a06a', 35, 21, 3, 1);

  // Thatch roof: overlapping rows of leaf bundles, lighter toward the ridge.
  for (let row = 0; row < 5; row++) {
    const y = 4 + row * 3;
    const inset = 4 - row;
    const dark = row < 2 ? '#2b4733' : '#223c2b';
    const lit = row < 2 ? '#4e7a56' : '#3c6244';
    for (let i = 0; i < 18; i++) {
      const x = 3 + inset + i * 2.1;
      if (x > 41 - inset) break;
      px(ctx, i % 2 ? dark : '#355a3d', x, y, 3, 4);
      px(ctx, lit, x, y, 2, 1);
    }
  }
  // The ridge pole along the top.
  px(ctx, '#7a6446', 5, 3, 34, 2);
  px(ctx, '#9b8358', 5, 3, 34, 1);

  outline(s);
  return s.canvas;
}

/** The ward totem: a stacked cairn with a carved sigil that holds a steady green light. */
export function bakeTotem() {
  const s = surface(22, 34);
  const { ctx } = s;
  px(ctx, 'rgba(0,0,0,0.32)', 4, 29, 14, 3);
  const widths = [11, 9, 10, 8, 7];
  let y = 28;
  for (const w of widths) {
    const x = 11 - Math.floor(w / 2);
    px(ctx, PALETTE.rockLow, x, y - 5, w, 6);
    px(ctx, PALETTE.rockMid, x, y - 5, w, 4);
    px(ctx, PALETTE.rockHigh, x + 1, y - 5, w - 3, 1);
    y -= 6;
  }
  px(ctx, '#2a3f3a', 8, 9, 6, 7);
  px(ctx, PALETTE.light[2], 9, 11, 4, 1);
  px(ctx, PALETTE.light[2], 10, 10, 2, 4);
  px(ctx, '#d8fff2', 10, 11, 2, 1);
  outline(s);
  return s.canvas;
}

/** A dropped item on the ground: a small tinted lozenge with a highlight. */
export function bakeDrop(tint) {
  const s = surface(10, 10);
  const { ctx } = s;
  px(ctx, 'rgba(0,0,0,0.3)', 2, 7, 6, 2);
  px(ctx, tint, 2, 2, 6, 5);
  px(ctx, 'rgba(255,255,255,0.45)', 3, 2, 3, 1);
  px(ctx, 'rgba(0,0,0,0.3)', 2, 6, 6, 1);
  return s.canvas;
}

/** The icon an item shows in the hotbar and the crafting book, drawn at 16x16. */
export function bakeItemIcon(id) {
  const s = surface(16, 16);
  const { ctx } = s;
  if (id === 'wood') {
    px(ctx, '#6b4a2a', 2, 6, 12, 5);
    px(ctx, '#8a5f36', 2, 6, 12, 2);
    px(ctx, '#4a3320', 2, 10, 12, 1);
    px(ctx, '#c49a62', 12, 6, 2, 5);
  } else if (id === 'stone') {
    blob(ctx, 8, 9, 6, 4, PALETTE.rockMid, (x, y) => hash3(x, y, 5), 0.3);
    blob(ctx, 7, 7, 4, 2, PALETTE.rockHigh, (x, y) => hash3(x, y, 9), 0.3);
    px(ctx, PALETTE.rockLow, 3, 12, 10, 1);
  } else if (id === 'berry') {
    px(ctx, '#2d4a32', 6, 2, 4, 3);
    for (const [bx, by] of [[4, 6], [9, 6], [6, 10]]) {
      px(ctx, PALETTE.berry, bx, by, 4, 4);
      px(ctx, PALETTE.berryLit, bx, by, 2, 2);
    }
  } else if (id === 'cooked') {
    px(ctx, '#6b4a2a', 3, 11, 10, 2);
    px(ctx, '#8a5f36', 3, 11, 10, 1);
    for (const [bx, by] of [[3, 5], [8, 4], [5, 8]]) {
      px(ctx, '#b4532f', bx, by, 5, 5);
      px(ctx, '#e8903c', bx, by, 3, 3);
      px(ctx, '#ffd08a', bx + 1, by + 1, 1, 1);
    }
  } else if (id === 'fiber') {
    for (let i = 0; i < 5; i++) px(ctx, i % 2 ? PALETTE.fern : PALETTE.fernLit, 3 + i * 2, 3 + (i % 2), 1, 10);
    px(ctx, '#c9b06a', 3, 8, 11, 2);
  } else if (id === 'torch') {
    px(ctx, '#6b4a2a', 7, 7, 3, 8);
    px(ctx, PALETTE.fireLow, 5, 2, 7, 6);
    px(ctx, PALETTE.fireMid, 6, 1, 5, 6);
    px(ctx, PALETTE.fireCore, 7, 2, 3, 4);
  } else if (id === 'axe') {
    px(ctx, '#6b4a2a', 7, 4, 2, 11);
    px(ctx, PALETTE.rockHigh, 3, 2, 7, 5);
    px(ctx, PALETTE.rockMid, 3, 5, 7, 2);
    px(ctx, '#c9b06a', 6, 7, 4, 1);
  } else if (id === 'campfire') {
    px(ctx, PALETTE.rockMid, 2, 11, 12, 3);
    px(ctx, '#4a3724', 4, 9, 8, 2);
    px(ctx, PALETTE.fireLow, 5, 3, 6, 7);
    px(ctx, PALETTE.fireMid, 6, 2, 4, 6);
    px(ctx, PALETTE.fireCore, 7, 4, 2, 3);
  } else if (id === 'shelter') {
    px(ctx, '#9b8358', 1, 2, 14, 2);
    px(ctx, '#4e7a56', 2, 4, 12, 3);
    px(ctx, '#355a3d', 2, 6, 12, 2);
    px(ctx, '#8a7350', 2, 8, 2, 7);
    px(ctx, '#8a7350', 12, 8, 2, 7);
    px(ctx, '#18241d', 4, 8, 8, 7);
    px(ctx, '#6e5940', 5, 12, 6, 3);
  } else if (id === 'totem') {
    px(ctx, PALETTE.rockMid, 4, 10, 8, 4);
    px(ctx, PALETTE.rockLow, 5, 6, 6, 4);
    px(ctx, PALETTE.rockMid, 5, 2, 6, 4);
    px(ctx, PALETTE.light[2], 7, 3, 2, 3);
    px(ctx, PALETTE.light[2], 6, 4, 4, 1);
  }
  return s.canvas;
}

/** Builds every baked canvas once at boot and hands them out by name. */
export function bakeAtlas(seed) {
  const atlas = {
    tree: [0, 1, 2].map((v) => bakeTree(v, seed)),
    stump: bakeStump(),
    rock: [0, 1, 2].map((v) => bakeRock(v, seed)),
    bush: [0, 1, 2].map((v) => bakeBush(v, seed, false)),
    bushPicked: [0, 1, 2].map((v) => bakeBush(v, seed, true)),
    fern: [0, 1, 2].map((v) => bakeFern(v, seed)),
    campfire: bakeCampfireBase(),
    shelter: bakeShelter(),
    totem: bakeTotem(),
    player: {},
    hollow: [0, 1, 2, 3].map(bakeHollow),
    bramblehog: [0, 1, 2, 3].map(bakeBramblehog),
    stalker: [0, 1, 2, 3].map(bakeStalker),
    drops: {},
    icons: {},
  };
  for (const dir of ['down', 'up', 'left', 'right']) {
    atlas.player[dir] = { plain: [], lit: [] };
    for (let f = 0; f < 4; f++) {
      atlas.player[dir].plain.push(bakePlayer(dir, f, false));
      atlas.player[dir].lit.push(bakePlayer(dir, f, true));
    }
  }
  for (const [id, item] of Object.entries(PALETTE_ITEM_TINTS)) atlas.drops[id] = bakeDrop(item);
  for (const id of ['wood', 'stone', 'berry', 'cooked', 'fiber', 'torch', 'axe', 'campfire', 'shelter', 'totem']) {
    atlas.icons[id] = bakeItemIcon(id);
  }
  return atlas;
}

const PALETTE_ITEM_TINTS = {
  wood: '#8a5a32', stone: '#8d94a1', berry: '#d94f67', cooked: '#e8903c', fiber: '#9db070',
  torch: '#ffb44a', axe: '#b9c2cf', campfire: '#ff9a3c', shelter: '#7d6a4a', totem: '#7ee0c4',
};
