"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";

/**
 * Tab state that starts from `?tab=` (e.g. a notification link `/products?tab=matches`) and follows it when the
 * link is opened again while the page is already mounted. Unknown values fall back to `fallback`.
 */
export function useTabParam(allowed: readonly string[], fallback: string): [string, (tab: string) => void] {
  const wanted = useSearchParams().get("tab");
  const pick = React.useCallback((t: string | null) => (t && allowed.includes(t) ? t : fallback), [allowed, fallback]);
  const [tab, setTab] = React.useState(() => pick(wanted));
  React.useEffect(() => {
    if (wanted) setTab(pick(wanted));
  }, [wanted, pick]);
  return [tab, setTab];
}
