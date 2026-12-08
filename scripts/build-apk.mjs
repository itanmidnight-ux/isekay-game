import { execFileSync } from 'node:child_process';
import { access, chmod, cp, copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(root, 'android-apk');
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
  return { apksigner, zipalign };
}

try {
  await mkdir(staging, { recursive: true });
  await mkdir(signingDir, { recursive: true });
  const { apksigner, zipalign } = await compileAndroidHost();
  await mkdir(join(staging, 'assets'));
  await copyFile(join(root, 'dist', 'index.html'), join(staging, 'assets', 'index.html'));
  await copyAuthoredExports(join(root, 'assets'));
  await copyFile(join(root, 'assets', 'Creatures', 'asset-manifest.json'), join(staging, 'assets', 'Creatures', 'asset-manifest.json'));
  await validateAndroidPayload(staging);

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
  run(zipalign, ['-f', '-p', '4', unsigned, aligned]);
  run(apksigner, [
    'sign', '--ks', keystore, '--ks-key-alias', 'isekai-demo',
    '--ks-pass', 'env:ISEKAI_APK_SIGNING_PASSWORD', '--key-pass', 'env:ISEKAI_APK_SIGNING_PASSWORD',
    '--out', signed, aligned,
  ], { env: { ...process.env, ISEKAI_APK_SIGNING_PASSWORD: password } });
  run(apksigner, ['verify', '--verbose', signed]);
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
