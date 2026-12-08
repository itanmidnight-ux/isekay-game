// Shared mutable context — avoids circular imports between subsystems.
export const ctx: any = {
  game: null,
  scene: null,
  camera: null,
  renderer: null,
  world: null,
  player: null,
  combat: null,
  audio: null,
  ui: null,
  time: null,
  quests: null,
  inventory: null,
  dialogue: null,
  bus: null,
  save: null,
  fx: null,
  settings: null,
  state: null,
};

export const isTouch = () =>
  ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;
