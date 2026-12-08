// Bake the same 2048px canvas pixels that Android Ultra uploads at runtime.
import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const resolution = 2048;
const encode = `
import sys
from PIL import Image
size = int(sys.argv[1])
rgba = Image.frombytes("RGBA", (size, size), sys.stdin.buffer.read())
assert rgba.getextrema()[3] == (255, 255)
rgb = rgba.convert("RGB")
rgb.save(sys.argv[2], "WEBP", lossless=True, method=4)
with Image.open(sys.argv[2]) as result:
    assert result.tobytes() == rgb.tobytes(), sys.argv[2]
`;

export async function prepareAndroidTextures(source, destination, files) {
  const allow = new Set(files);
  const done = new Set();
  const profile = await mkdtemp(join(tmpdir(), 'isekai-textures-'));
  const html = `<!doctype html><script>
    (async () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = ${resolution};
      const context = canvas.getContext('2d');
      const files = ${JSON.stringify(files)};
      for (const file of files) {
        const image = new Image();
        image.src = '/source/' + file;
        await image.decode();
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        const response = await fetch('/output/' + file, { method: 'POST', body: pixels });
        if (!response.ok) throw Error(file + ': ' + await response.text());
      }
      await fetch('/done', { method: 'POST' });
    })().catch(error => fetch('/error', { method: 'POST', body: String(error) }));
  </script>`;
  let finish, fail;
  const completed = new Promise((resolve, reject) => { finish = resolve; fail = reject; });
  const server = createServer(async (request, response) => {
    const [, route, file] = request.url.split('/');
    try {
      if (!route) {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } else if (route === 'source' && allow.has(file)) {
        response.setHeader('Content-Type', 'image/webp');
        await pipeline(createReadStream(join(source, file)), response);
      } else if (route === 'output' && request.method === 'POST' && allow.has(file)) {
        const encoder = spawn('python3', ['-c', encode, String(resolution), join(destination, file)],
          { stdio: ['pipe', 'ignore', 'inherit'] });
        const encoded = new Promise((resolve, reject) => {
          encoder.once('error', reject);
          encoder.once('close', code => code === 0 ? resolve() : reject(new Error('WebP: ' + file)));
        });
        await Promise.all([pipeline(request, encoder.stdin), encoded]);
        done.add(file);
        response.end('ok');
      } else if (route === 'done' && done.size === allow.size) {
        response.end('ok');
        finish();
      } else if (route === 'error') {
        let reason = '';
        for await (const chunk of request) reason += chunk;
        throw new Error(reason);
      } else {
        response.writeHead(404).end();
      }
    } catch (error) {
      response.destroy();
      fail(error);
    }
  });
  let browser;
  const timeout = setTimeout(() => fail(new Error('Android texture generation timed out')), 600_000);
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    browser = spawn(process.env.CHROME_BIN || 'chromium', [
      '--headless', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu',
      '--force-color-profile=srgb', `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`,
    ], { stdio: 'ignore' });
    browser.once('error', fail);
    browser.once('exit', code => fail(new Error('Chromium exited during texture generation: ' + code)));
    await completed;
    console.log(`Texturas Android verificadas píxel a píxel: ${done.size} mapas de ${resolution} px.`);
  } finally {
    clearTimeout(timeout);
    if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
      const closed = new Promise(resolve => browser.once('close', resolve));
      browser.kill();
      await closed;
    }
    server.closeAllConnections();
    server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
  }
}
