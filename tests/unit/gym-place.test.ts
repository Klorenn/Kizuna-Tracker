import { describe, expect, it } from 'vitest'
import { GYM_RADIUS_M, atGym, distanceMeters, resolveGymSave } from '@/domain/gym-place'

const gym = { lat: -33.45, lng: -70.66 }
const here = { lat: -33.4504, lng: -70.66 }

describe('distanceMeters', () => {
  it('is zero at the same point and about 111 m per 0.001° of latitude', () => {
    expect(distanceMeters(gym, gym)).toBe(0)
    const south = distanceMeters(gym, { lat: gym.lat + 0.001, lng: gym.lng })
    expect(south).toBeGreaterThan(100)
    expect(south).toBeLessThan(120)
  })
})

describe('atGym', () => {
  it(`is true inside ${GYM_RADIUS_M} m and false past it`, () => {
    expect(atGym(here, gym)).toBe(true)
    expect(atGym({ lat: gym.lat + 0.003, lng: gym.lng }, gym)).toBe(false)
  })
})

describe('resolveGymSave', () => {
  it('lets a home workout through without a location', () => {
    expect(resolveGymSave({ venue: 'home', gym: null, here: null, alreadyVerified: false })).toEqual({
      ok: true,
      venue: 'home',
      here: null,
    })
  })

  it('asks for a saved gym and a fresh location before the first gym check', () => {
    expect(resolveGymSave({ venue: 'gym', gym: null, here, alreadyVerified: false })).toEqual({
      ok: false,
      error: 'Guarda tu gym en el mapa.',
    })
    expect(resolveGymSave({ venue: 'gym', gym, here: null, alreadyVerified: false })).toEqual({
      ok: false,
      error: 'Activa la ubicación para confirmar que estás en el gym.',
    })
  })

  it('refuses a gym check when the phone is farther than the radius', () => {
    const far = { lat: gym.lat + 0.01, lng: gym.lng }
    expect(resolveGymSave({ venue: 'gym', gym, here: far, alreadyVerified: false })).toEqual({
      ok: false,
      error: 'No estás en el gym. Si entrenaste en casa, elige Casa.',
    })
  })

  it('accepts a nearby point, and an already verified day can be edited without a new point', () => {
    expect(resolveGymSave({ venue: 'gym', gym, here, alreadyVerified: false })).toEqual({
      ok: true,
      venue: 'gym',
      here,
    })
    expect(resolveGymSave({ venue: 'gym', gym, here: null, alreadyVerified: true })).toEqual({
      ok: true,
      venue: 'gym',
      here: null,
    })
  })
})
