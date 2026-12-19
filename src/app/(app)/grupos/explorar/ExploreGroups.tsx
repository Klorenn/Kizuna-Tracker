"use client";

import { loadMoreExplore } from "@/app/(app)/grupos/actions";
import { ExploreGroupsView } from "@/components/groups/explore/ExploreGroupsView";
import type { GroupPublicPreview } from "@/lib/groups-contract";

/** Binds Ver más to the explore action so the list view stays free of server-only imports. */
export function ExploreGroups({
  groups,
  query,
  retryHref,
  hasMore,
}: {
  groups: GroupPublicPreview[] | null;
  query: string | null;
  retryHref: string;
  hasMore?: boolean;
}) {
  return (
    <ExploreGroupsView
      groups={groups}
      query={query}
      retryHref={retryHref}
      hasMore={hasMore}
      loadMore={loadMoreExplore}
    />
  );
}
