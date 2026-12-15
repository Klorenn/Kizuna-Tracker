import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RestoreBackground } from '@/components/RestoreBackground'
import { BACKGROUND_PREF_KEY } from '@/lib/background'

describe('RestoreBackground', () => {
  it('renders nothing on the server (the restore runs after mount in the WebView)', () => {
    expect(renderToStaticMarkup(createElement(RestoreBackground))).toBe('')
  })

  it('the device mirror key is the one RestoreBackground rewrites the bg cookie from after a native wipe', () => {
    expect(BACKGROUND_PREF_KEY).toBe('kizuna:bg')
  })
})
