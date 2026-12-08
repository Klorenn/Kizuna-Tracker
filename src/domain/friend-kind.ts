/** How you see one accepted friend. Only you can read or change it. */
export const FRIEND_KINDS = ['amigo', 'pareja', 'familiar', 'compañero'] as const

export type FriendKind = (typeof FRIEND_KINDS)[number]

export const FRIEND_KIND_LABEL: Record<FriendKind, string> = {
  amigo: 'Amigo',
  pareja: 'Pareja',
  familiar: 'Familiar',
  compañero: 'Compañero',
}

/** A missing row, or anything outside the list, is the default. */
export function friendKindFromStored(value: string | null | undefined): FriendKind {
  if (value === 'pareja' || value === 'familiar' || value === 'compañero') return value
  return 'amigo'
}

/** Amigo is the absence of a row. The other three are what the table stores. */
export function storedFriendKind(kind: FriendKind): 'pareja' | 'familiar' | 'compañero' | null {
  return kind === 'amigo' ? null : kind
}
