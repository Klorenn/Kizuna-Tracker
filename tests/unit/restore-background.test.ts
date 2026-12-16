import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RestoreBackground, RestoreLook } from '@/components/RestoreLook'
import { BACKGROUND_PREF_KEY } from '@/lib/background'
import { LOOK_PREF_KEY } from '@/lib/look-prefs'

describe('RestoreLook', () => {
  it('renders nothing on the server (the restore runs after mount in the WebView)', () => {
    expect(renderToStaticMarkup(createElement(RestoreLook))).toBe('')
    expect(renderToStaticMarkup(createElement(RestoreBackground))).toBe('')
  })

  it('device mirror keys: kizuna:look for the full look, kizuna:bg kept for the background wipe path', () => {
    expect(LOOK_PREF_KEY).toBe('kizuna:look')
    expect(BACKGROUND_PREF_KEY).toBe('kizuna:bg')
  })
})
