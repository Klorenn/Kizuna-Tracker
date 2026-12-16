"use client";

import { useState } from "react";
import { DiscoverPersonRow } from "@/components/FriendActions";
import { LoadFailed } from "@/components/LoadFailed";
import { OfflineLink } from "@/components/OfflineLink";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { Person } from "@/lib/discover-data";

/**
 * Amigos > Sugerencias. The people shown are fixed on first render: when a row's action refreshes
 * the page (Enviadas changes), the server no longer lists that person, but the row stays where it
 * is, showing its new state, until the person leaves the page. `people` is null when the read failed (a later non-null value is adopted).
 */
export function SuggestionsSection({ people }: { people: Person[] | null }) {
  const [frozen, setFrozen] = useState(people);
  // only data is frozen: a failed read (null) adopts the rows a retry brings
  const shown = frozen ?? people;
  if (frozen === null && people !== null) setFrozen(people);
  return (
    <section aria-label="Sugerencias" className="flex flex-col gap-2">
      <SectionHeader label="Sugerencias" action="Ver todos" href="/amigos/explorar" />
      {shown && shown.length === 0 ? (
        // nobody to suggest: keep Explorar reachable instead of hiding the only way in
        <Card>
          <OfflineLink href="/amigos/explorar" className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="text-muted">No hay sugerencias por ahora</span>
            <span className="font-medium">Explorar personas</span>
          </OfflineLink>
        </Card>
      ) : shown ? (
        <Card>
          <ul className="divide-y divide-line">
            {shown.map((p) => (
              <li key={p.id}>
                <DiscoverPersonRow person={p} />
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <LoadFailed href="/amigos" />
      )}
    </section>
  );
}
