const paths: Record<string, string> = {
  attack: 'M4 4l5 1 8 9-3 3-9-8z M12 18l6-6 M16 16l4 4 M20 4l-5 1-4 5 M10 15l-6 5',
  heavy: 'm14 2-9 12h6l-1 8 9-12h-6z',
  block: 'M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6z M12 7v10',
  dodge: 'M3 8h13m-4-4 4 4-4 4M7 16h14m-4-4 4 4-4 4',
  jump: 'M6 11l6-6 6 6 M12 5v11 M5 21h14',
  interact: 'M5 13v-2a2 2 0 0 1 4 0V6a2 2 0 0 1 4 0v5h3a3 3 0 0 1 3 3v2l-3 5h-6z',
  door: 'M4 21h16M6 21V4h12v17 M9 21V7l6 2v12 M12 15h1',
  talk: 'M4 5h16v11H9l-5 4z M8 10h8m-8 3h5',
  inventory: 'M5 8h14v13H5z M9 8V5a3 3 0 0 1 6 0v3 M8 13h8v5H8z',
  character: 'M7 20v-3a5 5 0 0 1 10 0v3 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  skills: 'm12 3 2.7 5.6 6.2 1-4.4 4.5 1 6.3-5.5-3-5.5 3 1-6.3-4.4-4.5 6.2-1z',
  quests: 'M6 4h12v16H6z M9 8h6m-6 4h6m-6 4h4',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15m6-12v15',
  craft: 'M3 6h11l5 4-6 1-2-2-7 11-2-2 7-9H3z',
  guild: 'M4 21V6h10l-2 4 2 4H4 M20 21V9',
  reputation: 'M17 9a5 5 0 1 1-10 0 5 5 0 0 1 10 0z M8 13l-2 8 6-3 6 3-2-8',
  settings: 'M4 7h16M4 12h16M4 17h16 M8 5v4m8 1v4m-5 1v4',
  help: 'M9 8a3 3 0 1 1 4 3c-1 1-1 2-1 3m0 3v1 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  resume: 'm8 4 12 8-12 8z',
  save: 'M4 4h13l3 3v13H4z M8 4v6h8V4 M8 20v-6h8v6',
  load: 'M3 7h7l2 3h9l-3 10H3z M12 3v4m-2-2 2 2 2-2',
  exit: 'M11 4H4v16h7 M9 12h12m-4-4 4 4-4 4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  lock: 'M12 3v4m0 10v4M3 12h4m10 0h4 M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0z',
  fullscreen: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  sprint: 'M3 8h9m-5 4h9m-8 4h13m-4-4 4 4-4 4',
};

export function mobileIcon(name: string) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'mui-action-icon');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.65');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name] ?? paths.interact);
  svg.append(path);
  return svg;
}
