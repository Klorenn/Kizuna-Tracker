import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AVATAR_COMPRESSION } from '@/components/profile/avatar-compression'
import { PHOTO_CHECKIN_INITIAL_QUALITY, PHOTO_CHECKIN_MAX_EDGE } from '@/lib/photo-copy'

const src = (p: string) => readFileSync(p, 'utf8')

describe('browser-image-compression stays out of the initial bundle', () => {
  it.each(['src/components/PhotoReview.tsx', 'src/components/profile/useAvatarUpload.tsx'])(
    '%s loads it on demand, not with a static import',
    (p) => {
      const s = src(p)
      expect(s).not.toMatch(/^import .* from ["']browser-image-compression["']/m)
      expect(s).toMatch(/await import\(["']browser-image-compression["']\)/)
    },
  )
})

describe('avatar compression', () => {
  it('stays small: 256 px covers the 88 px XL avatar at 3x, 100 kB cap', () => {
    expect(AVATAR_COMPRESSION.maxWidthOrHeight).toBe(256)
    expect(AVATAR_COMPRESSION.maxSizeMB).toBe(0.1)
    expect(AVATAR_COMPRESSION.fileType).toBe('image/jpeg')
  })
})

describe('habit photo check-in compression', () => {
  it('PhotoReview uses the shared high-quality limits (not a hard-coded soft resize)', () => {
    const s = src('src/components/PhotoReview.tsx')
    expect(s).toMatch(/PHOTO_CHECKIN_MAX_EDGE/)
    expect(s).toMatch(/PHOTO_CHECKIN_INITIAL_QUALITY/)
    expect(s).not.toMatch(/maxWidthOrHeight:\s*1600/)
    expect(s).not.toMatch(/initialQuality:\s*0\.85/)
    expect(PHOTO_CHECKIN_MAX_EDGE).toBe(2560)
    expect(PHOTO_CHECKIN_INITIAL_QUALITY).toBe(0.92)
  })

  it('CameraCapture asks for high ideal resolution, not bare facingMode', () => {
    const s = src('src/components/CameraCapture.tsx')
    expect(s).toMatch(/cameraVideoConstraints\(/)
    expect(s).toMatch(/CAMERA_SNAPSHOT_QUALITY/)
    expect(s).toMatch(/takeStillPhoto\(/)
    expect(s).not.toMatch(/video:\s*\{\s*facingMode:\s*facing\s*\}/)
  })

  it('CameraCapture offers torch only when the track reports it', () => {
    const s = src('src/components/CameraCapture.tsx')
    expect(s).toMatch(/trackSupportsTorch/)
    expect(s).toMatch(/Encender flash/)
    expect(s).toMatch(/torch:\s*next/)
  })
})
