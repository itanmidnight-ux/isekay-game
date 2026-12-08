// ============================================================================
//  ISEKAI — Joystick virtual (táctil + teclado para accesibilidad)
// ============================================================================

import { el } from './dom';

const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

export interface JoystickOptions {
  size?: number;
  deadzone?: number;
  label?: string;
  onChange: (x: number, y: number) => void;
  onEnd?: () => void;
}

export class Joystick {
  root: HTMLDivElement;
  private knob: HTMLDivElement;
  private onChange: (x: number, y: number) => void;
  private onEnd?: () => void;
  private deadzone: number;
  private radius: number;
  private pointerId: number | null = null;
  private keyX = 0;
  private keyY = 0;
  x = 0;
  y = 0;

  constructor(opts: JoystickOptions) {
    this.onChange = opts.onChange;
    this.onEnd = opts.onEnd;
    this.deadzone = opts.deadzone ?? 0.16;
    const size = opts.size ?? 148;
    this.radius = size / 2 - 26;

    this.root = el('div', {
      class: 'mui-joy',
      role: 'application',
      tabIndex: 0,
      aria: { label: opts.label ?? 'Joystick de movimiento. Arrastra para caminar o usa las flechas del teclado.' },
    });
    this.knob = el('div', { class: 'mui-joy-knob', attrs: { 'aria-hidden': 'true' } });
    this.root.appendChild(this.knob);
    this.root.appendChild(el('div', { class: 'mui-joy-label', text: 'MOVER', attrs: { 'aria-hidden': 'true' } }));

    this.root.addEventListener('pointerdown', this.onDown, { passive: false });
    this.root.addEventListener('pointermove', this.onMove, { passive: false });
    this.root.addEventListener('pointerup', this.onUp);
    this.root.addEventListener('pointercancel', this.onUp);
    this.root.addEventListener('lostpointercapture', this.onUp);
    this.root.addEventListener('keydown', this.onKeyDown);
    this.root.addEventListener('keyup', this.onKeyUp);
    this.root.addEventListener('blur', this.onKeyUp);
  }

  private onDown = (ev: PointerEvent) => {
    if (this.pointerId !== null) return;
    ev.preventDefault();
    this.pointerId = ev.pointerId;
    try { this.root.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
    this.updateFromPointer(ev);
  };

  private onMove = (ev: PointerEvent) => {
    if (ev.pointerId !== this.pointerId) return;
    ev.preventDefault();
    this.updateFromPointer(ev);
  };

  private onUp = (ev: PointerEvent) => {
    if (this.pointerId !== null && ev.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.reset();
  };

  private updateFromPointer(ev: PointerEvent) {
    const r = this.root.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = (ev.clientX - cx) / this.radius;
    // En pantalla Y crece hacia abajo; en el motor +Y significa avanzar.
    // Antes arrastrar hacia arriba hacía caminar hacia atrás.
    let dy = (cy - ev.clientY) / this.radius;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    this.apply(dx, dy);
  }

  private onKeyDown = (ev: KeyboardEvent) => {
    let dx = this.keyX, dy = this.keyY;
    switch (ev.key) {
      case 'ArrowUp': case 'w': case 'W': dy = 1; break;
      case 'ArrowDown': case 's': case 'S': dy = -1; break;
      case 'ArrowLeft': case 'a': case 'A': dx = -1; break;
      case 'ArrowRight': case 'd': case 'D': dx = 1; break;
      default: return;
    }
    ev.preventDefault();
    this.keyX = dx; this.keyY = dy;
    this.apply(dx, dy);
  };

  private onKeyUp = () => {
    this.keyX = 0; this.keyY = 0;
    this.apply(0, 0);
  };

  private apply(dx: number, dy: number) {
    const len = Math.hypot(dx, dy);
    if (len < this.deadzone) { this.set(0, 0); return; }
    // Reescala para que la zona muerta no salt bruscamente.
    const scaled = (len - this.deadzone) / (1 - this.deadzone);
    const nx = len > 0 ? (dx / len) * scaled : 0;
    const ny = len > 0 ? (dy / len) * scaled : 0;
    this.set(nx, ny);
  }

  private set(x: number, y: number) {
    this.x = clamp(x, -1, 1);
    this.y = clamp(y, -1, 1);
    this.knob.style.transform = 'translate(' + (this.x * this.radius).toFixed(1) + 'px,' + (-this.y * this.radius).toFixed(1) + 'px)';
    this.onChange(this.x, this.y);
  }

  reset() {
    this.knob.style.transform = 'translate(0,0)';
    this.x = 0; this.y = 0;
    this.onChange(0, 0);
    if (this.onEnd) this.onEnd();
  }

  setVisible(v: boolean) {
    this.root.style.display = v ? '' : 'none';
    if (!v) this.reset();
  }
}
