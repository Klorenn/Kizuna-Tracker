import { describe, expect, test } from 'vitest'
import { friendKindFromStored, storedFriendKind } from '@/domain/friend-kind'

describe('friend kind', () => {
  test('a missing or unknown value is amigo', () => {
    expect(friendKindFromStored(null)).toBe('amigo')
    expect(friendKindFromStored(undefined)).toBe('amigo')
    expect(friendKindFromStored('')).toBe('amigo')
    expect(friendKindFromStored('novia')).toBe('amigo')
  })

  test('the stored labels come back as themselves', () => {
    expect(friendKindFromStored('pareja')).toBe('pareja')
    expect(friendKindFromStored('familiar')).toBe('familiar')
    expect(friendKindFromStored('compañero')).toBe('compañero')
  })

  test('amigo is not stored; the other three are', () => {
    expect(storedFriendKind('amigo')).toBeNull()
    expect(storedFriendKind('pareja')).toBe('pareja')
    expect(storedFriendKind('familiar')).toBe('familiar')
    expect(storedFriendKind('compañero')).toBe('compañero')
  })
})
