// The screens either side of play: the title, the death tally and the controls card.

import { PALETTE } from './palette.js';

const DISPLAY = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

const CONTROLS = [
  ['WASD / ARROWS', 'move'],
  ['SHIFT', 'sprint (costs hunger)'],
  ['MOUSE + LEFT CLICK', 'swing'],
  ['E', 'gather / use what is in reach'],
  ['1 — 7', 'choose a slot'],
  ['F', 'eat, light a torch, or place a build'],
  ['R', 'roast berries on a lit fire'],
  ['C', 'crafting book'],
  ['M', 'mute'],
];

/** A soft title-card wash so the menus read over whatever the world is doing behind them. */
function scrim(ctx, cw, ch, alpha) {
  ctx.fillStyle = `rgba(4,8,12,${alpha})`;
  ctx.fillRect(0, 0, cw, ch);
  const g = ctx.createRadialGradient(cw / 2, ch * 0.42, 40, cw / 2, ch * 0.42, cw * 0.6);
  g.addColorStop(0, 'rgba(126,224,196,0.07)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
}

export function drawTitle(ctx, cw, ch, time) {
  scrim(ctx, cw, ch, 0.72);
  ctx.textAlign = 'center';

  const flicker = 0.88 + 0.12 * Math.sin(time * 3.1) + 0.04 * Math.sin(time * 7.7);
  ctx.save();
  ctx.shadowColor = 'rgba(255,170,70,0.55)';
  ctx.shadowBlur = 28 * flicker;
  ctx.font = `700 76px ${DISPLAY}`;
  ctx.fillStyle = `rgba(255,228,180,${flicker})`;
  ctx.fillText('LAST LIGHT', cw / 2, ch * 0.3);
  ctx.restore();

  ctx.font = `600 17px ${MONO}`;
  ctx.fillStyle = PALETTE.light[2];
  ctx.fillText('F O R G O T T E N   F O R E S T', cw / 2, ch * 0.3 + 34);

  ctx.font = `400 15px ${MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('Gather by day. Build a fire by dusk. The dark is hungry.', cw / 2, ch * 0.3 + 70);

  const x = cw / 2 - 170;
  ctx.textAlign = 'left';
  CONTROLS.forEach(([key, what], i) => {
    const y = ch * 0.48 + i * 24;
    ctx.font = `700 12px ${MONO}`;
    ctx.fillStyle = PALETTE.light[1];
    ctx.fillText(key, x, y);
    ctx.font = `400 12px ${MONO}`;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(what, x + 190, y);
  });

  ctx.textAlign = 'center';
  const pulse = 0.55 + 0.45 * Math.sin(time * 2.6);
  ctx.font = `700 20px ${DISPLAY}`;
  ctx.fillStyle = `rgba(223,234,228,${pulse})`;
  ctx.fillText('PRESS  ENTER  TO WAKE', cw / 2, ch * 0.88);
  ctx.textAlign = 'left';
}

export function drawDeath(ctx, cw, ch, world, time) {
  const { player, clock } = world;
  scrim(ctx, cw, ch, 0.8);
  ctx.textAlign = 'center';

  ctx.save();
  ctx.shadowColor = 'rgba(216,67,79,0.5)';
  ctx.shadowBlur = 24;
  ctx.font = `700 64px ${DISPLAY}`;
  ctx.fillStyle = '#e8d8d2';
  ctx.fillText('THE LIGHT WENT OUT', cw / 2, ch * 0.3);
  ctx.restore();

  ctx.font = `400 15px ${MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(player.light <= 0 ? 'The dark took you.' : player.hunger <= 0 ? 'You starved in the woods.' : 'Something found you first.', cw / 2, ch * 0.3 + 34);

  const stats = [
    ['DAYS SURVIVED', String(clock.day)],
    ['RESOURCES GATHERED', String(player.gathered)],
    ['CREATURES FELLED', String(player.kills)],
    ['THINGS BUILT', String(player.built)],
  ];
  stats.forEach(([label, value], i) => {
    const y = ch * 0.47 + i * 38;
    ctx.font = `600 12px ${MONO}`;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.textAlign = 'right';
    ctx.fillText(label, cw / 2 - 20, y);
    ctx.font = `700 26px ${DISPLAY}`;
    ctx.fillStyle = PALETTE.light[2];
    ctx.textAlign = 'left';
    ctx.fillText(value, cw / 2 + 20, y + 3);
  });

  ctx.textAlign = 'center';
  const pulse = 0.55 + 0.45 * Math.sin(time * 2.6);
  ctx.font = `700 20px ${DISPLAY}`;
  ctx.fillStyle = `rgba(223,234,228,${pulse})`;
  ctx.fillText('PRESS  R  TO WAKE IN A NEW FOREST', cw / 2, ch * 0.88);
  ctx.textAlign = 'left';
}

/** The small reminder card that fades in for the first few seconds of a run. */
export function drawFirstLight(ctx, cw, ch, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = `400 14px ${MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('E gather    ·    C craft    ·    F place    ·    dusk is coming', cw / 2, ch * 0.2);
  ctx.restore();
  ctx.textAlign = 'left';
}
