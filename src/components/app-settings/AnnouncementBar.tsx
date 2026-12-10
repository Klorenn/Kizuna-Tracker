import { Info, Warning, X } from "@phosphor-icons/react/dist/ssr";
import type { AnnouncementTone } from "@/lib/app-settings";

const TONE: Record<AnnouncementTone, { box: string; icon: string }> = {
  info: { box: "border-accent/30 bg-accent-soft", icon: "text-accent" },
  warning: { box: "border-alert/40 bg-alert-soft", icon: "text-alert-text" },
};

/** The announcement as users see it: used by the app banner and the admin live preview. */
export function AnnouncementBar({
  text,
  tone,
  onDismiss,
  className = "",
}: {
  text: string;
  tone: AnnouncementTone;
  onDismiss?: () => void;
  className?: string;
}) {
  const Icon = tone === "warning" ? Warning : Info;
  return (
    <div role="status" className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-body text-ink ${TONE[tone].box} ${className}`}>
      <Icon size={20} weight="fill" aria-hidden className={`mt-0.5 shrink-0 ${TONE[tone].icon}`} />
      <p className="min-w-0 flex-1 text-pretty break-words">{text}</p>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso"
          className="-my-1.5 -mr-2 flex size-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors duration-[120ms] hover:bg-surface/60 hover:text-ink"
        >
          <X size={18} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
