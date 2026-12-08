import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const gameUrl = process.env.GAME_URL || 'http://127.0.0.1:8898/index.html';
const server = process.env.GAME_URL ? undefined : spawn('python3', ['-m', 'http.server', '8898', '--bind', '127.0.0.1', '--directory', 'dist'], { stdio: 'ignore' });
const chrome = spawn(process.env.CHROME_BIN || 'chromium', [
  '--headless', '--no-sandbox', '--disable-dev-shm-usage', '--disable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-webgl',
  '--use-gl=angle', '--use-angle=gl-egl', '--remote-debugging-port=9223', '--user-data-dir=/tmp/opencode/isekai-smoke-profile',
  '--window-size=960,540', 'about:blank',
], { stdio: 'ignore' });
const cleanup = () => { try { chrome.kill(); } catch {} try { server?.kill(); } catch {} };
process.on('exit', cleanup);

let ws;
try {
  let pages;
  for (let i = 0; i < 60; i++) {
    try { pages = await (await fetch('http://127.0.0.1:9223/json')).json(); break; } catch { await sleep(250); }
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
  await send('Page.navigate', { url: gameUrl });
  await waitFor(`document.querySelector('[data-a="new"]') && document.getElementById('boot').style.display === 'none'`, 60000);
  const results = {};
  results.title = await evaluate(`document.querySelector('.rpg-game-title')?.textContent`);

  await evaluate(`document.querySelector('[data-a="new"]').click()`);
  await waitFor(`document.querySelector('[data-a="continue"]')`);
  await evaluate(`document.querySelector('[data-a="continue"]').click()`);
  await waitFor(`document.querySelector('[data-a="next"]')`);
  await evaluate(`document.querySelector('[data-a="next"]').click()`);
  await waitFor(`document.querySelector('#creator-basic-skills .rpg-skill-card')`);
  results.skillSelectionStable = await evaluate(`(() => {
    const b = document.querySelectorAll('#creator-basic-skills .rpg-skill-card')[1];
    b.dataset.smokeStable = 'yes'; b.click();
    return document.querySelectorAll('#creator-basic-skills .rpg-skill-card')[1].dataset.smokeStable === 'yes'
      && b.getAttribute('aria-pressed') === 'true';
  })()`);
  await evaluate(`document.querySelector('[data-a="start"]').click()`);
  await waitFor(`document.body.classList.contains('in-game') && document.querySelector('[data-upad-id="attack"]')`, 60000);
  results.gameStarted = true;
  await sleep(1500);
  const townShot = await send('Page.captureScreenshot', { format: 'png' });
  const screenshotPath = '/tmp/opencode/isekai-town.png';
  await mkdir(dirname(screenshotPath), { recursive: true });
  await writeFile(screenshotPath, Buffer.from(townShot.data, 'base64'));
  results.safeSpawnInteract = await evaluate(`document.querySelector('[data-upad-id="interact"] small')?.textContent || ''`);

  results.firstPerson = await evaluate(`document.querySelector('.mui-root').classList.contains('mui-fp') && !document.querySelector('.mui-cam-btn')`);
  await evaluate(`document.querySelector('[data-upad-id="attack"]').click()`);
  await evaluate(`document.querySelector('[data-upad-id="block"]').click()`);
  await evaluate(`document.querySelector('[aria-label="Abrir menú"]').click()`);
  await waitFor(`[...document.querySelectorAll('.mui-sheet button')].some(b => b.textContent.trim() === 'Guardar partida')`);
  await evaluate(`[...document.querySelectorAll('.mui-sheet button')].find(b => b.textContent.trim() === 'Guardar partida').click()`);
  await waitFor(`document.querySelector('[data-slot="1"]')`);
  await evaluate(`document.querySelector('[data-slot="1"]').click()`);
  await sleep(1200);
  results.saved = await evaluate(`document.body.innerText.includes('Partida guardada en ranura 1')`);

  // Coloca una copia de la partida junto a la primera guarida y recarga.
  results.repositioned = await evaluate(`(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('isekai_eternal', 2); r.onsuccess = () => res(r.result); r.onerror = rej; });
    const slot = await new Promise((res, rej) => { const r = db.transaction('saves','readonly').objectStore('saves').get('slot_1'); r.onsuccess = () => res(r.result); r.onerror = rej; });
    if (!slot) return false;
    slot.data.position = [230, 0, -188.2]; slot.data.hp = 9999;
    let hash = 0x811c9dc5;
    const serialized = JSON.stringify(slot.data);
    for (let i = 0; i < serialized.length; i++) { hash ^= serialized.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
    slot.checksum = (hash >>> 0).toString(16).padStart(8, '0');
    await new Promise((res, rej) => { const tx = db.transaction('saves','readwrite'); tx.objectStore('saves').put(slot, 'slot_1'); tx.oncomplete = res; tx.onerror = rej; });
    return true;
  })()`);
  await send('Page.reload', { ignoreCache: true });
  await waitFor(`document.querySelector('[data-a="load"]') && document.getElementById('boot').style.display === 'none'`, 60000);
  await evaluate(`document.querySelector('[data-a="load"]').click()`);
  await waitFor(`document.body.classList.contains('in-game')`, 60000);
  await sleep(800);
  results.dungeonEntranceLabel = await evaluate(`document.querySelector('[data-upad-id="interact"] small')?.textContent || ''`);
  await evaluate(`document.querySelector('[data-upad-id="interact"]').click()`);
  await waitFor(`document.body.innerText.includes('Cueva de los Lobos · Piso 1/3')`, 15000);
  results.dungeonEntered = true;
  await sleep(2000);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile('/tmp/opencode/isekai-dungeon.png', Buffer.from(shot.data, 'base64'));
  await sleep(500);
  results.dungeonExitLabel = await evaluate(`document.querySelector('[data-upad-id="interact"] small')?.textContent || ''`);
  await evaluate(`document.querySelector('[data-upad-id="interact"]').click()`);
  await waitFor(`!document.body.innerText.includes('Cueva de los Lobos · Piso 1/3')`, 15000);
  results.dungeonExited = true;
  results.runtimeErrors = errors;
  console.log(JSON.stringify(results, null, 2));
  if (!results.skillSelectionStable || !results.saved || !results.dungeonEntered || !results.dungeonExited || errors.length) process.exitCode = 1;
} catch (error) {
  console.error(error?.stack || error);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  cleanup();
}
