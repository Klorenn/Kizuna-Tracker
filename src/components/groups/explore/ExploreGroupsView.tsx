"use client";

import { CaretRight } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { LoadFailed } from "@/components/LoadFailed";
import { OfflineLink } from "@/components/OfflineLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { toHabitColor } from "@/domain/habit-colors";
import type { GroupPublicPreview, GroupResult } from "@/lib/groups-contract";
import { safeAction } from "@/lib/safe-action";
import { cardRetoLines, memberCountLabel } from "../list/format";
import { GroupIconTile, NumText } from "../list/parts";

function ExploreCard({ group }: { group: GroupPublicPreview }) {
  const retos = group.retos.length > 0 ? cardRetoLines(group.retos) : [];
  return (
    <OfflineLink href={`/grupos/${group.id}/vista`} className="block rounded-lg">
      <Card accent accentColor={toHabitColor(group.color)} className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <GroupIconTile icon={group.icon} color={group.color} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="truncate text-body font-semibold text-ink">{group.name}</p>
            {retos.map((line) => (
              <p key={line} className="truncate text-small text-muted">
                <NumText>{line}</NumText>
              </p>
            ))}
            {group.description ? <p className="truncate text-small text-muted">{group.description}</p> : null}
          </div>
          <CaretRight size={20} weight="light" className="shrink-0 text-muted" aria-hidden />
        </div>
        <p className="text-small text-ink">
          <NumText>{memberCountLabel(group.memberCount)}</NumText>
          {group.full ? " · Completo" : ""}
        </p>
      </Card>
    </OfflineLink>
  );
}

export function ExploreGroupsView({
  groups,
  query,
  retryHref,
  hasMore: initialHasMore = false,
  loadMore,
}: {
  groups: GroupPublicPreview[] | null;
  query: string | null;
  retryHref: string;
  hasMore?: boolean;
  loadMore?: (
    query: string | null,
    offset: number,
  ) => Promise<GroupResult<{ groups: GroupPublicPreview[]; hasMore: boolean }>>;
}) {
  const [rows, setRows] = useState(groups ?? []);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  if (groups === null) return <LoadFailed href={retryHref} />;

  function more() {
    start(async () => {
      setError(null);
      if (!loadMore) return;
      const call = await safeAction(() => loadMore(query, rows.length));
      const r = call.ok ? call.value : call;
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setRows((cur) => {
        const seen = new Set(cur.map((g) => g.id));
        return [...cur, ...r.data.groups.filter((g) => !seen.has(g.id))];
      });
      setHasMore(r.data.hasMore);
    });
  }

  if (rows.length === 0) {
    return (
      <Card className="flex flex-col gap-3 p-4">
        <p className="text-body text-muted">
          {query ? "Ningún grupo coincide con esa búsqueda." : "Todavía no hay grupos públicos."}
        </p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {rows.map((g) => (
        <ExploreCard key={g.id} group={g} />
      ))}
      {error ? <p role="alert" className="text-small text-ink">{error}</p> : null}
      {hasMore ? (
        <Button variant="secondary" disabled={busy} onClick={more}>
          {busy ? "Cargando…" : "Ver más"}
        </Button>
      ) : null}
    </div>
  );
}
