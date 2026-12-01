// The heads-up display, drawn at full canvas resolution over the upscaled world: three
// survival meters, the day clock, the hotbar, and the prompt for whatever is in reach.

import { CLOCK, ITEMS, PLAYER, STRUCTURES } from './config.js';
import { PALETTE } from './palette.js';
import { HOTBAR } from './inventory.js';
import { worstWarning } from './survival.js';

/** A carved serif for titles and numbers that matter; a mono for everything counted. */
const DISPLAY = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

const RESOURCE_ROW = ['wood', 'stone', 'berry', 'fiber'];

/** Short labels, so the tally row never truncates a word mid-way. */
const RESOURCE_LABELS = { wood: 'WOOD', stone: 'STONE', berry: 'BERRY', fiber: 'FIBER' };

/** A panel with a hairline edge and a notched corner, the shape every HUD box shares. */
function panel(ctx, x, y, w, h, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.beginPath();
  const n = 9;
  ctx.moveTo(x + n, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - n);
  ctx.lineTo(x + w - n, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + n);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(126,224,196,0.26)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** One survival meter: a label, a segmented bar and its number. */
function meter(ctx, x, y, w, label, value, max, ramp, pulse = 0) {
  const h = 15;
  ctx.font = `600 12px ${MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);

  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);

  const t = Math.max(0, Math.min(1, value / max));
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, ramp[0]);
  grad.addColorStop(0.55, ramp[1]);
  grad.addColorStop(1, ramp[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, Math.round(w * t), h);

  if (pulse > 0) {
    ctx.save();
    ctx.globalAlpha = pulse * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, Math.round(w * t), h);
    ctx.restore();
  }

  // Segment ticks, so a glance reads roughly how much is left.
  ctx.strokeStyle = 'rgba(8,14,18,0.75)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (w / 10) * i, y);
    ctx.lineTo(x + (w / 10) * i, y + h);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(126,224,196,0.3)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.font = `700 14px ${MONO}`;
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.ceil(value)), x + w - 5, y + 12);
  ctx.textAlign = 'left';
}

/** The round day clock: a sun-and-moon dial with a hand at the current hour. */
function clockDial(ctx, cx, cy, r, clock) {
  const p = clock.phase;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6,12,16,0.8)';
  ctx.fill();

  // Daylight arc in warm amber, night arc in cold blue.
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#d9a44a';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, -Math.PI / 2, -Math.PI / 2 + CLOCK.dusk * Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#3f6fa8';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, -Math.PI / 2 + CLOCK.dusk * Math.PI * 2, -Math.PI / 2 + Math.PI * 2);
  ctx.stroke();

  const a = -Math.PI / 2 + p * Math.PI * 2;
  ctx.strokeStyle = PALETTE.hudText;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
  ctx.stroke();

  ctx.fillStyle = clock.isNight ? '#bcd4ff' : '#ffd98a';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4), 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** One hotbar slot. */
function slot(ctx, x, y, size, atlas, id, count, selected, keyLabel) {
  ctx.fillStyle = selected ? 'rgba(126,224,196,0.17)' : 'rgba(8,14,18,0.76)';
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = selected ? PALETTE.light[2] : 'rgba(126,224,196,0.24)';
  ctx.lineWidth = selected ? 2 : 1;
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);

  const icon = atlas.icons[id];
  if (icon) {
    const s = size - 18;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = count > 0 ? 1 : 0.28;
    ctx.drawImage(icon, x + (size - s) / 2, y + 6, s, s);
    ctx.restore();
  }

  ctx.font = `600 10px ${MONO}`;
  ctx.fillStyle = selected ? PALETTE.light[2] : PALETTE.hudDim;
  ctx.textAlign = 'left';
  ctx.fillText(keyLabel, x + 4, y + 12);

  if (count > 0) {
    ctx.font = `700 15px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#05090c';
    ctx.fillText(String(count), x + size - 4, y + size - 4);
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(String(count), x + size - 5, y + size - 5);
  }
  ctx.textAlign = 'left';
}

/** Draws the whole HUD for one frame. */
export function drawHud(ctx, world, cw, ch) {
  const { player, clock, inventory, weather, atlas, prompt, toasts, threat, camera } = world;

  // ---- survival meters, upper left ----
  panel(ctx, 16, 16, 252, 124);
  ctx.font = `700 18px ${DISPLAY}`;
  ctx.fillStyle = PALETTE.light[2];
  ctx.fillText('LAST LIGHT', 28, 40);
  ctx.font = `600 9px ${MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('FORGOTTEN FOREST', 148, 39);

  const low = player.health < 25 ? (Math.sin(performance.now() / 110) + 1) / 2 : 0;
  meter(ctx, 28, 58, 228, 'HEALTH', player.health, PLAYER.maxHealth, PALETTE.health, low);
  meter(ctx, 28, 92, 228, 'HUNGER', player.hunger, PLAYER.maxHunger, PALETTE.hunger);
  meter(ctx, 28, 126, 228, 'LIGHT', player.light, PLAYER.maxLight, PALETTE.light,
    player.light < 25 && clock.isNight ? (Math.sin(performance.now() / 90) + 1) / 2 : 0);

  // ---- day, clock and weather, upper right ----
  panel(ctx, cw - 212, 16, 196, 104);
  clockDial(ctx, cw - 176, 58, 30, clock);
  ctx.font = `700 26px ${DISPLAY}`;
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'left';
  ctx.fillText('DAY ' + clock.day, cw - 134, 50);
  ctx.font = `600 11px ${MONO}`;
  ctx.fillStyle = clock.isNight ? '#9fc2ff' : '#ffd98a';
  ctx.fillText(clock.label.toUpperCase(), cw - 134, 68);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(weather.label.toUpperCase(), cw - 134, 84);

  if (clock.isNight) {
    const left = Math.ceil(clock.secondsToDawn);
    ctx.font = `600 11px ${MONO}`;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.textAlign = 'right';
    ctx.fillText(`DAWN IN ${left}s`, cw - 28, 112);
    ctx.textAlign = 'left';
  }

  // ---- carried resources, above the hotbar ----
  const barSize = 56, gap = 7;
  const barW = HOTBAR.length * barSize + (HOTBAR.length - 1) * gap;
  const barX = Math.round((cw - barW) / 2);
  const barY = ch - barSize - 26;

  const resW = RESOURCE_ROW.length * 74;
  const resX = Math.round((cw - resW) / 2);
  panel(ctx, resX - 10, barY - 52, resW + 20, 38);
  RESOURCE_ROW.forEach((id, i) => {
    const x = resX + i * 74;
    const icon = atlas.icons[id];
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(icon, x + 4, barY - 46, 24, 24);
    ctx.restore();
    ctx.font = `700 17px ${MONO}`;
    const fresh = inventory.lastGain && inventory.lastGain.id === id && inventory.gainTimer > 0;
    ctx.fillStyle = fresh ? PALETTE.light[2] : PALETTE.hudText;
    ctx.fillText(String(inventory.count(id)), x + 32, barY - 28);
    ctx.font = `600 10px ${MONO}`;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(RESOURCE_LABELS[id], x + 34, barY - 18);
  });

  // ---- hotbar ----
  HOTBAR.forEach((id, i) => {
    slot(ctx, barX + i * (barSize + gap), barY, barSize, atlas, id,
      inventory.count(id), inventory.slot === i, String(i + 1));
  });

  // ---- what the selected slot does, under the bar ----
  const sel = ITEMS[inventory.selectedId];
  ctx.font = `600 12px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudDim;
  const verb = sel.kind === 'build' ? 'F  place' : sel.kind === 'food' ? 'F  eat' : sel.kind === 'light' ? 'F  light' : 'equipped';
  ctx.fillText(`${sel.name.toUpperCase()}   ·   ${verb}`, cw / 2, ch - 10);

  // ---- context prompt, just above the player ----
  if (prompt) {
    ctx.font = `600 15px ${MONO}`;
    const w = ctx.measureText(prompt).width + 28;
    panel(ctx, Math.round((cw - w) / 2), ch - 176, w, 30, 0.95);
    ctx.fillStyle = PALETTE.hudText;
    ctx.textAlign = 'center';
    ctx.fillText(prompt, cw / 2, ch - 156);
  }

  // ---- the warning line ----
  const warn = worstWarning(player, clock.isNight);
  if (warn) {
    ctx.font = `700 20px ${DISPLAY}`;
    ctx.textAlign = 'center';
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 150);
    ctx.fillStyle = warn.tone === 'bad' ? `rgba(255,120,120,${pulse})` : 'rgba(242,197,88,0.9)';
    ctx.fillText(warn.text, cw / 2, 150);
  }

  // ---- a bearing to the nearest hunter ----
  if (threat) drawThreatArrow(ctx, cw, ch, world, threat);

  // ---- toasts ----
  ctx.textAlign = 'center';
  toasts.forEach((t, i) => {
    const a = Math.min(1, t.life / 0.6);
    ctx.globalAlpha = a;
    ctx.font = `600 14px ${MONO}`;
    const w = ctx.measureText(t.text).width + 30;
    panel(ctx, Math.round((cw - w) / 2), 174 + i * 34, w, 28, a * 0.95);
    ctx.fillStyle = t.colour ?? PALETTE.hudText;
    ctx.fillText(t.text, cw / 2, 193 + i * 34);
    ctx.globalAlpha = 1;
  });
  ctx.textAlign = 'left';
}

/** A chevron at the screen edge pointing at whatever is hunting the player. */
function drawThreatArrow(ctx, cw, ch, world, threat) {
  const { player } = world;
  const a = Math.atan2(threat.enemy.y - player.y, threat.enemy.x - player.x);
  const r = Math.min(cw, ch) * 0.33;
  const x = cw / 2 + Math.cos(a) * r;
  const y = ch / 2 + Math.sin(a) * r;
  const near = 1 - Math.min(1, threat.distance / 210);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.globalAlpha = 0.35 + near * 0.55;
  ctx.fillStyle = '#ff6a6a';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-7, -8);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The crafting book, opened with C. */
export function drawCrafting(ctx, world, cw, ch) {
  const { crafting, inventory, atlas } = world;
  const rows = crafting.list(inventory);
  const w = 600, rowH = 58, h = 92 + rows.length * rowH;
  const x = Math.round((cw - w) / 2), y = Math.round((ch - h) / 2);
  // Fixed columns: icon, then name and blurb, then the cost ledger. Letting the costs
  // flow back from the right edge ran them straight through the longer names.
  const nameX = x + 68;
  const costX = x + 300;
  const costW = 92;

  ctx.fillStyle = 'rgba(3,7,10,0.66)';
  ctx.fillRect(0, 0, cw, ch);
  panel(ctx, x, y, w, h);

  ctx.font = `700 24px ${DISPLAY}`;
  ctx.fillStyle = PALETTE.light[2];
  ctx.textAlign = 'left';
  ctx.fillText('CRAFTING', x + 24, y + 40);
  ctx.font = `600 10px ${MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.textAlign = 'right';
  ctx.fillText('W/S SELECT    ENTER CRAFT    C CLOSE', x + w - 24, y + 40);

  // Column rule under the header.
  ctx.strokeStyle = 'rgba(126,224,196,0.18)';
  ctx.beginPath();
  ctx.moveTo(x + 20, y + 54);
  ctx.lineTo(x + w - 20, y + 54);
  ctx.stroke();
  ctx.textAlign = 'left';

  rows.forEach((r, i) => {
    const ry = y + 72 + i * rowH;
    if (r.selected) {
      ctx.fillStyle = 'rgba(126,224,196,0.12)';
      ctx.fillRect(x + 14, ry - 6, w - 28, rowH - 6);
      ctx.strokeStyle = 'rgba(126,224,196,0.42)';
      ctx.strokeRect(x + 14.5, ry - 5.5, w - 29, rowH - 7);
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = r.affordable ? 1 : 0.42;
    ctx.drawImage(atlas.icons[r.id], x + 24, ry + 4, 34, 34);
    ctx.restore();

    ctx.font = `700 16px ${MONO}`;
    ctx.fillStyle = r.affordable ? PALETTE.hudText : '#6e7f7a';
    ctx.fillText(ITEMS[r.id].name, nameX, ry + 18);
    ctx.font = `400 11px ${MONO}`;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(r.blurb, nameX, ry + 34);
    if (r.held > 0) {
      ctx.font = `600 10px ${MONO}`;
      ctx.fillStyle = PALETTE.light[1];
      ctx.fillText(`HELD ${r.held}`, nameX, ry + 47);
    }

    // The cost ledger: one fixed-width cell per material, green when covered.
    Object.entries(r.cost).forEach(([id, n], c) => {
      const have = inventory.count(id);
      const cx = costX + c * costW;
      ctx.font = `700 14px ${MONO}`;
      ctx.fillStyle = have >= n ? '#8fe0b8' : '#e07a7a';
      ctx.fillText(`${have}/${n}`, cx, ry + 20);
      ctx.font = `600 10px ${MONO}`;
      ctx.fillStyle = PALETTE.hudDim;
      ctx.fillText(ITEMS[id].name.toUpperCase().slice(0, 6), cx, ry + 34);
    });
  });
}

/** What a campfire shows when the player stands over it. */
export function fireFuelLabel(structure) {
  const pct = Math.round((structure.fuel / STRUCTURES.campfire.fuelMax) * 100);
  return `FUEL ${pct}%`;
}
