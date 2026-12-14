import { CHANGE_TYPE_LABEL, RELEASE_KIND_LABEL, releaseDateLabel, type ChangeType, type Release } from "@/lib/releases";

const CHANGE_TONE: Record<ChangeType, string> = {
  new: "bg-accent-soft text-accent",
  improved: "bg-field text-ink",
  fixed: "bg-field text-muted",
};

/**
 * The release notes, newest first: version, date, kind and the list of changes. `showInternal` adds
 * the team-only notes (admin panel); the app never passes it.
 */
export function ReleaseList({ releases, showInternal = false }: { releases: readonly Release[]; showInternal?: boolean }) {
  return (
    <ol className="flex flex-col gap-4">
      {releases.map((r, i) => (
        <li key={r.version} className="rounded-lg border border-line bg-surface p-4 shadow-card">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-body font-semibold text-ink">v{r.version}</span>
            <span
              className={`inline-flex h-5 items-center rounded-full px-2 text-label font-semibold ${
                r.kind === "version" ? "bg-accent-soft text-accent" : "bg-field text-muted"
              }`}
            >
              {RELEASE_KIND_LABEL[r.kind]}
            </span>
            {i === 0 ? (
              <span className="inline-flex h-5 items-center rounded-full bg-accent px-2 text-label font-semibold text-on-accent">
                Actual
              </span>
            ) : null}
            <time dateTime={r.date} className="ml-auto text-small text-muted">
              {releaseDateLabel(r.date)}
            </time>
          </div>
          <h2 className="mt-2 text-[17px] font-semibold tracking-[-0.01em] text-ink">{r.title}</h2>
          <ul className="mt-3 flex flex-col gap-2.5">
            {r.changes.map((c) => (
              <li key={c.text} className="flex items-start gap-2">
                <span
                  className={`mt-0.5 inline-flex h-5 w-[58px] shrink-0 items-center justify-center rounded-full text-label font-semibold ${CHANGE_TONE[c.type]}`}
                >
                  {CHANGE_TYPE_LABEL[c.type]}
                </span>
                <span className="min-w-0 flex-1 text-body text-ink">{c.text}</span>
              </li>
            ))}
          </ul>
          {showInternal && r.internal?.length ? (
            <div className="mt-4 border-t border-line pt-3">
              <p className="section-label text-muted">Notas internas</p>
              <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5 text-small text-muted">
                {r.internal.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
