"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";

const NAV_START_EVENT = "cortix:nav-start";

/** Notify TopLoader immediately on programmatic navigation (router.push / router.replace). */
export function triggerTopLoader() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NAV_START_EVENT));
}

/**
 * Global slim progress bar displayed at the very top of the window during route transitions.
 * Gives instant (0ms) visual tactile feedback on link click and programmatic navigation.
 */
export function TopLoader() {
  const pathname = usePathname();
  const searchKey = useSearchParams()?.toString() ?? "";
  const [navigating, setNavigating] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const navigatingRef = React.useRef(false);
  const hideTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = React.useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const start = React.useCallback(() => {
    clearTimers();
    navigatingRef.current = true;
    setNavigating(true);
    setProgress(30);
    // Safety cap in case a programmatic navigation is cancelled or stays on the same path.
    safetyTimerRef.current = setTimeout(() => {
      safetyTimerRef.current = null;
      if (navigatingRef.current) {
        navigatingRef.current = false;
        setNavigating(false);
        setProgress(0);
      }
    }, 15_000);
  }, [clearTimers]);

  React.useEffect(() => clearTimers, [clearTimers]);

  // Only complete when pathname or searchParams actually change (not when `navigating` toggles true).
  React.useEffect(() => {
    if (navigatingRef.current) {
      navigatingRef.current = false;
      clearTimers();
      setProgress(100);
      hideTimerRef.current = setTimeout(() => {
        hideTimerRef.current = null;
        setNavigating(false);
        setProgress(0);
      }, 200);
    }
  }, [pathname, searchKey, clearTimers]);

  // Intercept in-app link clicks and programmatic navigation triggers immediately.
  React.useEffect(() => {
    const handleNavigationStart = (e: MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;

      const anchor = (e.target as HTMLElement)?.closest("a");
      if (!anchor || !anchor.href) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      try {
        const url = new URL(anchor.href, window.location.href);
        if (url.origin === window.location.origin) {
          const isSamePath = url.pathname === window.location.pathname && url.search === window.location.search;
          if (!isSamePath) start();
        }
      } catch {
        /* invalid url */
      }
    };

    document.addEventListener("click", handleNavigationStart, { capture: true });
    window.addEventListener(NAV_START_EVENT, start);
    return () => {
      document.removeEventListener("click", handleNavigationStart, { capture: true });
      window.removeEventListener(NAV_START_EVENT, start);
    };
  }, [start]);

  // Animate progress while navigating
  React.useEffect(() => {
    if (!navigating || progress >= 90) return;
    const interval = setInterval(() => {
      if (!navigatingRef.current) return;
      setProgress((prev) => {
        if (prev < 60) return prev + 12;
        if (prev < 80) return prev + 5;
        if (prev < 90) return prev + 2;
        return prev;
      });
    }, 150);
    return () => clearInterval(interval);
  }, [navigating, progress]);

  if (!navigating) return null;

  return (
    <div
      aria-hidden
      className="fixed inset-x-0 top-0 z-[9999] h-[2.5px] pointer-events-none bg-transparent overflow-hidden"
    >
      <div
        className="h-full bg-accent shadow-[0_0_10px_var(--accent)] transition-all ease-out"
        style={{
          width: `${progress}%`,
          opacity: progress === 100 ? 0 : 1,
          transitionDuration: progress === 100 ? "200ms" : "180ms",
        }}
      />
    </div>
  );
}
