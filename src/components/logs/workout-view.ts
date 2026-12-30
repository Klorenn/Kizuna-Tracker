import { distanceMeters, type LatLng } from "@/domain/gym-place";
import type { MuscleGroup } from "@/domain/logs";

/** Pure pieces of the workout and routine components, shared by the web and the app. */

export type ExerciseOption = {
  id: string;
  name: string;
  group: MuscleGroup;
  /** Created by the user (can be renamed and archived); catalog ones cannot. */
  own: boolean;
  archived: boolean;
};

/** Lower case, without accents. */
export const norm = (s: string) =>
  s
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const routineCountLabel = (n: number) => `${n} ${n === 1 ? "ejercicio" : "ejercicios"}`;

export function metersAway(here: LatLng, gym: LatLng): string {
  const meters = Math.round(distanceMeters(here, gym));
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
}
