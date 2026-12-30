import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

/** Navigator listeners: a screen that comes to the front keeps its copy on view and reads again, behind it, whatever is old. */
export function useFreshOnFocus() {
  const client = useQueryClient();
  return useMemo(() => ({ focus: () => void client.refetchQueries({ type: "active", stale: true }, { cancelRefetch: false }) }), [client]);
}
