import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { authKeys, useLogin, useMe } from "./auth";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("auth query race condition on slow networks", () => {
  it("cancels an in-flight /me 401 probe when login succeeds so it cannot overwrite the signed-in session", async () => {
    let meAborted = false;
    let resolveMe!: (r: Response) => void;
    const mePromise = new Promise<Response>((r) => {
      resolveMe = r;
    });

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/auth/csrf")) {
          document.cookie = "csrftoken=test-csrf; path=/";
          return Promise.resolve(new Response(null, { status: 204 }));
        }
        if (url.includes("/me")) {
          init?.signal?.addEventListener("abort", () => {
            meAborted = true;
          });
          return mePromise;
        }
        if (url.includes("/auth/login")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                user: { id: "u1", email: "eng@demo.local", full_name: "Eng", is_platform_admin: false, timezone: "UTC" },
                orgs: [{ id: "o1", slug: "demo", name: "Nexora Demo", role: "data_engineer", status: "active" }],
              }),
              { status: 200, headers: { "content-type": "application/json" } },
            ),
          );
        }
        return Promise.resolve(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
      }),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result: meHook } = renderHook(() => useMe(), { wrapper });
    const { result: loginHook } = renderHook(() => useLogin(), { wrapper });

    await act(async () => {
      await loginHook.current.mutateAsync({ email: "eng@demo.local", password: "Password123!" });
    });

    // Even if the stale /me request later resolves 401, it was cancelled and must not clear authKeys.me.
    resolveMe(new Response(JSON.stringify({ detail: "Not authenticated" }), { status: 401, headers: { "content-type": "application/json" } }));
    await Promise.resolve();

    expect(meAborted).toBe(true);
    const cached = qc.getQueryData<{ user: { email: string }; orgs: Array<{ slug: string }> }>(authKeys.me);
    expect(cached?.user.email).toBe("eng@demo.local");
    expect(cached?.orgs[0].slug).toBe("demo");
    await waitFor(() => {
      expect(meHook.current.data?.user.email).toBe("eng@demo.local");
    });
  });
});
