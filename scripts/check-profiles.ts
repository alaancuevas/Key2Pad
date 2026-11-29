// Validates every default profile against the mapping rules.
// Run with: npx tsx scripts/check-profiles.ts

// Relative imports: the @shared alias lives in tsconfig.node.json, which tsx does not load.
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'
import type { K2PProfile } from '../src/shared/types'

// System keys that a profile must not map.
const BLOCKED_VK_CODES = new Set([0x5b, 0x5c, 0x2c, 0x91, 0x13])

function validate(profile: K2PProfile): string[] {
  const errors: string[] = []
  if (!profile.metadata?.name) errors.push('Missing name')
  if (!profile.mapping?.buttons?.length) errors.push('No button mappings')

  const usedVk = new Set<number>()
  for (const btn of profile.mapping?.buttons ?? []) {
    if (btn.vkCode < 0x01 || btn.vkCode > 0xfe) errors.push(`Invalid VK 0x${btn.vkCode.toString(16)} in ${btn.button}`)
    if (BLOCKED_VK_CODES.has(btn.vkCode)) errors.push(`Blocked VK 0x${btn.vkCode.toString(16)} in ${btn.button}`)
    if (usedVk.has(btn.vkCode)) errors.push(`Duplicate VK 0x${btn.vkCode.toString(16)} in buttons`)
    usedVk.add(btn.vkCode)
  }

  if (profile.mapping?.dpad) {
    for (const dir of [profile.mapping.dpad.up, profile.mapping.dpad.down, profile.mapping.dpad.left, profile.mapping.dpad.right]) {
      if (dir !== 0) {
        if (usedVk.has(dir)) errors.push(`Duplicate VK 0x${dir.toString(16)} in dpad`)
        usedVk.add(dir)
      }
    }
  }

  if (profile.sticks) {
    for (const side of ['left', 'right'] as const) {
      const stick = profile.sticks[side]
      for (const dir of [stick.up, stick.down, stick.left, stick.right]) {
        if (dir !== 0) {
          if (usedVk.has(dir)) errors.push(`Duplicate VK 0x${dir.toString(16)} in ${side} stick`)
          usedVk.add(dir)
        }
      }
    }
  }

  if (profile.triggers) {
    for (const side of ['left', 'right'] as const) {
      const vk = profile.triggers[side].vkCode
      if (vk !== 0) {
        if (usedVk.has(vk)) errors.push(`Duplicate VK 0x${vk.toString(16)} in ${side} trigger`)
        usedVk.add(vk)
      }
    }
  }

  return errors
}

console.log(`Profiles: ${DEFAULT_PROFILES.length}\n`)

let passed = 0
let failed = 0

for (const p of DEFAULT_PROFILES) {
  const errors = validate(p)
  const btnCount = p.mapping?.buttons?.length ?? 0
  const genre = p.metadata.genre
  const game = p.metadata.game ?? 'generic'

  if (errors.length === 0) {
    console.log(`  ok   [${p.metadata.id}] ${p.metadata.name}: ${btnCount} btns, ${genre}, ${game}`)
    passed++
  } else {
    console.log(`  FAIL [${p.metadata.id}] ${p.metadata.name} has errors:`)
    for (const e of errors) console.log(`      - ${e}`)
    failed++
  }
}

console.log(`\n${'='.repeat(60)}`)
console.log(`Result: ${passed} OK, ${failed} with errors, ${DEFAULT_PROFILES.length} total`)
if (failed > 0) process.exit(1)
