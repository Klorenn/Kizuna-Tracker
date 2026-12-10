/** Local calendar date as `YYYY-MM-DD`. */
export type LocalDate = string

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

/**
 * `weekdays` (daily only): the days the habit is due; absent = every day. Rest days neither
 * count nor break a streak.
 */
export type Frequency = { type: 'daily'; weekdays?: Weekday[] } | { type: 'weekly'; target: number }
