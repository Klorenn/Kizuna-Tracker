/** The fixed reactions on a friend's check-in, in the order they show. */
export const REACTIONS = ['🔥', '💪', '👏', '❤️'] as const
export type ReactionEmoji = (typeof REACTIONS)[number]

/** An emoji from the client is never trusted: only the fixed set passes. */
export function parseReaction(v: unknown): ReactionEmoji | null {
  return (REACTIONS as readonly unknown[]).includes(v) ? (v as ReactionEmoji) : null
}

export type ReactionCount = { emoji: ReactionEmoji; count: number; names: string[] }
/** Plain data (crosses to the client). `names` puts "Tú" first when the viewer reacted with that emoji. */
export type ReactionSummary = { counts: ReactionCount[]; mine: ReactionEmoji | null }

export const emptyReactions = (): ReactionSummary => ({ counts: [], mine: null })

const ME = 'Tú'
const rank = (e: ReactionEmoji) => REACTIONS.indexOf(e)

type Row = { checkin_id: string; user_id: string; emoji: string; display_name: string | null }

/** Reaction rows of a page of check-ins, grouped by check-in. */
export function summarizeReactions(rows: Row[], me: string): Map<string, ReactionSummary> {
  const out = new Map<string, ReactionSummary>()
  for (const r of rows) {
    const emoji = parseReaction(r.emoji)
    if (!emoji) continue
    const s = out.get(r.checkin_id) ?? emptyReactions()
    let c = s.counts.find((x) => x.emoji === emoji)
    if (!c) {
      c = { emoji, count: 0, names: [] }
      s.counts.push(c)
    }
    c.count += 1
    if (r.user_id === me) {
      c.names.unshift(ME)
      s.mine = emoji
    } else {
      c.names.push(r.display_name?.trim() || 'Alguien')
    }
    out.set(r.checkin_id, s)
  }
  for (const s of out.values()) s.counts.sort((a, b) => rank(a.emoji) - rank(b.emoji))
  return out
}

/** The summary after the viewer picks `next` (null removes theirs): the optimistic state of a tap. */
export function applyReaction(s: ReactionSummary, next: ReactionEmoji | null): ReactionSummary {
  const counts = s.counts
    .map((c) => (c.emoji === s.mine ? { ...c, count: c.count - 1, names: c.names.filter((n, i) => !(n === ME && i === 0)) } : c))
    .filter((c) => c.count > 0)
  if (next) {
    const at = counts.findIndex((c) => c.emoji === next)
    if (at >= 0) counts[at] = { ...counts[at], count: counts[at].count + 1, names: [ME, ...counts[at].names] }
    else counts.push({ emoji: next, count: 1, names: [ME] })
    counts.sort((a, b) => rank(a.emoji) - rank(b.emoji))
  }
  return { counts, mine: next }
}

/** "🔥 2: Tú y Ana": the count with who reacted, for the accessible name and the tooltip. */
export function reactionsLabel(c: ReactionCount): string {
  const names = c.names.length > 1 ? `${c.names.slice(0, -1).join(', ')} y ${c.names[c.names.length - 1]}` : (c.names[0] ?? '')
  return `${c.emoji} ${c.count}: ${names}`
}

/** "Ana, Beto y 3 más reaccionaron": who reacted at all, short; null when nobody did. */
export function reactorsLine(s: ReactionSummary): string | null {
  const names = s.counts.flatMap((c) => c.names)
  // the viewer first: "Tú y Ana"
  names.sort((a, b) => Number(b === ME) - Number(a === ME))
  if (names.length === 0) return null
  if (names.length === 1) return names[0] === ME ? 'Reaccionaste' : `${names[0]} reaccionó`
  if (names.length === 2) return `${names[0]} y ${names[1]} reaccionaron`
  return `${names[0]}, ${names[1]} y ${names.length - 2} más reaccionaron`
}

/** The bar's request bookkeeping: the latest tap's number and the last reaction the server confirmed. */
export type ReactionSync = { seq: number; confirmed: ReactionEmoji | null }

/**
 * What a finished save (tap number `seq`) does to the bar. Only the latest tap may change the screen:
 * a superseded result is ignored (a success is still remembered as confirmed). A failed latest tap goes
 * back to the last confirmed reaction, never to the state before that one tap. `show` undefined = no change.
 */
export function settleReaction(
  sync: ReactionSync,
  seq: number,
  r: { ok: true; mine: ReactionEmoji | null } | { ok: false; error?: string },
): { sync: ReactionSync; show: ReactionEmoji | null | undefined; failed: boolean } {
  const next = r.ok ? { ...sync, confirmed: r.mine } : sync
  if (seq !== sync.seq) return { sync: next, show: undefined, failed: false }
  return { sync: next, show: next.confirmed, failed: !r.ok }
}
