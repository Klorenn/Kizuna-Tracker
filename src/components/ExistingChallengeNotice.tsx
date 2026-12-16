import { Warning } from "@phosphor-icons/react/dist/ssr";
import { OfflineLink } from "@/components/OfflineLink";
import { existingChallengeMessage } from "@/lib/challenge-form";

/** "Ya tienes un reto con @x", a way into it, and — when this person can add — a way to a sub-reto. */
export function ExistingChallengeNotice({
  username,
  challengeId,
  canAdd = false,
}: {
  username: string | null;
  challengeId: string | null;
  canAdd?: boolean;
}) {
  return (
    <div role="alert" className="flex flex-col gap-1 rounded-md bg-field px-4 py-3">
      <p className="flex items-start gap-[6px] text-body text-ink">
        <Warning size={16} weight="light" className="mt-[3px] shrink-0 text-alert" aria-hidden />
        {existingChallengeMessage(username)}
      </p>
      {challengeId && canAdd ? (
        <OfflineLink href={`/retos/nuevo?reto=${challengeId}`} className="flex h-11 items-center text-[17px] font-medium text-accent">
          Agregar sub-reto
        </OfflineLink>
      ) : null}
      {challengeId ? (
        <OfflineLink href={`/retos/${challengeId}`} className="flex h-11 items-center text-[17px] font-medium text-accent">
          Ver reto
        </OfflineLink>
      ) : (
        <OfflineLink href="/retos" className="flex h-11 items-center text-[17px] font-medium text-accent">
          Ver mis retos
        </OfflineLink>
      )}
    </div>
  );
}
