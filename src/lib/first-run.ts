export type FirstRunStep = { key: 'habit' | 'friend' | 'push'; label: string; href: string; done: boolean }

/** localStorage flag: "Empieza con Kizuna" was dismissed on this device. */
export const FIRST_RUN_DISMISSED_KEY = 'kizuna:first-run-dismissed'

/** The Hoy checklist, each step checked from data the app already has. */
export function firstRunSteps(input: { hasHabit: boolean; hasFriend: boolean; hasPush: boolean }): FirstRunStep[] {
  return [
    { key: 'habit', label: 'Crea tu primer hábito', href: '/habitos/nuevo', done: input.hasHabit },
    { key: 'friend', label: 'Agrega un amigo', href: '/amigos', done: input.hasFriend },
    { key: 'push', label: 'Activa las notificaciones', href: '/perfil/ajustes#ajustes-notificaciones', done: input.hasPush },
  ]
}

/** Shown while a step is left, until dismissed. */
export function showFirstRun(steps: FirstRunStep[], dismissed: string | null): boolean {
  return dismissed === null && steps.some((s) => !s.done)
}
