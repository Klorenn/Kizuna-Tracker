import { FUND_DISCLAIMER } from '@/domain/group-fines'
import { dateLabel, isLocalDate } from '@/domain/groups'
import { formatCLP } from '@/domain/ledger'
import { parseReaction } from '@/lib/reactions'

export type NotificationType =
  | 'group_fine_proposed'
  | 'group_fine_active'
  | 'group_fine_expired'
  | 'group_fund_debt'
  | 'group_photo_rejected'
  | 'friend_request'
  | 'friend_accepted'
  | 'invite_joined'
  | 'challenge_proposed'
  | 'challenge_item_proposed'
  | 'challenge_item_accepted'
  | 'challenge_item_declined'
  | 'photo_rejected'
  | 'new_debt'
  | 'reminder'
  | 'streak_risk'
  | 'weekly_summary'
  | 'group_week_closed'
  | 'group_member_joined'
  | 'group_reto_added'
  | 'outing_invited'
  | 'outing_accepted'
  | 'outing_declined'
  | 'outing_cancelled'
  | 'outing_month_nudge'
  | 'checkin_reaction'
  | 'nudge'
  | 'habit_reminder'

export type NotificationView = { title: string; body: string; url: string }

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

/** Money prints as a fine. A note replaces it. Zero with no note is a stake with nothing owed. */
function challengeStake(payload: Record<string, unknown>): string | null {
  const note = str(payload.stake_note)
  if (typeof payload.fine_amount === 'number' && payload.fine_amount > 0) return `multa ${formatCLP(payload.fine_amount)}`
  if (note) return note.trim()
  if (payload.fine_amount === 0) return 'sin multa'
  return null
}

/** A whole, positive amount of pesos as the app prints it ("$2.500"); anything else is not printed. */
const money = (v: unknown): string | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? formatCLP(v) : null)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * `/grupos/<id>` when the payload carries a real id, else the list: a payload is never trusted into a path. `section`
 * opens that part of the group (`?seccion=fondo` for fines and debts, `muro` for a rejected photo).
 */
const groupUrl = (id: unknown, section?: 'fondo' | 'muro'): string =>
  typeof id === 'string' && UUID.test(id) ? `/grupos/${id}${section ? `?seccion=${section}` : ''}` : '/grupos'

/** `/retos/<id>` when the payload carries an id, else the list. */
const challengeUrl = (id: unknown): string => (str(id) ? `/retos/${id}` : '/retos')

/** `/mapa?salida=<uuid>` only when the id is a uuid. A payload never becomes a path. */
const outingUrl = (id: unknown): string => (typeof id === 'string' && UUID.test(id) ? `/mapa?salida=${id}` : '/mapa')

const placeBody = (payload: Record<string, unknown>, fallback: string): string => str(payload.place_name) ?? fallback

const REASONS: Record<string, string> = {
  not_habit: 'no era el hábito',
  duplicate: 'foto repetida',
  unclear: 'foto poco clara',
  other: 'otro motivo',
}

export type FriendRequestRelation = 'pending' | 'accepted' | 'gone'

/** In-app copy for a friend request after checking whether it is still waiting for an answer. */
export function friendRequestNotice(payload: Record<string, unknown>, relation: FriendRequestRelation): NotificationView {
  const pending = notificationView('friend_request', payload)
  if (relation === 'pending') return pending
  const name = str(payload.from_name)
  const username = str(payload.from_username)
  if (relation === 'accepted') {
    return {
      title: name ? `Ya son amigos con ${name}` : 'Ya son amigos',
      body: username ? `@${username}` : 'La solicitud ya fue aceptada.',
      url: username ? `/@${username}` : '/amigos',
    }
  }
  return {
    title: name ? `La solicitud de ${name} ya no está` : 'Esta solicitud ya no está',
    body: 'No hay nada que aceptar o rechazar.',
    url: '/amigos',
  }
}

/** Spanish copy (neutral, "tú") for a notification row; shared by the push payload and the list screen. */
export function notificationView(type: string, payload: Record<string, unknown>): NotificationView {
  switch (type) {
    case 'friend_request': {
      const name = str(payload.from_name)
      const username = str(payload.from_username)
      return {
        title: name ? `${name} quiere ser tu amigo` : 'Tienes una solicitud de amistad',
        body: username ? `@${username}` : 'Revisa tus solicitudes en Amigos.',
        // Query distinta de /amigos: el prefetch de la pestaña no puede servir la copia de antes de la solicitud.
        url: '/amigos?solicitudes=1',
      }
    }
    case 'friend_accepted': {
      const name = str(payload.from_name)
      const username = str(payload.from_username)
      return {
        title: name ? `${name} aceptó tu solicitud de amistad` : 'Aceptaron tu solicitud de amistad',
        body: username ? `@${username}` : 'Ya pueden ver su actividad en Amigos.',
        url: '/amigos',
      }
    }
    case 'invite_joined': {
      const name = str(payload.from_name)
      const username = str(payload.from_username)
      return {
        title: `${name ?? 'Alguien'} se unió con tu invitación`,
        body: username ? `Ahora son amigos. @${username}` : 'Ahora son amigos.',
        url: '/amigos',
      }
    }
    case 'challenge_proposed': {
      const name = str(payload.from_name)
      const parts = [
        str(payload.habit_name),
        typeof payload.target === 'number' ? `${payload.target} por semana` : null,
        challengeStake(payload),
      ].filter(Boolean)
      return {
        title: name ? `${name} te propone un reto` : 'Te proponen un reto',
        body: parts.length ? parts.join(' · ') : 'Revisa el reto y responde.',
        url: str(payload.challenge_id) ? `/retos/${payload.challenge_id}` : '/retos',
      }
    }
    case 'challenge_item_proposed': {
      const name = str(payload.from_name)
      const parts = [
        str(payload.habit_name),
        typeof payload.target === 'number' ? `${payload.target} por semana` : null,
      ].filter(Boolean)
      return {
        title: name ? `${name} suma un sub-reto` : 'Te proponen un sub-reto',
        body: parts.length ? parts.join(' · ') : 'Revisa el reto y responde.',
        url: challengeUrl(payload.challenge_id),
      }
    }
    case 'challenge_item_accepted':
    case 'challenge_item_declined': {
      const name = str(payload.from_name)
      const accepted = type === 'challenge_item_accepted'
      return {
        title: name
          ? `${name} ${accepted ? 'aceptó' : 'rechazó'} el sub-reto`
          : accepted
            ? 'Aceptaron tu sub-reto'
            : 'Rechazaron tu sub-reto',
        body: str(payload.habit_name) ?? 'Revisa el reto para ver el detalle.',
        url: challengeUrl(payload.challenge_id),
      }
    }
    case 'photo_rejected': {
      const reason = REASONS[str(payload.reason) ?? '']
      return {
        title: 'Rechazaron tu foto',
        body: reason ? `Motivo: ${reason}` : 'Revisa el reto para ver el detalle.',
        url: str(payload.challenge_id) ? `/retos/${payload.challenge_id}` : '/retos',
      }
    }
    case 'new_debt':
      // Neutral on purpose: push text shows on lock screens, so no amount or names.
      return { title: 'Tienes una nueva multa registrada', body: 'Revisa tus deudas en Kizuna.', url: '/deudas' }
    case 'reminder':
      return {
        title: 'Aún te faltan hábitos hoy',
        body: 'Marca lo que ya hiciste antes de que termine el día.',
        url: '/',
      }
    case 'habit_reminder': {
      const names = Array.isArray(payload.habit_names) ? payload.habit_names.map(str).filter((n): n is string => n !== null) : []
      if (names.length === 0 && str(payload.habit_name)) names.push(str(payload.habit_name) as string)
      return {
        title:
          names.length === 0
            ? 'Aún te falta un hábito hoy'
            : names.length === 1
              ? `Te falta ${names[0]} hoy`
              : names.length === 2
                ? `Te faltan ${names[0]} y ${names[1]} hoy`
                : `Te faltan ${names.length} hábitos hoy`,
        body: 'Márcalo antes de que termine el día.',
        url: '/',
      }
    }
    case 'streak_risk': {
      const name = str(payload.habit_name)
      const streak = typeof payload.streak === 'number' && Number.isInteger(payload.streak) && payload.streak > 0 ? payload.streak : null
      const more = typeof payload.more === 'number' && Number.isInteger(payload.more) && payload.more > 0 ? payload.more : 0
      return {
        title: name && streak ? `Tu racha de ${streak} ${streak === 1 ? 'día' : 'días'} en ${name} está en peligro 🔥` : 'Tu racha está en peligro 🔥',
        body: `${more ? `+${more} más. ` : ''}Márcalo antes de que termine el día.`,
        url: '/',
      }
    }
    case 'weekly_summary': {
      const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)
      const done = count(payload.done)
      const due = count(payload.due)
      if (done === null || due === null) return { title: 'Tu resumen de la semana', body: 'Mira cómo te fue en Kizuna.', url: '/resumen' }
      const streak = count(payload.best_streak)
      const habit = str(payload.best_habit)
      const won = count(payload.won) ?? 0
      const lost = count(payload.lost) ?? 0
      const balance = typeof payload.balance === 'number' && Number.isInteger(payload.balance) ? payload.balance : 0
      const weeks = (n: number) => `${n} ${n === 1 ? 'semana' : 'semanas'} de reto`
      const parts = [
        streak && habit ? `mejor racha ${streak} ${streak === 1 ? 'día' : 'días'} en ${habit}` : null,
        won ? `ganaste ${weeks(won)}` : null,
        lost ? `perdiste ${won ? lost : weeks(lost)}` : null,
        balance < 0 ? `debes ${formatCLP(-balance)}` : balance > 0 ? `te deben ${formatCLP(balance)}` : null,
      ].filter(Boolean)
      return {
        title: `Semana: ${done}/${due} hábitos ✅`,
        body: parts.length ? parts.join(' · ') : 'Mira el detalle en tu resumen.',
        url: '/resumen',
      }
    }
    case 'group_week_closed': {
      const group = str(payload.group_name)
      const counts =
        typeof payload.members_complied === 'number' && typeof payload.members_counted === 'number'
          ? ` Cumplieron ${payload.members_complied} de ${payload.members_counted}.`
          : ''
      return {
        title: group ? `${group}: cerró la semana` : 'Cerró la semana de tu grupo',
        body:
          typeof payload.complied === 'boolean'
            ? `${payload.complied ? 'Cumpliste.' : 'Esta vez no llegaste.'}${counts}`
            : `Se cerró la semana en ${group ?? 'tu grupo'}.${counts}`,
        url: groupUrl(payload.group_id),
      }
    }
    case 'outing_invited': {
      const name = str(payload.from_name)
      return {
        title: name ? `${name} te invita a una salida` : 'Te invitan a una salida',
        body: placeBody(payload, 'Revisa el lugar y responde.'),
        url: outingUrl(payload.outing_id),
      }
    }
    case 'outing_accepted': {
      const name = str(payload.from_name)
      return {
        title: name ? `${name} aceptó la salida` : 'Aceptaron tu salida',
        body: placeBody(payload, 'Revisa el mapa.'),
        url: outingUrl(payload.outing_id),
      }
    }
    case 'outing_declined': {
      const name = str(payload.from_name)
      return {
        title: name ? `${name} no pudo esta salida` : 'No pudieron esta salida',
        body: placeBody(payload, 'Revisa el mapa.'),
        url: '/mapa',
      }
    }
    case 'outing_cancelled': {
      const name = str(payload.from_name)
      return {
        title: name ? `${name} quitó la salida` : 'Quitaron una salida',
        body: placeBody(payload, 'Revisa el mapa.'),
        url: '/mapa',
      }
    }
    case 'group_member_joined': {
      const name = str(payload.display_name)
      const group = str(payload.group_name)
      return {
        title: `${name ?? 'Alguien'} se unió a ${group ?? 'tu grupo'}`,
        body: 'Ya es parte del grupo.',
        url: groupUrl(payload.group_id),
      }
    }
    case 'group_reto_added': {
      const group = str(payload.group_name)
      const reto = str(payload.reto_name)
      return {
        title: reto ? `${group ?? 'Tu grupo'}: se añadió ${reto}` : `${group ?? 'Tu grupo'}: se añadió un reto`,
        body:
          payload.fine_applies === true
            ? 'La multa ahora pide todos los retos. Puedes dejar la multa desde el próximo lunes.'
            : 'Elige un hábito para ese reto.',
        url: groupUrl(payload.group_id),
      }
    }
    case 'group_fine_proposed': {
      const group = str(payload.group_name)
      const amount = money(payload.amount)
      const purpose = str(payload.purpose)
      return {
        title: amount
          ? `${group ?? 'Tu grupo'}: proponen una multa de ${amount} por semana`
          : group
            ? `${group}: proponen una multa`
            : 'Proponen una multa en tu grupo',
        body: purpose ? `Fondo: ${purpose}` : 'Revisa la propuesta y vota.',
        url: groupUrl(payload.group_id, 'fondo'),
      }
    }
    case 'group_fine_active': {
      const group = str(payload.group_name)
      const amount = money(payload.amount)
      return {
        title: amount ? `${group ?? 'Tu grupo'}: la multa de ${amount} ya está activa` : `${group ?? 'Tu grupo'}: la multa ya está activa`,
        body: 'Participas si la aceptaste. Revisa el grupo.',
        url: groupUrl(payload.group_id, 'fondo'),
      }
    }
    case 'group_fine_expired': {
      const group = str(payload.group_name)
      return {
        title: group ? `${group}: la propuesta de multa no alcanzó los votos` : 'La propuesta de multa de tu grupo no alcanzó los votos',
        body: 'Cualquier administrador puede proponer otra.',
        url: groupUrl(payload.group_id, 'fondo'),
      }
    }
    case 'group_fund_debt': {
      const group = str(payload.group_name)
      const amount = money(payload.amount)
      const week = isLocalDate(payload.week_start) ? `Semana del ${dateLabel(payload.week_start)}. ` : ''
      return {
        title: amount ? `Le debes ${amount} al fondo de ${group ?? 'tu grupo'}` : 'Tienes una deuda con el fondo de tu grupo',
        body: `${week}${FUND_DISCLAIMER}`,
        url: groupUrl(payload.group_id, 'fondo'),
      }
    }
    case 'checkin_reaction': {
      const name = str(payload.from_name)
      const username = str(payload.from_username)
      const emoji = parseReaction(payload.emoji)
      const habit = str(payload.habit_name)
      return {
        title: `${name ?? 'Alguien'} reaccionó${emoji ? ` ${emoji}` : ''} a tu ${habit ?? 'hábito'}`,
        body: username ? `@${username}` : 'Mira tu actividad en Amigos.',
        url: '/amigos',
      }
    }
    case 'nudge': {
      const name = str(payload.from_name)
      const habit = str(payload.habit_name)
      return {
        title: `${name ?? 'Alguien'} te dio un empujón: aún te falta ${habit ?? 'un hábito'} hoy`,
        body: 'Márcalo cuando lo hagas.',
        url: '/',
      }
    }
    case 'outing_month_nudge':
      return {
        title: 'Este mes todavía no tiene una salida.',
        body: 'Cuando marques una, el mes queda cumplido.',
        url: '/mapa',
      }
    case 'group_photo_rejected': {
      const group = str(payload.group_name)
      const reason = str(payload.reason)?.trim()
      const date = isLocalDate(payload.local_date) ? ` del ${dateLabel(payload.local_date)}` : ''
      return {
        title: `${group ?? 'Tu grupo'}: rechazaron tu foto${date}`,
        body: reason ? `Motivo: ${reason}` : 'Revisa el grupo para ver el detalle.',
        url: groupUrl(payload.group_id, 'muro'),
      }
    }
    default:
      return { title: 'Kizuna', body: 'Tienes una novedad.', url: '/notificaciones' }
  }
}
