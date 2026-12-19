import { describe, expect, it } from 'vitest'
import { decideSync, hashText } from './driveSync'

const meta = { remoteModifiedAt: '2026-12-01T00:00:00Z', localHash: 'h1' }

describe('decideSync', () => {
  it('first sign-in with data and nothing in Drive uploads this device', () => {
    expect(decideSync({ remoteModifiedAt: null, meta: null, localHash: 'h1', localHasData: true })).toBe('upload')
  })
  it('fresh device with nothing anywhere does nothing', () => {
    expect(decideSync({ remoteModifiedAt: null, meta: null, localHash: 'h1', localHasData: false })).toBe('none')
  })
  it('fresh device pulls Drive down', () => {
    expect(decideSync({ remoteModifiedAt: meta.remoteModifiedAt, meta: null, localHash: 'h1', localHasData: false })).toBe('download')
  })
  it('first sign-in when both sides have data asks', () => {
    expect(decideSync({ remoteModifiedAt: meta.remoteModifiedAt, meta: null, localHash: 'h1', localHasData: true })).toBe('ask')
  })
  it('only this device changed uploads', () => {
    expect(decideSync({ remoteModifiedAt: meta.remoteModifiedAt, meta, localHash: 'h2', localHasData: true })).toBe('upload')
  })
  it('only Drive changed downloads', () => {
    expect(decideSync({ remoteModifiedAt: '2026-12-02T00:00:00Z', meta, localHash: 'h1', localHasData: true })).toBe('download')
  })
  it('both changed asks', () => {
    expect(decideSync({ remoteModifiedAt: '2026-12-02T00:00:00Z', meta, localHash: 'h2', localHasData: true })).toBe('ask')
  })
  it('nothing changed does nothing', () => {
    expect(decideSync({ remoteModifiedAt: meta.remoteModifiedAt, meta, localHash: 'h1', localHasData: true })).toBe('none')
  })
  it('an erased device never overwrites Drive', () => {
    expect(decideSync({ remoteModifiedAt: meta.remoteModifiedAt, meta, localHash: 'h9', localHasData: false })).toBe('none')
    expect(decideSync({ remoteModifiedAt: '2026-12-02T00:00:00Z', meta, localHash: 'h9', localHasData: false })).toBe('download')
  })
})

describe('hashText', () => {
  it('is stable and sensitive to changes', () => {
    expect(hashText('abc')).toBe(hashText('abc'))
    expect(hashText('abc')).not.toBe(hashText('abd'))
  })
})
