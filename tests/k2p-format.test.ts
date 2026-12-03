import { gzipSync } from 'node:zlib'
import { serialize, deserialize, K2PFormatError } from '../src/main/services/k2p-format'
import { DEFAULT_PROFILES } from '../src/main/services/default-profiles'

const sample = DEFAULT_PROFILES[0]

describe('k2p format', () => {
  it('round-trips a profile', () => {
    const restored = deserialize(serialize(sample))
    expect(restored.metadata).toEqual(sample.metadata)
    expect(restored.mapping).toEqual(sample.mapping)
    expect(restored.sticks).toEqual(sample.sticks)
    expect(restored.triggers).toEqual(sample.triggers)
  })

  it('writes the K2PF magic, schema version 1 and the gzip flag', () => {
    const buf = serialize(sample)
    expect(buf.toString('ascii', 0, 4)).toBe('K2PF')
    expect(buf.readUInt16LE(4)).toBe(1)
    expect(buf.readUInt16LE(6) & 0x01).toBe(0x01)
    expect(buf.readUInt32LE(12)).toBe(buf.length - 16)
  })

  it('rejects a file shorter than the header', () => {
    expect(() => deserialize(Buffer.alloc(8))).toThrow(K2PFormatError)
  })

  it('rejects a wrong magic', () => {
    const buf = serialize(sample)
    buf.write('XXXX', 0, 4, 'ascii')
    expect(() => deserialize(buf)).toThrow(/Invalid magic/)
  })

  it('rejects a truncated body', () => {
    const buf = serialize(sample)
    expect(() => deserialize(buf.subarray(0, buf.length - 10))).toThrow(/Truncated/)
  })

  it('rejects a body whose checksum does not match', () => {
    const buf = serialize(sample)
    const other = gzipSync(Buffer.from('{"metadata":{"id":"x"}}', 'utf-8'))
    const header = Buffer.from(buf.subarray(0, 16))
    header.writeUInt32LE(other.length, 12)
    expect(() => deserialize(Buffer.concat([header, other]))).toThrow(/CRC32 mismatch/)
  })

  it('refuses a body that inflates past the size cap', () => {
    const buf = serialize(sample)
    const bomb = gzipSync(Buffer.alloc(8 * 1024 * 1024, 0x20))
    const header = Buffer.from(buf.subarray(0, 16))
    header.writeUInt32LE(bomb.length, 12)
    expect(() => deserialize(Buffer.concat([header, bomb]))).toThrow(K2PFormatError)
  })
})
