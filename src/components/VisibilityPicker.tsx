"use client";

import type { Visibility } from "@/domain/presets";
import { Segmented } from "./ui/Segmented";
import { VISIBILITY_LABEL, VisibilityIcon } from "./habit-icon";
import { VISIBILITY_HELP } from "./habit-labels";

const OPTIONS = (["private", "friends", "public"] as const).map((value) => ({
  value,
  label: VISIBILITY_LABEL[value],
}));

export function VisibilityPicker({
  value,
  onChange,
}: {
  value: Visibility;
  onChange: (v: Visibility) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-small text-ink">Visibilidad</p>
      <Segmented label="Visibilidad" options={OPTIONS} value={value} onChange={onChange} />
      <p className="flex items-center gap-1.5 text-small text-muted">
        <VisibilityIcon value={value} />
        {VISIBILITY_HELP[value]}
      </p>
    </div>
  );
}
