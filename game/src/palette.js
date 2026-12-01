// The colours of LAST LIGHT. A cold blue-green forest so that firelight, the only warm
// thing in the game, reads as safety the moment it appears on screen.

export const PALETTE = {
  water: ['#0e2733', '#13333f', '#17404d'],
  shore: ['#4a4634', '#57523c', '#625c44'],
  mire: ['#222e25', '#2a3729', '#31402e'],
  dirt: ['#3a3024', '#45392b', '#4f4231'],
  grass: ['#23392c', '#2a4433', '#32503a'],
  moss: ['#1b2f26', '#21392c', '#284433'],
  stone: ['#363b42', '#41474f', '#4c535c'],

  trunk: ['#2a2017', '#352a1d', '#1f1812'],
  canopyDeep: ['#17291f', '#1d3326', '#223b2b'],
  canopyMid: ['#22402c', '#2a4d34', '#31593b'],
  canopyLit: ['#3a6a44', '#45794f', '#53885c'],

  rockLow: '#3c4149',
  rockMid: '#4e545e',
  rockHigh: '#666d79',
  rockLichen: '#4e6b4a',

  berry: '#c9415a',
  berryLit: '#ef6b80',
  leafBush: '#2d4a32',
  fern: '#3a5a37',
  fernLit: '#4e7346',

  fireCore: '#fff0b8',
  fireMid: '#ffb249',
  fireLow: '#f4702a',
  ember: '#ff8a3c',
  smoke: '#4a4f58',

  skinA: '#f0c9a0',
  skinB: '#cf9d72',
  cloakA: '#5d8a94',
  cloakB: '#3b5c69',
  cloakTrim: '#e8ddc0',
  cloakLit: '#7fb0b4',
  bootA: '#4a3a2c',

  hollowBody: '#111726',
  hollowEdge: '#31456b',
  hollowEye: '#9df0d6',
  hogBody: '#4a3327',
  hogBristle: '#b8905e',
  hogEye: '#ff7a4a',
  stalkerBody: '#2e1a42',
  stalkerLimb: '#51337a',
  stalkerEye: '#cf74ff',

  hudInk: '#0a0f14',
  hudPanel: 'rgba(12,18,22,0.82)',
  hudEdge: '#5e7a74',
  hudText: '#dfeae4',
  hudDim: '#8fa39c',
  health: ['#8e2b3a', '#d8434f', '#ff7b7b'],
  hunger: ['#6d5118', '#c99327', '#f2c558'],
  light: ['#1c5a56', '#2fa894', '#7ef0d2'],
};

/** Ground kind index to its three-tone ramp, in the order config.GROUND declares them. */
export const GROUND_RAMPS = [
  PALETTE.water, PALETTE.shore, PALETTE.mire,
  PALETTE.dirt, PALETTE.grass, PALETTE.moss, PALETTE.stone,
];

/** Mixes two '#rrggbb' colours, `t` from 0 (a) to 1 (b). */
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `rgb(${r},${g},${bl})`;
}

/** The sky tint and darkness the lighting pass uses at a point in the day. */
export const SKY = {
  dawn: { tint: '#39415c', dark: 0.34, warm: '#ffb37a', warmth: 0.3 },
  morning: { tint: '#44586a', dark: 0.06, warm: '#fff2cf', warmth: 0.14 },
  noon: { tint: '#5a7a82', dark: 0.0, warm: '#ffffff', warmth: 0.05 },
  dusk: { tint: '#5d3f63', dark: 0.26, warm: '#ff9552', warmth: 0.36 },
  night: { tint: '#17254a', dark: 0.66, warm: '#8fb9ff', warmth: 0.0 },
  deepNight: { tint: '#121d3e', dark: 0.73, warm: '#7da4e8', warmth: 0.0 },
};

/**
 * Moonlight. Even at the darkest hour the world keeps this much cold ambient, so a
 * creature coming out of the trees reads as a silhouette instead of vanishing.
 */
export const MOONLIGHT = { colour: '#5f82c4', strength: 0.3 };
