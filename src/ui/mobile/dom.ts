// ============================================================================
//  ISEKAI — Utilidades DOM mínimas para la interfaz móvil
// ============================================================================

export type ElChild = Node | string | number | null | undefined | false;

export interface ElProps {
  class?: string;
  text?: string;
  id?: string;
  title?: string;
  type?: string;
  role?: string;
  tabIndex?: number;
  value?: string | number;
  disabled?: boolean;
  checked?: boolean;
  /** Atributos aria-* (aria: { label: '...' } -> aria-label). */
  aria?: Record<string, string | number | boolean | null>;
  /** Atributos HTML arbitrarios. */
  attrs?: Record<string, string | number | boolean | null>;
  /** Atributos data-*. */
  data?: Record<string, string | number | null>;
  style?: Record<string, string>;
  /** Manejadores: on: { click: fn }. */
  on?: Record<string, (ev: any) => void>;
  [key: string]: any;
}

/** Crea un elemento con atributos limpios y sin innerHTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: ElProps = {},
  children: ElChild[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const key of Object.keys(props)) {
    const v = (props as any)[key];
    if (v === undefined || v === null) continue;
    switch (key) {
      case 'class': node.className = String(v); break;
      case 'text': node.textContent = String(v); break;
      case 'aria':
        for (const a of Object.keys(v as object)) {
          const av = (v as any)[a];
          node.setAttribute('aria-' + a, av === true ? 'true' : av === false ? 'false' : String(av));
        }
        break;
      case 'attrs':
        for (const a of Object.keys(v as object)) {
          const av = (v as any)[a];
          if (av === false || av === null || av === undefined) node.removeAttribute(a);
          else node.setAttribute(a, av === true ? '' : String(av));
        }
        break;
      case 'data':
        for (const d of Object.keys(v as object)) {
          const dv = (v as any)[d];
          if (dv === null || dv === undefined) node.removeAttribute('data-' + d);
          else node.setAttribute('data-' + d, String(dv));
        }
        break;
      case 'style':
        for (const s of Object.keys(v as object)) (node.style as any)[s] = (v as any)[s];
        break;
      case 'on':
        for (const ev of Object.keys(v as object)) {
          const fn = (v as any)[ev];
          if (fn) node.addEventListener(ev, fn);
        }
        break;
      default:
        (node as any)[key] = v;
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function clear(node: Element) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

/** Número corto: 1200 -> 1.2k */
export function fmtNum(n: number): string {
  if (!isFinite(n)) return '0';
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (a >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(Math.round(n * 10) / 10);
}

export function fmtClock(hour?: number): string {
  if (typeof hour !== 'number') return '';
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

export function fmtDuration(sec: number): string {
  if (!isFinite(sec) || sec <= 0) return '';
  if (sec < 60) return Math.ceil(sec) + ' s';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  if (m < 60) return m + ' min' + (s ? ' ' + s + ' s' : '');
  const h = Math.floor(m / 60);
  return h + ' h ' + (m % 60) + ' min';
}

/** Icono de rareza / color de tarjeta. */
export function rarityClass(r?: string): string {
  if (!r) return 'r-common';
  return 'r-' + r;
}

/** Aplica el texto de forma segura (nunca innerHTML). */
export function setText(node: Element, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

export function vibrate(ms = 12) {
  try {
    const nav: any = navigator;
    if (nav && typeof nav.vibrate === 'function') nav.vibrate(ms);
  } catch { /* sin vibración */ }
}
