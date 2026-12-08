import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createServer } from 'node:http';

const profile = await mkdtemp('/tmp/isekai-smoke-');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let gameUrl = process.env.GAME_URL;
let server;
if (!gameUrl) {
  const html = await readFile('dist/index.html');
  const manifest = await readFile('dist/manifest.webmanifest');
  server = createServer(async (request, response) => {
    if (request.url?.split('?')[0] === '/index.html') response.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    else if (request.url === '/manifest.webmanifest') response.writeHead(200, { 'Content-Type': 'application/manifest+json' }).end(manifest);
    else if (/^\/world-detail\/[a-z_]+(?:-(?:albedo|normal|surface)(?:-mobile)?\.webp|\.ogg)$/.test(request.url)) {
      try {
        const asset = await readFile('dist' + request.url);
        response.writeHead(200, { 'Content-Type': request.url.endsWith('.webp') ? 'image/webp' : 'audio/ogg' }).end(asset);
      } catch {
        response.writeHead(404).end();
      }
    } else response.writeHead(404).end();
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  gameUrl = `http://127.0.0.1:${server.address().port}/index.html`;
}
const chrome = spawn(process.env.CHROME_BIN || 'chromium', [
  '--headless', '--no-sandbox', '--disable-dev-shm-usage', '--disable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-webgl',
  '--use-gl=angle', '--use-angle=gl-egl', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--window-size=960,540', 'about:blank',
], { stdio: 'ignore' });
const cleanup = () => { try { chrome.kill(); } catch {} try { server?.close(); } catch {} };
process.on('exit', cleanup);

let ws;
try {
  let pages;
  for (let i = 0; i < 60; i++) {
    try {
      const [port] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
      pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      break;
    } catch { await sleep(250); }
  }
  if (!pages) throw new Error('CDP no disponible');
  const page = pages.find(p => p.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
    }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args?.map(a => a.value || a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  const waitFor = async (expression, timeout = 35000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await evaluate(`!!(${expression})`)) return;
      await sleep(250);
    }
    const body = await evaluate(`document.body.innerText.slice(-1800)`).catch(() => '');
    throw new Error('Timeout: ' + expression + '\nDOM: ' + body + '\nErrores: ' + errors.join('\n'));
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const measureQuality = process.env.ISEKAI_QUALITY_AUDIT === '1';
  const targetUrl = new URL(gameUrl);
  if (measureQuality) targetUrl.searchParams.set('quality-audit', process.env.ISEKAI_AUDIT_TIER || '1');
  await send('Page.navigate', { url: targetUrl.href });
  await waitFor(`document.querySelector('[data-a="new"]') && document.getElementById('boot').style.display === 'none'`, 60000);
  const touch = async (selector) => {
    const touchPoint = await evaluate(`(() => {
      const bounds = document.querySelector('${selector}').getBoundingClientRect();
      return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    })()`);
    const start = send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touchPoint] });
    const end = send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await Promise.all([start, end]);
  };

  const results = {};
  const combatHidden = `document.querySelector('.mui-touch').hidden && document.querySelector('.mui-touch').inert
    && document.querySelector('[data-upad-id="attack"]').getBoundingClientRect().width === 0`;
  results.lobbyHidesCombat = await evaluate(combatHidden);
  results.title = await evaluate(`document.querySelector('.rpg-game-title')?.textContent`);

  await mkdir('/tmp/opencode', { recursive: true });
  await sleep(350);
  const lobbyShot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile('/tmp/opencode/isekai-lobby.png', Buffer.from(lobbyShot.data, 'base64'));
  await evaluate(`document.querySelector('[data-a="new"]').click()`);
  await waitFor(`document.querySelector('[data-a="continue"]')`);
  results.introHidesCombat = await evaluate(combatHidden);
  await evaluate(`document.querySelector('[data-a="continue"]').click()`);
  await waitFor(`document.querySelector('[data-a="next"]')`);
  results.reincarnationHidesCombat = await evaluate(combatHidden);
  await evaluate(`document.querySelector('[data-a="next"]').click()`);
  await waitFor(`document.querySelector('#creator-basic-skills .rpg-skill-card')`);
  results.creatorHidesCombat = await evaluate(combatHidden);
  results.skillSelectionStable = await evaluate(`(() => {
    const b = document.querySelectorAll('#creator-basic-skills .rpg-skill-card')[1];
    b.dataset.smokeStable = 'yes'; b.click();
    return document.querySelectorAll('#creator-basic-skills .rpg-skill-card')[1].dataset.smokeStable === 'yes'
      && b.getAttribute('aria-pressed') === 'true';
  })()`);
  await evaluate(`document.querySelector('details.rpg-pool--advanced summary').click()`);
  await waitFor(`document.querySelector('#creator-advanced-skills article.rpg-skill-card')`);
  results.advancedIsReference = await evaluate(`!document.querySelector('#creator-advanced-skills button')`);
  await evaluate(`document.querySelector('details.rpg-pool--advanced summary').click()`);
  await waitFor(`document.querySelector('[data-creator-preview]')?.width > 100`);
  const previewBounds = await evaluate(`(() => {
    const preview = document.querySelector('[data-creator-preview]');
    const box = preview.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 };
  })()`);
  const initialAvatar = await send('Page.captureScreenshot', { format: 'png', clip: previewBounds });
  await evaluate(`(() => {
    const preview = document.querySelector('[data-creator-preview]');
    preview.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  })()`);
  const rotatedAvatar = await send('Page.captureScreenshot', { format: 'png', clip: previewBounds });
  results.avatarRotates = initialAvatar.data !== rotatedAvatar.data;
  const creatorShot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile('/tmp/opencode/isekai-creator.png', Buffer.from(creatorShot.data, 'base64'));
  await evaluate(`document.querySelector('[data-a="start"]').click()`);
  await waitFor(`document.body.classList.contains('in-game') && document.querySelector('[data-upad-id="attack"]')`, 60000);
  results.gameStarted = true;
  await waitFor(`[...document.querySelectorAll('.mui-upad-btn')].length >= 6 &&
    [...document.querySelectorAll('.mui-upad-btn')].every(button =>
      button.querySelector('svg') && button.getAttribute('aria-label') && !button.textContent.trim())`);
  const requireDetail = process.env.ISEKAI_REQUIRE_DETAIL === '1';
  if (requireDetail) {
    const suffix = measureQuality && process.env.ISEKAI_AUDIT_TIER === 'ultra' ? '' : '-mobile';
    const maps = ['albedo', 'normal', 'surface'].map(kind => `aldoria-${kind}${suffix}.webp`);
    await waitFor(`${JSON.stringify(maps)}.every(name =>
      performance.getEntriesByType('resource').some(entry => entry.name.endsWith('/world-detail/' + name) && entry.decodedBodySize > 0))`, 60000);
    results.offlineTerrainLoaded = true;
  }
  await waitFor(`!document.querySelector('.mui-touch').hidden && !document.querySelector('.mui-touch').inert`);
  await sleep(1500);
  if (measureQuality) {
    await sleep(4500);
    const measurement = await evaluate(`new Promise(resolve => {
      let start, frames = 0;
      const step = now => {
        start ??= now;
        if (now - start >= 7000) {
          const audit = window.qualityAudit();
          resolve({ ...audit, sampleFps: frames * 1000 / (now - start),
            primitives: audit.primitives.length, incompleteMaterials: audit.incompleteMaterials.length });
        } else { frames++; requestAnimationFrame(step); }
      };
      requestAnimationFrame(step);
    })`);
    await evaluate('window.qualityAuditView(846, 405, Math.PI / 2, 17.2)');
    await sleep(6500);
    const rendering = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile('/tmp/opencode/isekai-quality-render.png', Buffer.from(rendering.data, 'base64'));
    const regions = {};
    if (process.env.ISEKAI_AUDIT_REGIONS === '1') {
      for (const { id, center: [x, z] } of await evaluate('window.qualityAuditRegions()')) {
        await evaluate(`window.qualityAuditView(${x}, ${z}, 0, 12)`);
        await sleep(3500);
        const audit = await evaluate('window.qualityAudit()');
        regions[id] = { meshes: audit.meshes, primitives: audit.primitives.length, materialIssues: audit.materialIssues };
        if (audit.meshes <= 1 || Object.keys(audit.materialIssues).some(issue => issue !== 'ShaderMaterial / procedural-atmosphere')) {
          process.exitCode = 1;
        }
      }
    }
    console.log(JSON.stringify({ measurement, regions, runtimeErrors: errors }, null, 2));
    if (errors.length) process.exitCode = 1;
  } else {
  const townShot = await send('Page.captureScreenshot', { format: 'png' });
  const screenshotPath = '/tmp/opencode/isekai-town.png';
  await mkdir(dirname(screenshotPath), { recursive: true });
  await writeFile(screenshotPath, Buffer.from(townShot.data, 'base64'));
  results.safeSpawnInteract = await evaluate(`document.querySelector('[data-upad-id="interact"]')?.getAttribute('aria-label') || ''`);

  results.firstPerson = await evaluate(`document.querySelector('.mui-root').classList.contains('mui-fp') && !document.querySelector('.mui-cam-btn')`);
  const manaText = 'document.querySelector(".mui-bar-mp")?.getAttribute("aria-valuenow")';
  const initialMana = await evaluate(manaText);
  await touch('.mui-upad-skill:not([data-empty])');
  await waitFor(`Number(${manaText}) < Number(${JSON.stringify(initialMana)})`);
  results.castConsumesMana = true;
  await touch('.mui-upad-skill[data-empty]');
  await waitFor(`document.querySelector('[aria-label="Cerrar Elegir habilidad"]')?.getBoundingClientRect().width > 0`);
  results.skillPickerHidesCombat = await evaluate(combatHidden);
  await touch('[aria-label="Cerrar Elegir habilidad"]');
  await waitFor(`!(${combatHidden})`);
  await touch('[data-upad-id="attack"]');
  await sleep(900);
  await touch('[data-upad-id="heavy"]');
  await sleep(1150);
  await touch('[data-upad-id="block"]');
  results.attackButtonsReleased = await evaluate(`[...document.querySelectorAll('[data-upad-id="attack"],[data-upad-id="heavy"],[data-upad-id="block"]')].every(btn => btn.getAttribute('aria-pressed') === 'false')`);
  await evaluate(`document.querySelector('[aria-label="Abrir mapa mundial"]').click()`);
  results.mapHidesCombat = await evaluate(combatHidden);
  await waitFor(`document.querySelector('.mui-map-canvas')?.getContext('2d').getImageData(200, 200, 1, 1).data[3] === 255`);
  await evaluate(`document.querySelector('[aria-label="Centrar en jugador"]').click()`);
  await waitFor(`document.querySelector('.mui-touch').inert`);
  results.mapCenter = await evaluate(`document.querySelector('.mui-map-zoom-value')?.textContent === '200%'`);
  await evaluate(`document.querySelector('[aria-label="Ver todo el mundo"]').click()`);
  const mapShot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile('/tmp/opencode/isekai-map.png', Buffer.from(mapShot.data, 'base64'));
  await evaluate(`document.querySelector('[aria-label="Abrir menú"]').click()`);
  await waitFor(`[...document.querySelectorAll('.mui-sheet button')].some(b => b.getAttribute('aria-label') === 'Guardar partida')`);
  await waitFor(`document.querySelectorAll('.mui-menu-icon').length === 14 &&
    [...document.querySelectorAll('.mui-menu-icon')].every(button =>
      button.querySelector('svg') && button.getAttribute('aria-label') && !button.textContent.trim())`);
  await waitFor(`[...document.querySelectorAll('.mui-menu-icon')].every(button => {
    const { width, height } = button.getBoundingClientRect();
    return width >= 48 && Math.abs(width - height) < 1 && parseFloat(getComputedStyle(button).borderTopWidth) > 0;
  })`);
  await evaluate(`[...document.querySelectorAll('.mui-sheet button')].find(b => b.getAttribute('aria-label') === 'Guardar partida').click()`);
  await waitFor(`document.body.innerText.includes('Partida guardada en ranura 1')`);
  results.saved = true;
  results.pauseHidesCombat = await evaluate(combatHidden);
  const pauseClock = await evaluate(`document.querySelector('.mui-world-status').textContent`);
  await sleep(1700);
  results.pauseFreezesClock = pauseClock === await evaluate(`document.querySelector('.mui-world-status').textContent`);
  const pauseShot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile('/tmp/opencode/isekai-pause.png', Buffer.from(pauseShot.data, 'base64'));
  await evaluate(`document.querySelector('[aria-label="Cerrar Menú"]').click()`);
  await waitFor(`!(${combatHidden})`);
  await touch('[aria-label="Abrir menú"]');
  await waitFor(`document.querySelector('.mui-menu-icon[aria-label="Inventario"]')?.getBoundingClientRect().width > 0`);
  await evaluate(`document.querySelector('.mui-menu-icon[aria-label="Inventario"]').click()`);
  await waitFor(`document.querySelector('[aria-label="Cerrar Inventario"]')?.getBoundingClientRect().width > 0`);
  results.inventoryHidesCombat = await evaluate(combatHidden);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
  await waitFor(`!(${combatHidden})`);
  results.escapeRestoresCombat = true;
  await send('Emulation.setDeviceMetricsOverride', { width: 540, height: 960, deviceScaleFactor: 1, mobile: true });
  await waitFor(`!document.querySelector('.mui-rotate-hint').hidden`);
  results.rotatePromptHidesCombat = await evaluate(combatHidden);
  await touch('.mui-rotate-hint button');
  await waitFor(`!(${combatHidden})`);
  await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: true });

  const loadAt = async (position, rotation, gold) => {
    await evaluate(`(async () => {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('isekai_eternal', 2);
        r.onsuccess = () => res(r.result); r.onerror = rej;
      });
      const slot = await new Promise((res, rej) => {
        const r = db.transaction('saves','readonly').objectStore('saves').get('slot_1');
        r.onsuccess = () => res(r.result); r.onerror = rej;
      });
      if (!slot) throw new Error('Falta el guardado de la prueba');
      if (!slot.data && slot.codec === 'gzip') {
        const stream = new Blob([slot.payload]).stream().pipeThrough(new DecompressionStream('gzip'));
        slot.data = await new Response(stream).json();
        delete slot.codec;
        delete slot.payload;
      }
      slot.data.position = ${JSON.stringify(position)};
      slot.data.rotation = ${rotation};
      if (${gold !== undefined}) slot.data.gold = ${gold ?? 0};
      let hash = 0x811c9dc5;
      const serialized = JSON.stringify(slot.data);
      for (let i = 0; i < serialized.length; i++) { hash ^= serialized.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
      slot.checksum = (hash >>> 0).toString(16).padStart(8, '0');
      await new Promise((res, rej) => {
        const tx = db.transaction('saves','readwrite');
        tx.objectStore('saves').put(slot, 'autosave');
        tx.oncomplete = res; tx.onerror = rej;
      });
      db.close();
    })()`);
    await send('Page.reload', { ignoreCache: true });
    await waitFor(`document.querySelector('[data-a="load"]') && document.getElementById('boot').style.display === 'none'`, 60000);
    await evaluate(`document.querySelector('[data-a="load"]').click()`);
    await waitFor(`document.body.classList.contains('in-game')`, 60000);
  };
  const interactButton = '[data-upad-id="interact"]';
  const interactLabel = `document.querySelector('${interactButton}')?.getAttribute('aria-label')`;
  const touchInteract = () => touch(interactButton);

  // Entrada occidental del gremio de Aldoria, de frente a la puerta.
  await loadAt([15.4, 0, 13], Math.PI / 2);
  await waitFor(`${interactLabel} === 'Abrir puerta'`);
  await touchInteract();
  await waitFor(`${interactLabel}?.startsWith('Entrar en Gremio')`);
  await touchInteract();
  await waitFor(`${interactLabel} === 'Abrir puerta de salida'`);
  await touchInteract();
  await waitFor(`${interactLabel} === 'Salir al mundo abierto'`);
  await touchInteract();
  await waitFor(`${interactLabel}?.startsWith('Entrar en Gremio')`);
  results.guildDoorRoundTrip = true;

  await loadAt([14.2, 0, 8.4], 2.19, 30);
  await waitFor(`${interactLabel} === 'Hablar con Inés Molinera'`);
  const marketShot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile('/tmp/opencode/isekai-market.png', Buffer.from(marketShot.data, 'base64'));
  await touchInteract();
  await waitFor(`document.body.innerText.includes('Comprar pan y raciones')`);
  results.dialogueHidesCombat = await evaluate(combatHidden);
  await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Comprar pan y raciones').click()`);
  await waitFor(`[...document.querySelectorAll('.mui-card-title')].some(node => node.textContent === 'Pan Duro')`);
  await evaluate(`[...document.querySelectorAll('.mui-card-title')].find(node => node.textContent === 'Pan Duro').closest('.mui-card').querySelector('button').click()`);
  await waitFor(`document.body.innerText.includes('Comprado: Pan Duro')`);
  results.bakeryPurchase = true;

  const takeShot = async (name) => {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(`/tmp/opencode/isekai-${name}.png`, Buffer.from(shot.data, 'base64'));
  };
  // Looking down Aldoria's main street from the inside approach to its south gate.
  await loadAt([0, 0, 68], Math.PI);
  await sleep(1400);
  await takeShot('aldoria-avenue');

  // Open a house from the street, then check the door again from the furnished room.
  const visitHome = async (position, rotation, label, photo) => {
    await loadAt(position, rotation);
    await waitFor(`${interactLabel} === 'Abrir puerta'`);
    await touchInteract();
    await waitFor(`${interactLabel} === ${JSON.stringify('Entrar en ' + label)}`);
    await touchInteract();
    await waitFor(`${interactLabel} === 'Abrir puerta de salida'`);
    await sleep(850);
    await takeShot(photo);
    await touchInteract();
    await waitFor(`${interactLabel} === 'Salir al mundo abierto'`);
    await touchInteract();
    await waitFor(`${interactLabel} === ${JSON.stringify('Entrar en ' + label)}`);
  };
  await visitHome([-30.2, 0, 47], -Math.PI / 2, 'Casa', 'aldoria-home');
  results.capitalHome = true;
  await visitHome([-141.7, 0, -282], -Math.PI / 2, 'Casa de la tejedora', 'lino-home');
  results.villageHome = true;

  await loadAt([87.4, 0, 22.7], Math.PI, 30);
  await waitFor(`${interactLabel} === 'Hablar con Maela del Camino'`);
  await takeShot('caravan');
  await touchInteract();
  await waitFor(`document.body.innerText.includes('Ayudar con la entrega')`);
  await evaluate(`[...document.querySelectorAll('.mui-dialogue button')].find(b => b.textContent.startsWith('Viajar')).click()`);
  await waitFor(`${interactLabel} === 'Bajar de la caravana'`);
  await touchInteract();
  await waitFor(`${interactLabel} === 'Hablar con Maela del Camino'`);
  results.caravanBoarding = true;

  await loadAt([230, 0, -188.2], Math.PI);
  await waitFor(`${interactLabel}?.startsWith('Entrar: Cueva de los Lobos')`);
  results.dungeonEntranceLabel = await evaluate(`document.querySelector('[data-upad-id="interact"]')?.getAttribute('aria-label') || ''`);
  await touchInteract();
  await waitFor(`document.body.innerText.includes('Cueva de los Lobos · Piso 1/3')`, 15000);
  results.dungeonEntered = true;
  if (requireDetail) {
    await waitFor(`performance.getEntriesByType('resource').some(entry =>
      entry.name.endsWith('/world-detail/cavern.ogg') && entry.decodedBodySize > 0)`, 30000);
    results.offlineSoundscapeLoaded = true;
  }
  await sleep(2000);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile('/tmp/opencode/isekai-dungeon.png', Buffer.from(shot.data, 'base64'));
  // El portal de salida está al oeste del punto de entrada.
  const moveLeft = { key: 'a', code: 'KeyA' };
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...moveLeft });
  try {
    await waitFor(`${interactLabel} === 'Salir de la mazmorra'`, 15000);
  } finally {
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...moveLeft });
  }
  results.dungeonExitLabel = await evaluate(`document.querySelector('[data-upad-id="interact"]')?.getAttribute('aria-label') || ''`);
  await touchInteract();
  await waitFor(`${interactLabel}?.startsWith('Entrar: Cueva de los Lobos')`, 15000);
  results.dungeonExited = true;
  results.runtimeErrors = errors;
  console.log(JSON.stringify(results, null, 2));
  if (!results.caravanBoarding || !results.castConsumesMana || !results.skillPickerHidesCombat || !results.mapHidesCombat || !results.pauseHidesCombat || !results.pauseFreezesClock || !results.inventoryHidesCombat || !results.escapeRestoresCombat || !results.rotatePromptHidesCombat || !results.dialogueHidesCombat || !results.lobbyHidesCombat || !results.introHidesCombat || !results.reincarnationHidesCombat || !results.creatorHidesCombat || !results.advancedIsReference || !results.avatarRotates || !results.capitalHome || !results.villageHome || !results.skillSelectionStable || !results.attackButtonsReleased || !results.mapCenter || !results.saved || !results.guildDoorRoundTrip || !results.bakeryPurchase || !results.dungeonEntered || !results.dungeonExited || errors.length) process.exitCode = 1;
  }
} catch (error) {
  console.error(error?.stack || error);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  cleanup();
  await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
