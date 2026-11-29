// Fetch the third-party driver installers that Key2Pad bundles.
//
// The installers are not kept in git. Each one is downloaded from its
// official release and accepted only if its SHA-256 matches the pinned value.
// Run with: npm run fetch-drivers

import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const targetDir = join(root, 'resources', 'drivers')

export const DRIVERS = [
  {
    file: 'ViGEmBus_Setup.exe',
    url: 'https://github.com/nefarius/ViGEmBus/releases/download/v1.22.0/ViGEmBus_1.22.0_x64_x86_arm64.exe',
    sha256: '89220a7865076b342892f98865f3499fb7c4cfd673159e89d352c360fd014c6a'
  },
  {
    file: 'HidHide_Setup.exe',
    url: 'https://github.com/nefarius/HidHide/releases/download/v1.5.230.0/HidHide_1.5.230_x64.exe',
    sha256: 'f4bbbcb82e6258641b887c74bc81c4c5f66e4aa811808dfc304347687b7605f6'
  }
]

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

async function existingMatches(path, expected) {
  try {
    return sha256(await readFile(path)) === expected
  } catch {
    return false
  }
}

async function fetchDriver({ file, url, sha256: expected }) {
  const dest = join(targetDir, file)
  if (await existingMatches(dest, expected)) {
    console.log(`ok       ${file} (already present, hash verified)`)
    return
  }

  console.log(`download ${file}`)
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status} from ${url}`)
  const buf = Buffer.from(await res.arrayBuffer())

  const actual = sha256(buf)
  if (actual !== expected) {
    throw new Error(`${file}: SHA-256 mismatch\n  expected ${expected}\n  got      ${actual}`)
  }

  const tmp = `${dest}.download`
  await writeFile(tmp, buf)
  await rm(dest, { force: true })
  await rename(tmp, dest)
  console.log(`ok       ${file} (hash verified)`)
}

await mkdir(targetDir, { recursive: true })
try {
  for (const driver of DRIVERS) await fetchDriver(driver)
} catch (err) {
  console.error(`fetch-drivers failed: ${err.message}`)
  process.exit(1)
}
