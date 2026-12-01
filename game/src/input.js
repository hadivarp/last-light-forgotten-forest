// Keyboard and mouse, read once per frame. Nothing else in the game touches an event.

const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

/** Tracks held keys, edge-triggered presses, and the mouse in screen space. */
export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false, rightClicked: false };
    this.wheel = 0;
    this.canvas = canvas;

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (MOVE_KEYS[e.code] || e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      this.held.add(e.code);
      this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouse.down = true; this.mouse.clicked = true; }
      if (e.button === 2) this.mouse.rightClicked = true;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += e.deltaY > 0 ? 1 : -1;
    }, { passive: false });
  }

  /** The movement axis as a normalised vector, so diagonals are not faster. */
  axis() {
    let x = 0, y = 0;
    for (const code of this.held) {
      const dir = MOVE_KEYS[code];
      if (dir === 'up') y -= 1;
      else if (dir === 'down') y += 1;
      else if (dir === 'left') x -= 1;
      else if (dir === 'right') x += 1;
    }
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  down(code) { return this.held.has(code); }
  hit(code) { return this.pressed.has(code); }

  /** Clears the edge-triggered state. Called at the end of every frame. */
  endFrame() {
    this.pressed.clear();
    this.wheel = 0;
    this.mouse.clicked = false;
    this.mouse.rightClicked = false;
  }
}
