import type { IconKey } from "@/domain/presets";
import type { CardItem } from "@/lib/retos-cards";

export type HabitChoice = { id: string; name: string; requiresPhoto: boolean };

export type ChallengeCardData = {
  id: string;
  kind: "incoming" | "outgoing" | "active" | "finished";
  otherName: string;
  /** Rival's uploaded photo URL and bundled preset (the avatar shown on proposal cards). */
  otherAvatar?: string | null;
  otherPreset?: number | null;
  habitName: string;
  summary: string;
  fine: number;
  /** Written consequence when the stake is not money. */
  stakeNote?: string | null;
  requiresPhoto: boolean;
  /** Active: progress per player in the current period (weekly) or today's state (daily). */
  progress?:
    | { type: "weekly"; target: number; you: number; them: number }
    | { type: "daily"; youDone: boolean; themDone: boolean };
  /** Finished: outcome label ("Ganaste", "Perdiste", "Empate", "Cancelado", "Rechazado"). */
  outcome?: string;
  /** Declined challenges have no detail screen: the card itself is the delete surface. */
  link?: boolean;
  habits?: HabitChoice[];
  /** Proposals: the proposer habit as it is shown (icon, kind of record) and the "Crear" option. */
  habitIcon?: IconKey;
  habitKind?: string;
  createSubline?: string;
  /** The new habit cannot keep the proposer log type: it is created as "Solo marcar". */
  createSimple?: boolean;
  /** false when the proposer habit could not be read: "Crear" is not offered. */
  sourceReadable?: boolean;
  /** "4 semanas": shown on each sub-reto line of a proposal. */
  weeksLabel?: string;
  /** Live sub-retos (proposed or active) in position order; the first one is the card title. */
  items?: CardItem[];
  /** "+2 sub-retos" when the challenge has more than one live item. */
  moreLabel?: string | null;
};
