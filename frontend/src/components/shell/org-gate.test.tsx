import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { authKeys } from "@/lib/queries/auth";
import { OrgGate } from "./org-gate";

let mockPathname = "/o/demo/settings";

vi.mock("next/navigation", () => ({
  useParams: () => ({ org: "demo" }),
  usePathname: () => mockPathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("./app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div data-testid="app-shell">{children}</div>,
}));

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  mockPathname = "/o/demo/settings";
});

describe("OrgGate route access & custom role loading", () => {
  it("blocks data_engineer from opening /settings directly by URL", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/orgs/demo")) {
          return json({
            id: "o1",
            slug: "demo",
            name: "Nexora Demo",
            plan: "pro",
            status: "active",
            region: "us",
            ai_data_policy: "synthetic_only",
            settings: {},
            created_at: "2026-11-21T00:00:00Z",
            role: "data_engineer",
            permissions: ["org.view", "members.view", "datasets.view"],
          });
        }
        return json({});
      }),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(authKeys.me, {
      user: { id: "u1", email: "eng@demo.local", full_name: "Eng User", is_platform_admin: false, timezone: "UTC" },
      orgs: [{ id: "o1", slug: "demo", name: "Nexora Demo", role: "data_engineer", status: "active" }],
    });

    render(
      <QueryClientProvider client={qc}>
        <OrgGate>
          <div>Secret Settings Page</div>
        </OrgGate>
      </QueryClientProvider>,
    );

    expect(screen.getByText("You don't have access to this page")).toBeInTheDocument();
    expect(screen.queryByText("Secret Settings Page")).not.toBeInTheDocument();
  });

  it("waits for org permissions before deciding route access for a custom role", async () => {
    let resolveOrg!: (res: Response) => void;
    const orgPromise = new Promise<Response>((r) => {
      resolveOrg = r;
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/orgs/demo")) return orgPromise;
        return json({});
      }),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(authKeys.me, {
      user: { id: "u2", email: "custom@demo.local", full_name: "Custom User", is_platform_admin: false, timezone: "UTC" },
      orgs: [{ id: "o1", slug: "demo", name: "Nexora Demo", role: "custom_admin", status: "active" }],
    });

    render(
      <QueryClientProvider client={qc}>
        <OrgGate>
          <div>Settings Allowed</div>
        </OrgGate>
      </QueryClientProvider>,
    );

    // While GET /orgs/demo is pending for an unknown custom role, do NOT flash access-denied.
    expect(screen.queryByText("You don't have access to this page")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Loading permissions")).toBeInTheDocument();

    resolveOrg(
      json({
        id: "o1",
        slug: "demo",
        name: "Nexora Demo",
        plan: "pro",
        status: "active",
        region: "us",
        ai_data_policy: "synthetic_only",
        settings: {},
        created_at: "2026-11-21T00:00:00Z",
        role: "custom_admin",
        permissions: ["org.view", "org.settings.edit"],
      }),
    );

    await waitFor(() => {
      expect(screen.getByText("Settings Allowed")).toBeInTheDocument();
    });
  });
});
