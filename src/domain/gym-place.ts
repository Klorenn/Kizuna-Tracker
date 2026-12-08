/** A workout is at the gym only when the phone is this close to the saved place, at save time. */
export const GYM_RADIUS_M = 200

export type LatLng = { lat: number; lng: number }
export type Venue = 'home' | 'gym'

const EARTH_M = 6_371_000

function radians(deg: number): number {
  return (deg * Math.PI) / 180
}

/** Haversine distance in meters. Same radius the database uses in distance_meters. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = radians(b.lat - a.lat)
  const dLng = radians(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2
  return EARTH_M * 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function atGym(here: LatLng, gym: LatLng, radius = GYM_RADIUS_M): boolean {
  return distanceMeters(here, gym) <= radius
}

export type GymSave =
  | { ok: true; venue: 'home'; here: null }
  | { ok: true; venue: 'gym'; here: LatLng | null }
  | { ok: false; error: string }

/**
 * Home needs no point. Gym needs a saved place and a point inside the radius, unless this
 * check-in was already verified (editing the sets later, from anywhere).
 */
export function resolveGymSave(input: {
  venue: Venue
  gym: LatLng | null
  here: LatLng | null
  alreadyVerified: boolean
}): GymSave {
  if (input.venue === 'home') return { ok: true, venue: 'home', here: null }
  if (!input.gym) return { ok: false, error: 'Guarda tu gym en el mapa.' }
  if (!input.here) {
    return input.alreadyVerified
      ? { ok: true, venue: 'gym', here: null }
      : { ok: false, error: 'Activa la ubicación para confirmar que estás en el gym.' }
  }
  if (!atGym(input.here, input.gym)) {
    return { ok: false, error: 'No estás en el gym. Si entrenaste en casa, elige Casa.' }
  }
  return { ok: true, venue: 'gym', here: input.here }
}
