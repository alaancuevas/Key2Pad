/**
 * .k2p file format: serialization and deserialization.
 *
 * Binary layout (16-byte header + compressed JSON body):
 *   [0..3]   Magic: "K2PF" (4 bytes)
 *   [4..5]   Schema version: uint16 LE
 *   [6..7]   Flags: uint16 LE (0x01 = gzipped)
 *   [8..11]  CRC32: uint32 LE (of uncompressed JSON)
 *   [12..15] Body size: uint32 LE (compressed)
 *   [16..]   Compressed JSON body (UTF-8)
 */

import { gzipSync, gunzipSync } from 'node:zlib'
import type { K2PProfile, K2PHeader } from '@shared/types'

// CRC32 lookup table (IEEE polynomial)
const crc32Table = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let j = 0; j < 8; j++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  crc32Table[i] = c
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc = crc32Table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

const MAGIC = 'K2PF'
const HEADER_SIZE = 16
export const CURRENT_SCHEMA_VERSION = 1
// Cap for a whole .k2p file, shared by saving and importing.
export const MAX_PROFILE_FILE_BYTES = 256 * 1024
const FLAG_GZIPPED = 0x01
// A profile's JSON is a few KB; the cap stops a crafted file from inflating without bound.
const MAX_JSON_BYTES = 1024 * 1024

export class K2PFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'K2PFormatError'
  }
}

export function serialize(profile: K2PProfile): Buffer {
  // Strip the header from JSON payload (it's encoded in the binary header)
  const { header: _, ...payload } = profile
  const jsonStr = JSON.stringify(payload)
  const jsonBuf = Buffer.from(jsonStr, 'utf-8')

  const checksum = crc32(jsonBuf)
  const compressed = gzipSync(jsonBuf, { level: 9 })

  const header = Buffer.alloc(HEADER_SIZE)
  header.write(MAGIC, 0, 4, 'ascii')
  header.writeUInt16LE(CURRENT_SCHEMA_VERSION, 4)
  header.writeUInt16LE(FLAG_GZIPPED, 6)
  header.writeUInt32LE(checksum >>> 0, 8)
  header.writeUInt32LE(compressed.length, 12)

  return Buffer.concat([header, compressed])
}

export function deserialize(buf: Buffer): K2PProfile {
  if (buf.length < HEADER_SIZE) {
    throw new K2PFormatError('File too small: missing header')
  }

  const magic = buf.toString('ascii', 0, 4)
  if (magic !== MAGIC) {
    throw new K2PFormatError(`Invalid magic: expected "${MAGIC}", got "${magic}"`)
  }

  const schemaVersion = buf.readUInt16LE(4)
  const flags = buf.readUInt16LE(6)
  const expectedChecksum = buf.readUInt32LE(8)
  const bodySize = buf.readUInt32LE(12)

  if (buf.length < HEADER_SIZE + bodySize) {
    throw new K2PFormatError(`Truncated file: expected ${HEADER_SIZE + bodySize} bytes, got ${buf.length}`)
  }

  const compressedBody = buf.subarray(HEADER_SIZE, HEADER_SIZE + bodySize)

  let jsonBuf: Buffer
  if (flags & FLAG_GZIPPED) {
    try {
      jsonBuf = gunzipSync(compressedBody, { maxOutputLength: MAX_JSON_BYTES })
    } catch (err) {
      throw new K2PFormatError(`Invalid body: ${err instanceof Error ? err.message : String(err)}`)
    }
  } else if (compressedBody.length > MAX_JSON_BYTES) {
    throw new K2PFormatError('Body too large')
  } else {
    jsonBuf = compressedBody
  }

  const actualChecksum = crc32(jsonBuf)
  if ((actualChecksum >>> 0) !== expectedChecksum) {
    throw new K2PFormatError(
      `CRC32 mismatch: expected 0x${expectedChecksum.toString(16)}, got 0x${(actualChecksum >>> 0).toString(16)}`
    )
  }

  const payload = JSON.parse(jsonBuf.toString('utf-8'))

  const header: K2PHeader = {
    magic: MAGIC,
    schemaVersion,
    checksum: expectedChecksum,
    flags
  }

  // The binary header goes last so a "header" key inside the JSON cannot replace it.
  return { ...payload, header } as K2PProfile
}
