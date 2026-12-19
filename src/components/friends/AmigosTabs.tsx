"use client";

import { UserPlus, UsersThree } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { Segmented } from "@/components/ui/Segmented";

type Pestana = "amigos" | "invitar";

/**
 * The two top buttons of Amigos: "Amigos" (incoming requests first, then activity and your people) is the
 * default when the section opens; "Invitar" holds the search, suggestions and the invite link.
 * Client-side so switching tabs does not lose feed state (loaded pages, reactions).
 */
export function AmigosTabs({ amigos, invitar }: { amigos: ReactNode; invitar: ReactNode }) {
  const [pestana, setPestana] = useState<Pestana>("amigos");
  return (
    <div className="flex flex-col gap-4">
      <Segmented<Pestana>
        label="Sección de amigos"
        value={pestana}
        onChange={setPestana}
        options={[
          { value: "amigos", label: "Amigos", leading: <UsersThree size={18} weight="regular" aria-hidden /> },
          { value: "invitar", label: "Invitar", leading: <UserPlus size={18} weight="regular" aria-hidden /> },
        ]}
      />
      <div hidden={pestana !== "amigos"} className="flex flex-col gap-4">
        {amigos}
      </div>
      <div hidden={pestana !== "invitar"} className="flex flex-col gap-4">
        {invitar}
      </div>
    </div>
  );
}
