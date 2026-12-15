import { useEffect } from "react";
import { track } from "@/lib/analytics";

/** One visit per browser per UTC day. The server dedupes and never blocks rendering. */
export function FunnelVisit() {
  useEffect(() => {
    void track("visit");
  }, []);
  return null;
}
