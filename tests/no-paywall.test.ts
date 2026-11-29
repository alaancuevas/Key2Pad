import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const root = join(__dirname, '..')

// The one file allowed to name what 1.x left on disk, so it can delete it.
const ALLOWED = ['src/main/services/legacy-cleanup.ts']

const FORBIDDEN = /supabase|gumroad|activationCode|obfuscator/i

function filesUnder(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...filesUnder(full))
    else out.push(full)
  }
  return out
}

describe('no paywall', () => {
  it('finds no licensing, account or obfuscation code outside the legacy cleanup', () => {
    const candidates = [...filesUnder(join(root, 'src')), join(root, 'package.json')]
    const offenders = candidates
      .map((file) => relative(root, file).split(sep).join('/'))
      .filter((file) => !ALLOWED.includes(file))
      .filter((file) => FORBIDDEN.test(readFileSync(join(root, file), 'utf-8')))
    expect(offenders).toEqual([])
  })

  it('still scans the legacy cleanup file, so the allow-list is not vacuous', () => {
    const text = readFileSync(join(root, ALLOWED[0]), 'utf-8')
    expect(FORBIDDEN.test(text)).toBe(true)
  })
})
