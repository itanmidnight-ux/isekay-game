// ============================================================================
//  ISEKAI — Minimapa circular (HUD)
//  Dibuja en un canvas 2D: puntos de interés, enemigos, jugador y rumbo.
//  Se actualiza a baja frecuencia (10 Hz) para no gastar CPU en Android.
// ============================================================================

import { el } from './dom';
import type { MobileMinimapView } from './types';

const POI_COLORS: Record<string, string> = {
  town: '#ffd479',
  dungeon: '#c56bff',
  camp: '#5ddc7a',
  shrine: '#9fe8ff',
  boss: '#ff4d6d',
  portal: '#59b6ff',
  chest: '#ffa53a',
  ruin: '#b9c2cf',
};

export class Minimap {
  readonly root: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private view: MobileMinimapView | null = null;
  private timer = 0;
  private size = 104;
  private dpr = 1;

  constructor(size = 104) {
    this.size = size;
    this.root = el('div', { class: 'mui-minimap', aria: { label: 'Minimapa', hidden: 'true' } });
    this.canvas = el('canvas', { class: 'mui-minimap-canvas' }) as HTMLCanvasElement;
    this.root.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.resize();
  }

  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.canvas.width = Math.round(this.size * dpr);
    this.canvas.height = Math.round(this.size * dpr);
    this.canvas.style.width = this.size + 'px';
    this.canvas.style.height = this.size + 'px';
  }

  setSize(size: number) {
    this.size = size;
    this.resize();
    this.draw();
  }

  /** Actualiza los datos; el redibujado se limita a 10 Hz. */
  update(dt: number, view: MobileMinimapView | null) {
    if (view) this.view = view;
    this.timer += dt;
    if (this.timer < 0.1) return;
    this.timer = 0;
    this.draw();
  }

  draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    const s = this.size;
    const dpr = this.dpr;
    const r = s / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, s, s);

    // Fondo circular
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 1, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(8, 6, 16, 0.78)';
    ctx.fill();
    ctx.clip();

    const view = this.view;
    if (view) {
      const range = view.radius ?? 110;
      const scale = (r - 6) / range;
      const px = view.player[0];
      const pz = view.player[1];
      const heading = view.heading ?? 0;

      // Retícula
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(r, r, (r - 6) * (i / 3), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(r, 4); ctx.lineTo(r, s - 4);
      ctx.moveTo(4, r); ctx.lineTo(s - 4, r);
      ctx.stroke();

      // Puntos de interés
      for (const p of view.pois ?? []) {
        const dx = (p.x - px) * scale;
        const dz = (p.z - pz) * scale;
        if (dx * dx + dz * dz > (r - 6) * (r - 6)) continue;
        const x = r + dx;
        const y = r + dz;
        const color = POI_COLORS[p.kind] ?? '#e8c37a';
        ctx.fillStyle = color;
        ctx.beginPath();
        if (p.kind === 'town') {
          ctx.rect(x - 3, y - 3, 6, 6);
        } else if (p.kind === 'dungeon' || p.kind === 'boss') {
          ctx.moveTo(x, y - 3.6); ctx.lineTo(x + 3.6, y); ctx.lineTo(x, y + 3.6); ctx.lineTo(x - 3.6, y);
          ctx.closePath();
        } else {
          ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        }
        ctx.fill();
      }

      // Enemigos
      for (const e of view.enemies ?? []) {
        const dx = (e.x - px) * scale;
        const dz = (e.z - pz) * scale;
        if (dx * dx + dz * dz > (r - 4) * (r - 4)) continue;
        const x = r + dx;
        const y = r + dz;
        ctx.fillStyle = e.boss ? '#ff2d55' : '#ff6b6b';
        ctx.beginPath();
        ctx.arc(x, y, e.boss ? 3.4 : 2.2, 0, Math.PI * 2);
        ctx.fill();
        if (e.boss) {
          ctx.strokeStyle = 'rgba(255,45,85,0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(x, y, 5.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Jugador (triángulo orientado según el rumbo)
      ctx.save();
      ctx.translate(r, r);
      ctx.rotate(-heading + Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -6.2);
      ctx.lineTo(4.6, 5);
      ctx.lineTo(0, 2.6);
      ctx.lineTo(-4.6, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Borde
    ctx.beginPath();
    ctx.arc(r, r, r - 1, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(214,186,128,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Norte
    ctx.fillStyle = '#e8c37a';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', r, 10);
  }

  destroy() {
    this.root.remove();
  }
}
