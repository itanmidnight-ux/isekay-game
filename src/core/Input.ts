// Unified keyboard / mouse / touch input. Everything gameplay needs goes
// through this class so desktop and Android behave identically.
export type Action =
  | 'attack' | 'heavy' | 'dodge' | 'jump' | 'interact' | 'menu' | 'map'
  | 'inventory' | 'skills' | 'quests' | 'character' | 'lock' | 'skill1' | 'skill2'
  | 'skill3' | 'skill4' | 'pause' | 'block' | 'sprint' | 'use' | 'cancel';

const KEYMAP: Record<string, Action> = {
  KeyJ: 'attack', Mouse0: 'attack', KeyF: 'attack',
  KeyK: 'heavy', KeyH: 'heavy',
  KeyQ: 'dodge', ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Space: 'jump',
  KeyE: 'interact',
  KeyR: 'use',
  Tab: 'menu', Escape: 'pause', KeyI: 'inventory', KeyM: 'map',
  KeyK_skills: 'skills', KeyL: 'quests', KeyC: 'character', KeyT: 'lock',
  Digit1: 'skill1', Digit2: 'skill2', Digit3: 'skill3', Digit4: 'skill4',
  KeyO: 'block', Mouse2: 'block',
};

export class Input {
  keys = new Set<string>();
  down = new Set<Action>();
  presses = new Map<Action, number>();
  move = { x: 0, y: 0 };
  joy = { x: 0, y: 0 };
  look = { x: 0, y: 0 };
  wheel = 0;
  mouseDown = [false, false, false];
  pointerLocked = false;
  enabled = true;
  touchMode = false;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.touchMode = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    this.bind();
  }

  private bind() {
    const c = this.canvas;
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.target instanceof Element && e.target.closest('[role="dialog"], .mui-dialogue')) return;
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      if (this.keys.has(e.code)) return;
      this.keys.add(e.code);
      const a = KEYMAP[e.code];
      if (a) this.press(a);
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const a = KEYMAP[e.code];
      if (a) this.down.delete(a);
    });
    window.addEventListener('blur', () => {
      this.keys.clear(); this.down.clear(); this.presses.clear();
      this.joy.x = this.joy.y = 0;
      this.look.x = this.look.y = 0;
      this.dragging = false;
    });

    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('mousedown', (e) => {
      this.mouseDown[e.button] = true;
      if (e.button === 0) this.press('attack');
      if (e.button === 2) { this.down.add('block'); }
      if (document.pointerLockElement !== c && !this.touchMode) c.requestPointerLock?.();
    });
    window.addEventListener('mouseup', (e) => {
      this.mouseDown[e.button] = false;
      if (e.button === 2) this.down.delete('block');
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === c) {
        this.look.x += e.movementX; this.look.y += e.movementY;
      } else if (this.dragging) {
        this.look.x += e.clientX - this.lastX; this.look.y += e.clientY - this.lastY;
        this.lastX = e.clientX; this.lastY = e.clientY;
      }
    });
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') { this.lastX = e.clientX; this.lastY = e.clientY; this.dragging = true; }
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    c.addEventListener('wheel', (e) => { this.wheel += e.deltaY; }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === c;
    });
  }

  /** Called by HUD touch controls. */
  setJoystick(x: number, y: number) { this.joy.x = x; this.joy.y = y; this.touchMode = true; }
  addLook(dx: number, dy: number) { this.look.x += dx; this.look.y += dy; }
  press(a: Action) { this.presses.set(a, (this.presses.get(a) || 0) + 1); this.down.add(a); }
  consume(a: Action): boolean {
    const n = this.presses.get(a) || 0;
    if (n > 0) { this.presses.set(a, n - 1); return true; }
    return false;
  }
  isDown(a: Action) { return this.down.has(a); }
  key(code: string) { return this.keys.has(code); }

  update() {
    let mx = 0, my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    mx += this.joy.x; my += this.joy.y;
    const m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; }
    this.move.x = mx; this.move.y = my;
    // No borrar aquí "sprint": keyup ya libera el teclado y este borrado
    // anulaba en el mismo frame el interruptor de correr de la interfaz táctil.
  }

  /** Apply look and clear accumulated delta after camera consumed it. */
  takeLook() {
    const r = { x: this.look.x, y: this.look.y };
    this.look.x = 0; this.look.y = 0;
    return r;
  }
  takeWheel() { const w = this.wheel; this.wheel = 0; return w; }

  clearPresses() { this.presses.clear(); }
}
