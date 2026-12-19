"use client";

import { useRouter } from "next/navigation";
import { joinPublic } from "@/app/(app)/grupos/actions";
import { PublicPreviewView } from "@/components/groups/explore/PublicPreviewView";
import type { GroupHabitCandidate } from "@/domain/group-habits";
import type { GroupPublicPreview } from "@/lib/groups-contract";

export function PublicJoin({
  preview,
  candidates,
  linkedIds,
}: {
  preview: GroupPublicPreview;
  candidates: GroupHabitCandidate[];
  linkedIds: string[];
}) {
  const router = useRouter();
  return (
    <PublicPreviewView
      preview={preview}
      habits={[]}
      candidates={candidates}
      linkedIds={linkedIds}
      join={joinPublic}
      onJoined={(id) => router.replace(`/grupos/${id}`)}
    />
  );
}
