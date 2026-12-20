import type { MeResponse } from "./types";

const LAST_ORG_KEY = "cortix:last-org";

/** A post-login destination from `?next=`: only a path on this site, never another origin. Browsers drop tabs and
 * line breaks inside URLs and treat "\\" like "/", so "/\t/evil.com" would become "//evil.com"; such input is refused,
 * and the result is re-checked by resolving it against this origin. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || next.length > 2048) return null;
  if (!next.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(next)) return null;
  const base = "https://same-origin.invalid";
  let url: URL;
  try {
    url = new URL(next, base);
  } catch {
    return null;
  }
  if (url.origin !== base) return null;
  const path = url.pathname + url.search + url.hash;
  if (path.startsWith("//") || path.startsWith("/login") || path.startsWith("/signup")) return null;
  return path;
}

export function rememberOrg(slug: string) {
  try {
    window.localStorage.setItem(LAST_ORG_KEY, slug);
  } catch {
    /* ignore */
  }
}

/**
 * After a successful sign-in, client-side navigation can be served a stale router-cache entry that still says
 * "redirect to /login" (cached while the visitor was signed out). If we are still on an auth page shortly after
 * navigating, fall back to a full page load: the session cookie is set, so the server lets the visitor in.
 */
export function navigateAfterAuth(router: { replace: (href: string) => void }, target: string, fallbackMs = 3000) {
  router.replace(target);
  window.setTimeout(() => {
    const path = window.location.pathname;
    if (path.startsWith("/login") || path.startsWith("/signup")) window.location.assign(target);
  }, fallbackMs);
}

/** Where a signed-in user lands: last used org, else first org, else onboarding. */
export function homeFor(me: MeResponse): string {
  if (!me.orgs.length) return "/onboarding";
  let last: string | null = null;
  try {
    last = window.localStorage.getItem(LAST_ORG_KEY);
  } catch {
    last = null;
  }
  const org = me.orgs.find((o) => o.slug === last) ?? me.orgs.find((o) => o.status === "active") ?? me.orgs[0];
  return `/o/${org.slug}/dashboard`;
}
