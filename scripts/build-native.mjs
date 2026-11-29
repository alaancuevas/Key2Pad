// Build the native addon against the headers of the installed Electron.
// Needs vendor/ViGEmClient/build/Release/ViGEmClient.lib (npm run build:vigem).

import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)

if (process.platform !== 'win32') {
  console.error('The native addon only builds on Windows.')
  process.exit(1)
}

const lib = join(root, 'vendor', 'ViGEmClient', 'build', 'Release', 'ViGEmClient.lib')
if (!existsSync(lib)) {
  console.error('ViGEmClient.lib not found. Run: npm run build:vigem')
  process.exit(1)
}

const electronVersion = require('electron/package.json').version
const nodeGyp = require.resolve('node-gyp/bin/node-gyp.js')

console.log(`Building key2pad_native for Electron ${electronVersion}`)
execFileSync(
  process.execPath,
  [nodeGyp, 'rebuild', `--target=${electronVersion}`, '--arch=x64', '--dist-url=https://electronjs.org/headers'],
  { cwd: root, stdio: 'inherit' }
)
