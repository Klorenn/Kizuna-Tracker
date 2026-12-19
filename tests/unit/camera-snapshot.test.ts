import { describe, expect, it } from 'vitest'
import { drawSnapshot, isMirrored, takeStillPhoto } from '@/lib/camera-snapshot'

function fakeCtx() {
  const calls: unknown[][] = []
  const ctx = {
    translate: (...a: unknown[]) => calls.push(['translate', ...a]),
    scale: (...a: unknown[]) => calls.push(['scale', ...a]),
    drawImage: (...a: unknown[]) => calls.push(['drawImage', ...a]),
  }
  return { ctx, calls }
}

describe('foto de la cámara frontal: igual a la vista previa (espejo)', () => {
  it('solo la cámara frontal va espejada', () => {
    expect(isMirrored('user')).toBe(true)
    expect(isMirrored('environment')).toBe(false)
  })

  it('frontal: voltea en horizontal antes de dibujar', () => {
    const { ctx, calls } = fakeCtx()
    const video = {}
    drawSnapshot(ctx, video as CanvasImageSource, 640, 480, 'user')
    expect(calls).toEqual([
      ['translate', 640, 0],
      ['scale', -1, 1],
      ['drawImage', video, 0, 0, 640, 480],
    ])
  })

  it('trasera: dibuja tal cual', () => {
    const { ctx, calls } = fakeCtx()
    const video = {}
    drawSnapshot(ctx, video as CanvasImageSource, 640, 480, 'environment')
    expect(calls).toEqual([['drawImage', video, 0, 0, 640, 480]])
  })
})

describe('takeStillPhoto', () => {
  it('returns null when ImageCapture is missing or the track is gone', async () => {
    expect(await takeStillPhoto(undefined)).toBeNull()
  })
})
