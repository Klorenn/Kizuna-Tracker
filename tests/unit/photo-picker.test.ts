import { describe, expect, it } from 'vitest'
import {
  PHOTO_PICKER_CAMERA,
  PHOTO_PICKER_CROP_TITLE,
  PHOTO_PICKER_GALLERY,
  PHOTO_PICKER_SAVE,
} from '@/components/PhotoPicker'

describe('photo picker flow copy', () => {
  it('app sheet offers camera and gallery before the system picker or crop', () => {
    expect(PHOTO_PICKER_CAMERA).toBe('Tomar foto')
    expect(PHOTO_PICKER_GALLERY).toBe('Elegir de la galería')
  })

  it('crop asks to frame, then save (not a silent upload)', () => {
    expect(PHOTO_PICKER_CROP_TITLE).toBe('Encuadra tu foto')
    expect(PHOTO_PICKER_SAVE).toBe('Guardar')
  })
})
