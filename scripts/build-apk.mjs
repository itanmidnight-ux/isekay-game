import { execFileSync } from 'node:child_process';
import { access, chmod, cp, copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(root, 'android-apk');
const baseApk = join(android, 'build', 'base.apk');
const output = join(root, 'ISEKAI.apk');
const stagingRoot = await mkdtemp(join(tmpdir(), 'isekai-apk-'));
const staging = join(stagingRoot, 'package');
const unsigned = join(stagingRoot, 'unsigned.apk');
const signed = join(stagingRoot, 'signed.apk');
const aligned = join(stagingRoot, 'aligned.apk');
const signingDir = join(android, 'signing');
const keystore = join(signingDir, 'isekai-demo.keystore');
const password = process.env.ISEKAI_APK_KEY_PASSWORD || 'isekai-demo-local-only';

function run(command, args, options = {}) {
  execFileSync(command, args, { stdio: 'inherit', ...options });
}

async function findExecutable(name) {
  for (const directory of (process.env.PATH || '').split(delimiter)) {
    if (!directory) continue;
    const candidate = join(directory, name);
    try { await access(candidate, constants.X_OK); return candidate; }
    catch { /* try the next PATH entry */ }
  }
  return undefined;
}

async function copyAuthoredExports(sourceDir) {
  for (const entry of await readdir(sourceDir, { withFileTypes: true })) {
    const source = join(sourceDir, entry.name);
    if (!entry.isDirectory()) continue;
    if (entry.name === 'exports') {
      const destination = join(staging, relative(root, source));
      await cp(source, destination, { recursive: true });
    } else {
      await copyAuthoredExports(source);
    }
  }
}

async function validateAndroidPayload(packageDir) {
  const dexPath = join(packageDir, 'classes.dex');
  const dex = await readFile(dexPath);
  if (dex.length < 112 || dex.toString('ascii', 0, 4) !== 'dex\n') {
    throw new Error('El APK no contiene un classes.dex válido.');
  }
  if (!dex.includes(Buffer.from('Lcom/buddyapps/isekai/MainActivity;'))) {
    throw new Error('classes.dex no contiene com.buddyapps.isekai.MainActivity.');
  }
  for (const relativePath of [
    'AndroidManifest.xml', 'resources.arsc', 'assets/index.html',
    'assets/Creatures/asset-manifest.json', 'assets/Creatures/exports/DemonLord.glb',
  ]) {
    const info = await stat(join(packageDir, relativePath));
    if (!info.isFile() || info.size === 0) throw new Error(`Recurso Android vacío o ausente: ${relativePath}`);
  }
}

async function validateApkEntries(apkPath) {
  const apk = await readFile(apkPath);
  let endRecord = -1;
  for (let offset = apk.length - 22; offset >= Math.max(0, apk.length - 0xffff - 22); offset--) {
    if (apk.readUInt32LE(offset) === 0x06054b50) { endRecord = offset; break; }
  }
  if (endRecord < 0) throw new Error('No se encontró el directorio central ZIP del APK.');
  const entries = new Set();
  const count = apk.readUInt16LE(endRecord + 10);
  let cursor = apk.readUInt32LE(endRecord + 16);
  for (let index = 0; index < count; index++) {
    if (apk.readUInt32LE(cursor) !== 0x02014b50) throw new Error('Directorio central ZIP incompleto.');
    const nameLength = apk.readUInt16LE(cursor + 28);
    const extraLength = apk.readUInt16LE(cursor + 30);
    const commentLength = apk.readUInt16LE(cursor + 32);
    entries.add(apk.toString('utf8', cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  for (const required of ['AndroidManifest.xml', 'classes.dex', 'resources.arsc', 'assets/index.html']) {
    if (!entries.has(required)) throw new Error(`El APK final no contiene ${required}.`);
  }
}

function readLength8(buffer, offset) {
  const first = buffer[offset++];
  if (first & 0x80) return { length: ((first & 0x7f) << 8) | buffer[offset++], next: offset };
  return { length: first, next: offset };
}

function patchManifestTargetSdk(buffer, targetSdk) {
  let strings = [];
  for (let offset = 8; offset + 8 <= buffer.length;) {
    const type = buffer.readUInt16LE(offset);
    const headerSize = buffer.readUInt16LE(offset + 2);
    const size = buffer.readUInt32LE(offset + 4);
    if (size < 8 || offset + size > buffer.length) throw new Error('Manifiesto binario Android corrupto.');
    if (type === 0x0001) {
      const count = buffer.readUInt32LE(offset + 8);
      const flags = buffer.readUInt32LE(offset + 16);
      const stringsStart = buffer.readUInt32LE(offset + 20);
      const utf8 = (flags & 0x100) !== 0;
      for (let i = 0; i < count; i++) {
        const relative = buffer.readUInt32LE(offset + headerSize + i * 4);
        let cursor = offset + stringsStart + relative;
        if (utf8) {
          const chars = readLength8(buffer, cursor); cursor = chars.next;
          const bytes = readLength8(buffer, cursor); cursor = bytes.next;
          strings.push(buffer.toString('utf8', cursor, cursor + bytes.length));
        } else {
          let chars = buffer.readUInt16LE(cursor); cursor += 2;
          if (chars & 0x8000) { chars = ((chars & 0x7fff) << 16) | buffer.readUInt16LE(cursor); cursor += 2; }
          strings.push(buffer.toString('utf16le', cursor, cursor + chars * 2));
        }
      }
    }
    offset += size;
  }
  for (let offset = 8; offset + 8 <= buffer.length;) {
    const type = buffer.readUInt16LE(offset);
    const size = buffer.readUInt32LE(offset + 4);
    if (size < 8 || offset + size > buffer.length) throw new Error('Manifiesto binario Android corrupto.');
    if (type === 0x0102) {
      const ext = offset + 16;
      const nameIndex = buffer.readUInt32LE(ext + 4);
      if (strings[nameIndex] === 'uses-sdk') {
        const start = buffer.readUInt16LE(ext + 8);
        const entrySize = buffer.readUInt16LE(ext + 10);
        const count = buffer.readUInt16LE(ext + 12);
        for (let i = 0; i < count; i++) {
          const entry = ext + start + i * entrySize;
          const attrName = strings[buffer.readUInt32LE(entry + 4)];
          if (attrName === 'targetSdkVersion' && buffer[entry + 15] === 0x10) {
            const previous = buffer.readUInt32LE(entry + 16);
            buffer.writeUInt32LE(targetSdk, entry + 16);
            return previous;
          }
        }
      }
    }
    offset += size;
  }
  throw new Error('No se encontró targetSdkVersion tipado en AndroidManifest.xml.');
}

try {
  await mkdir(staging, { recursive: true });
  await mkdir(signingDir, { recursive: true });
  run('unzip', ['-q', baseApk, '-d', staging]);
  await copyFile(join(android, 'build', 'dex', 'classes.dex'), join(staging, 'classes.dex'));
  await copyFile(join(root, 'dist', 'index.html'), join(staging, 'assets', 'index.html'));
  await copyAuthoredExports(join(root, 'assets'));
  await copyFile(join(root, 'assets', 'Creatures', 'asset-manifest.json'), join(staging, 'assets', 'Creatures', 'asset-manifest.json'));
  await validateAndroidPayload(staging);

  const apksigner = await findExecutable('apksigner');
  const zipalign = await findExecutable('zipalign');
  if (!apksigner) {
    const manifestPath = join(staging, 'AndroidManifest.xml');
    const manifest = await readFile(manifestPath);
    const previousTarget = patchManifestTargetSdk(manifest, 28);
    await writeFile(manifestPath, manifest);
    console.warn(`Sin apksigner: targetSdk ${previousTarget} → 28 para permitir firma JAR v1 en Android 11+.`);
  }

  run('zip', ['-q', '-X', '-9', '-r', unsigned, '.'], { cwd: staging });
  try { await stat(keystore); }
  catch {
    run('keytool', [
      '-genkeypair', '-keystore', keystore, '-storepass', password, '-keypass', password,
      '-alias', 'isekai-demo', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
      '-dname', 'CN=ISEKAI Demo Build',
    ]);
  }
  await chmod(keystore, 0o600);
  const input = zipalign ? aligned : unsigned;
  if (zipalign) run(zipalign, ['-f', '-p', '4', unsigned, aligned]);
  if (apksigner) {
    run(apksigner, [
      'sign', '--ks', keystore, '--ks-key-alias', 'isekai-demo',
      '--ks-pass', `pass:${password}`, '--key-pass', `pass:${password}`,
      '--out', signed, input,
    ]);
    run(apksigner, ['verify', '--verbose', '--print-certs', signed]);
  } else {
    run('jarsigner', [
      '-keystore', keystore, '-storepass', password, '-keypass', password,
      '-digestalg', 'SHA-256', '-sigalg', 'SHA256withRSA', '-signedjar', signed,
      input, 'isekai-demo',
    ]);
    run('jarsigner', ['-verify', signed]);
  }
  run('unzip', ['-tq', signed]);
  await validateApkEntries(signed);

  const pending = `${output}.tmp`;
  await copyFile(signed, pending);
  await rename(pending, output);
  run('sha256sum', [output]);
  console.log(`APK creado: ${output}`);
} finally {
  await rm(stagingRoot, { recursive: true, force: true });
}
