import { describe, expect, it, vi } from 'vitest'
import { copyLink, shareLink } from '@/lib/share-link'

const abort = () => new DOMException('closed', 'AbortError')

describe('shareLink', () => {
  it('calls navigator.share synchronously, inside the tap (Android WebView drops it after an await)', () => {
    const share = vi.fn(() => new Promise<void>(() => {}))
    void shareLink({ share, clipboard: { writeText: vi.fn() } }, 'https://k/x', 'T')
    expect(share).toHaveBeenCalledWith({ title: 'T', url: 'https://k/x' })
  })
  it('falls back to the clipboard, also synchronously, when there is no share sheet', async () => {
    const writeText = vi.fn(async () => {})
    const p = shareLink({ clipboard: { writeText } }, 'https://k/x', 'T')
    expect(writeText).toHaveBeenCalledWith('https://k/x')
    expect(await p).toBe('copied')
  })
  it('reports shared, aborted (closing the sheet is fine) and failed', async () => {
    expect(await shareLink({ share: async () => {}, clipboard: { writeText: vi.fn() } }, 'u', 't')).toBe('shared')
    expect(await shareLink({ share: async () => { throw abort() }, clipboard: { writeText: vi.fn() } }, 'u', 't')).toBe('aborted')
    expect(await shareLink({ share: async () => { throw new Error('denied') }, clipboard: { writeText: vi.fn() } }, 'u', 't')).toBe('failed')
    expect(await shareLink({ clipboard: { writeText: async () => { throw new Error('no') } } }, 'u', 't')).toBe('failed')
    expect(await shareLink({}, 'u', 't')).toBe('failed')
  })
})

describe('copyLink', () => {
  it('copies, or says it could not', async () => {
    expect(await copyLink({ clipboard: { writeText: async () => {} } }, 'u')).toBe(true)
    expect(await copyLink({ clipboard: { writeText: async () => { throw new Error('no') } } }, 'u')).toBe(false)
    expect(await copyLink({}, 'u')).toBe(false)
  })
})
