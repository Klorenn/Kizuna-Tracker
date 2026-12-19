"use client";

import { useRouter } from "next/navigation";
import { create } from "@/app/(app)/grupos/actions";
import { GroupForm } from "@/components/groups/create/GroupForm";
import type { GroupHabitCandidate } from "@/domain/group-habits";

/** Binds the create action and goes to the new group. Eligible habits follow the first reto in the form. */
export function NewGroup({
  habits,
  candidates,
  linkedIds = [],
}: {
  habits?: { id: string; name: string }[];
  candidates?: GroupHabitCandidate[];
  linkedIds?: string[];
}) {
  const router = useRouter();
  return (
    <GroupForm
      habits={habits}
      candidates={candidates}
      linkedIds={linkedIds}
      actions={{ create }}
      onCreated={(id) => router.replace(`/grupos/${id}`)}
    />
  );
}
