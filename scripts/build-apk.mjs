import { execFileSync } from 'node:child_process';
import { access, chmod, cp, copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(root, 'android-apk');
const compact = process.env.ISEKAI_APK_COMPACT === '1';
const output = join(root, compact ? 'ISEKAI-compact.apk' : 'ISEKAI.apk');
const stagingRoot = await mkdtemp(join(tmpdir(), 'isekai-apk-'));
const staging = join(stagingRoot, 'package');
const unsigned = join(stagingRoot, 'unsigned.apk');
const signed = join(stagingRoot, 'signed.apk');
const aligned = join(stagingRoot, 'aligned.apk');
const signingDir = join(android, 'signing');
const keystore = join(signingDir, 'isekai-demo.keystore');
const previousApk = process.env.ISEKAI_PREVIOUS_APK;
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

async function copyWorldDetail() {
  const detail = join(root, 'dist', 'world-detail');
  let manifest;
  try {
    manifest = JSON.parse(await readFile(join(detail, 'manifest.json'), 'utf8'));
  } catch (error) {
    throw new Error('Genera los recursos offline con npm run build:world-detail antes de compilar Vite.', { cause: error });
  }
  const required = [
    ...manifest.materials.flatMap(id => ['albedo', 'normal', 'surface'].flatMap(map =>
      [`${id}-${map}.webp`, `${id}-${map}-mobile.webp`])),
    ...manifest.ambiences.map(id => id + '.ogg'),
  ];
  if (manifest.mobileResolution !== 1024 || ![2048, 4096].includes(manifest.resolution) ||
      manifest.materials.length !== 19 || manifest.ambiences.length !== 6 || new Set(required).size !== 120) {
    throw new Error('El catálogo offline debe tener 114 mapas PBR en dos resoluciones y 6 paisajes sonoros.');
  }
  const destination = join(staging, 'assets', 'world-detail');
  await mkdir(destination, { recursive: true });
  const bake = compact && manifest.resolution > 2048;
  const largeMaps = [];
  for (const file of required) {
    const data = await stat(join(detail, file));
    if (!data.isFile() || data.size <= 0) throw new Error('Recurso offline incompleto: ' + file);
    if (bake && file.endsWith('.webp') && !file.endsWith('-mobile.webp')) largeMaps.push(file);
    else await copyFile(join(detail, file), join(destination, file));
  }
  if (bake) {
    const { prepareAndroidTextures } = await import('./prepare-android-textures.mjs');
    await prepareAndroidTextures(detail, destination, largeMaps);
  }
  if (compact) manifest.resolution = 2048;
  await writeFile(join(destination, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return required.map(file => 'assets/world-detail/' + file);
}

async function validateApkEntries(apkPath, detailFiles) {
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
    const name = apk.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    if (entries.has(name)) throw new Error(`Recurso duplicado en el APK: ${name}`);
    entries.add(name);
    if (name === 'resources.arsc') {
      const local = apk.readUInt32LE(cursor + 42);
      if (apk.readUInt32LE(local) !== 0x04034b50) throw new Error('Cabecera ZIP inválida para resources.arsc.');
      const start = local + 30 + apk.readUInt16LE(local + 26) + apk.readUInt16LE(local + 28);
      if (apk.readUInt16LE(cursor + 10) !== 0 || apk.readUInt16LE(local + 8) !== 0 || start % 4 !== 0) {
        throw new Error('Android requiere resources.arsc sin comprimir y alineado a cuatro bytes.');
      }
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  for (const required of ['AndroidManifest.xml', 'classes.dex', 'resources.arsc', 'assets/index.html', ...detailFiles]) {
    if (!entries.has(required)) throw new Error(`El APK final no contiene ${required}.`);
  }
}

async function compileAndroidHost() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  const buildTools = process.env.ISEKAI_ANDROID_BUILD_TOOLS || (sdk && join(sdk, 'build-tools', '34.0.0'));
  const platform = process.env.ISEKAI_ANDROID_JAR || (sdk && join(sdk, 'platforms', 'android-34', 'android.jar'));
  if (!buildTools || !platform) {
    throw new Error('Configura ANDROID_HOME con la plataforma Android 34 y Build Tools 34.0.0.');
  }
  const aapt2 = join(buildTools, 'aapt2');
  const d8 = join(buildTools, 'd8');
  const apksigner = join(buildTools, 'apksigner');
  const zipalign = join(buildTools, 'zipalign');
  await Promise.all([aapt2, d8, apksigner, zipalign].map(path => access(path, constants.X_OK)));
  await access(platform, constants.R_OK);
  const ecj = process.env.ISEKAI_ECJ_JAR;
  const javac = process.env.JAVA_HOME
    ? join(process.env.JAVA_HOME, 'bin', 'javac')
    : await findExecutable('javac');
  if (!ecj && !javac) throw new Error('Instala un JDK con javac o configura ISEKAI_ECJ_JAR.');

  const app = Object.fromEntries((await readFile(join(android, 'app.properties'), 'utf8'))
    .trim().split(/\r?\n/).map(line => line.split('=')));
  const classes = join(stagingRoot, 'classes');
  const resources = join(stagingRoot, 'resources.zip');
  const resourceApk = join(stagingRoot, 'resources.apk');
  await mkdir(classes);
  run(aapt2, ['compile', '--dir', join(android, 'res'), '-o', resources]);
  run(aapt2, [
    'link', '-o', resourceApk, '-I', platform, '--manifest', join(android, 'AndroidManifest.xml'),
    '--min-sdk-version', app.minSdk, '--target-sdk-version', '34',
    '--version-code', app.versionCode, '--version-name', app.versionName, resources,
  ]);
  const javaArgs = ['-source', '8', '-target', '8', '-bootclasspath', platform, '-d', classes,
    join(android, 'java', 'com', 'buddyapps', 'isekai', 'MainActivity.java')];
  if (ecj) run('java', ['-jar', ecj, '-nowarn', ...javaArgs]);
  else run(javac, javaArgs);
  run(d8, ['--lib', platform, '--min-api', app.minSdk, '--output', staging,
    join(classes, 'com', 'buddyapps', 'isekai', 'MainActivity.class')]);
  run('unzip', ['-q', resourceApk, '-d', staging]);
  return { aapt2, apksigner, zipalign };
}

try {
  await mkdir(staging, { recursive: true });
  await mkdir(signingDir, { recursive: true });
  const { aapt2, apksigner, zipalign } = await compileAndroidHost();
  await mkdir(join(staging, 'assets'));
  await copyFile(join(root, 'dist', 'index.html'), join(staging, 'assets', 'index.html'));
  await copyFile(join(root, 'dist', 'manifest.webmanifest'), join(staging, 'assets', 'manifest.webmanifest'));
  await copyAuthoredExports(join(root, 'assets'));
  await copyFile(join(root, 'assets', 'Creatures', 'asset-manifest.json'), join(staging, 'assets', 'Creatures', 'asset-manifest.json'));
  const detailFiles = await copyWorldDetail();
  await validateAndroidPayload(staging);

  run('zip', ['-q', '-X', '-9', '-r', unsigned, '.', '-x', 'resources.arsc', 'assets/world-detail/*.webp', 'assets/world-detail/*.ogg'], { cwd: staging });
  run('zip', ['-q', '-X', '-0', '-r', unsigned, 'assets/world-detail', '-i', '*.webp', '*.ogg'], { cwd: staging });
  run('zip', ['-q', '-X', '-0', unsigned, 'resources.arsc'], { cwd: staging });
  try { await stat(keystore); }
  catch (error) {
    if (error.code !== 'ENOENT' || previousApk) throw error;
    run('keytool', [
      '-genkeypair', '-keystore', keystore, '-storepass', password, '-keypass', password,
      '-alias', 'isekai-demo', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
      '-dname', 'CN=ISEKAI Demo Build',
    ]);
  }
  await chmod(keystore, 0o600);
  run(zipalign, ['-f', '-p', '4', unsigned, aligned]);
  run(apksigner, [
    'sign', '--ks', keystore, '--ks-key-alias', 'isekai-demo',
    '--ks-pass', 'env:ISEKAI_APK_SIGNING_PASSWORD', '--key-pass', 'env:ISEKAI_APK_SIGNING_PASSWORD',
    '--out', signed, aligned,
  ], { env: { ...process.env, ISEKAI_APK_SIGNING_PASSWORD: password } });
  run(apksigner, ['verify', '--verbose', signed]);
  run(zipalign, ['-c', '-p', '4', signed]);
  run('unzip', ['-tq', signed]);
  const badging = execFileSync(aapt2, ['dump', 'badging', signed], { encoding: 'utf8' });
  if (!badging.includes("package: name='com.buddyapps.isekai'") ||
      !badging.includes("launchable-activity: name='com.buddyapps.isekai.MainActivity'")) {
    throw new Error('El APK no declara el paquete y la actividad de inicio esperados.');
  }
  if (previousApk) {
    const certificate = path => execFileSync(apksigner, ['verify', '--print-certs', path], { encoding: 'utf8' })
      .match(/^Signer #1 certificate SHA-256 digest: ([a-f0-9]+)$/m)?.[1];
    const previousCertificate = certificate(previousApk);
    if (!previousCertificate || certificate(signed) !== previousCertificate) {
      throw new Error('La firma no coincide con el APK publicado. Android rechazaría la actualización.');
    }
  }
  await validateApkEntries(signed, detailFiles);
  if (process.env.ISEKAI_STRICT_QUALITY === '1') {
    run('python3', [join(root, 'scripts', 'quality-budget.py'), signed, ...(compact ? ['--compact'] : [])]);
  }
  const size = (await stat(signed)).size;
  if (size <= 100_000_000) throw new Error(`La edición offline requiere más de 100 MB. APK: ${size} bytes.`);
  console.log(`Tamaño verificado: ${(size / 1_000_000).toFixed(2)} MB.`);

  const pending = `${output}.tmp`;
  await copyFile(signed, pending);
  await rename(pending, output);
  run('sha256sum', [output]);
  console.log(`APK creado: ${output}`);
} finally {
  await rm(stagingRoot, { recursive: true, force: true });
}
