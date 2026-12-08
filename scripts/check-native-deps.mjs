import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';

const require = createRequire(import.meta.url);
const platform = process.platform;
const arch = process.arch;
const libc = platform === 'linux' && process.report?.getReport().header.glibcVersionRuntime ? 'gnu' : 'musl';
const rollupPackage = platform === 'linux'
  ? `@rollup/rollup-linux-${arch}-${libc}`
  : platform === 'darwin' ? `@rollup/rollup-darwin-${arch}`
    : platform === 'win32' ? `@rollup/rollup-win32-${arch}-msvc` : '';
const esbuildArch = arch === 'x64' ? 'x64' : arch === 'arm64' ? 'arm64' : arch;
const esbuildPlatform = platform === 'win32' ? 'win32' : platform;
const esbuildPackage = `@esbuild/${esbuildPlatform}-${esbuildArch}`;
const lock = JSON.parse(readFileSync(resolve(process.cwd(), 'package-lock.json'), 'utf8'));
const expected = new Map([
  [rollupPackage, lock.packages[`node_modules/${rollupPackage}`]?.version],
  [esbuildPackage, lock.packages[`node_modules/${esbuildPackage}`]?.version],
]);
const missing = [];
for (const [name, version] of expected) {
  if (!name || !version) continue;
  try {
    const packagePath = require.resolve(`${name}/package.json`);
    const pkg = JSON.parse(readFileSync(packagePath, 'utf8'));
    const binary = pkg.main ?? pkg.bin ?? (name.startsWith('@esbuild/') ? 'bin/esbuild' : undefined);
    const binaryPath = typeof binary === 'string' ? resolve(dirname(packagePath), binary) : '';
    if (pkg.version !== version || !binaryPath || !existsSync(binaryPath)) missing.push(`${name}@${version}`);
  } catch {
    missing.push(`${name}@${version}`);
  }
}

console.log(`Runtime: ${platform}/${arch}${platform === 'linux' ? ` (${libc})` : ''}`);
if (missing.length) {
  console.error(`Missing native optional package${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}`);
  console.error('Install from the repository root with: npm ci --include=optional');
  console.error('If the registry is unavailable, reconnect and retry; do not copy native binaries from another OS or CPU architecture.');
  process.exitCode = 1;
} else {
  console.log(`Native packages ready: ${rollupPackage}, ${esbuildPackage}`);
}
