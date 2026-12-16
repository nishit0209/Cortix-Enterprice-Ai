import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OrgProvider, type OrgContextValue } from "@/components/shell/org-context";
import { TooltipProvider } from "@/components/ui/overlays";
import { permissionsAllow } from "@/lib/permissions";
import { MembersView } from "./members-view";
import { MembersVisibilityCard } from "./members-visibility-card";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/o/demo/settings/members",
  useSearchParams: () => new URLSearchParams(),
}));

const MEMBERS = [
  { id: "m1", user: { id: "u1", email: "owner@demo.local", full_name: "Demo Owner" }, role: "owner", status: "active", joined_at: "2026-11-21T00:00:00Z" },
  { id: "m2", user: { id: "u2", email: "admin@demo.local", full_name: "Diya Admin" }, role: "admin", status: "active", joined_at: "2026-11-25T00:00:00Z" },
  { id: "m3", user: { id: "u3", email: "eng@demo.local", full_name: "Eng User" }, role: "data_engineer", status: "active", joined_at: "2026-12-06T00:00:00Z" },
];

const ROLES = [
  { id: "r1", key: "owner", name: "Owner", is_system: true, permissions: [] },
  { id: "r2", key: "admin", name: "Admin", is_system: true, permissions: [] },
  { id: "r3", key: "data_engineer", name: "Data Engineer", is_system: true, permissions: [] },
  { id: "r4", key: "viewer", name: "Viewer", is_system: true, permissions: [] },
];

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

function stubApi() {
  const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/members")) return json({ items: MEMBERS, next_cursor: null, previous_cursor: null });
    if (url.includes("/roles")) return json(ROLES);
    if (url.includes("/invitations")) return json({ items: [], next_cursor: null, previous_cursor: null });
    return json({});
  });
  vi.stubGlobal("fetch", fetchSpy);
  return fetchSpy;
}

function renderMembers(role: string, permissions?: string[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const can = (perm: string | string[]) => permissionsAllow(permissions, role, perm);
  const value = {
    slug: "demo",
    me: { user: { id: "u-me", email: "me@demo.local", full_name: "Me", is_platform_admin: false, timezone: "UTC" }, orgs: [] },
    org: undefined,
    summary: { id: "o1", slug: "demo", name: "Nexora Demo", role, status: "active" },
    can,
  } as unknown as OrgContextValue;

  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <OrgProvider value={value}>
          <MembersView />
        </OrgProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MembersView role-change access control", () => {
  it("allows owner to change every member's role and invite members", async () => {
    stubApi();
    renderMembers("owner");

    const table = await screen.findByRole("table");
    expect(await within(table).findByText("Demo Owner")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Invite member/i })).toBeInTheDocument();
    expect(within(table).getByRole("combobox", { name: "Role for owner@demo.local" })).toBeInTheDocument();
    expect(within(table).getByRole("combobox", { name: "Role for admin@demo.local" })).toBeInTheDocument();
    expect(within(table).getByRole("combobox", { name: "Role for eng@demo.local" })).toBeInTheDocument();
  });

  it("allows admin to change non-owner roles, but never the owner's role or remove action", async () => {
    stubApi();
    renderMembers("admin");

    const table = await screen.findByRole("table");
    expect(await within(table).findByText("Demo Owner")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Invite member/i })).toBeInTheDocument();
    expect(within(table).queryByRole("combobox", { name: "Role for owner@demo.local" })).not.toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: "Actions for owner@demo.local" })).not.toBeInTheDocument();
    expect(within(table).getByRole("combobox", { name: "Role for admin@demo.local" })).toBeInTheDocument();
    expect(within(table).getByRole("combobox", { name: "Role for eng@demo.local" })).toBeInTheDocument();
    expect(within(table).getByRole("button", { name: "Actions for eng@demo.local" })).toBeInTheDocument();
  });

  it("denies role change, invite, and remove controls to data_engineer", async () => {
    stubApi();
    renderMembers("data_engineer");

    const table = await screen.findByRole("table");
    expect(await within(table).findByText("Demo Owner")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Invite member/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Pending invitations/i)).not.toBeInTheDocument();
    expect(within(table).queryByRole("combobox", { name: /Role for /i })).not.toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: /Actions for /i })).not.toBeInTheDocument();
    expect(within(table).getByText("Data Engineer")).toBeInTheDocument();
  });

  it("denies role change even to a custom role that holds members.manage", async () => {
    stubApi();
    renderMembers("custom_mgr", ["org.view", "members.view", "members.manage"]);

    const table = await screen.findByRole("table");
    expect(await within(table).findByText("Demo Owner")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Invite member/i })).not.toBeInTheDocument();
    expect(within(table).queryByRole("combobox", { name: /Role for /i })).not.toBeInTheDocument();
  });

  it("blocks viewer completely without fetching members", () => {
    const fetchSpy = stubApi();
    renderMembers("viewer");

    expect(screen.getByText("You don't have access")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("MembersVisibilityCard per-role setting", () => {
  it("lets admin toggle role visibility and save members_visible_roles", async () => {
    const rolesWithMembers = ROLES.map((r) => ({
      ...r,
      permissions: r.key === "viewer" ? [] : ["members.view"],
    }));
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/roles")) return json(rolesWithMembers);
      if (init?.method === "PATCH") return json({ id: "o1", slug: "demo", name: "Nexora Demo", role: "admin", permissions: ["*"], settings: {} });
      return json({});
    });
    vi.stubGlobal("fetch", fetchSpy);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const value = {
      slug: "demo",
      me: { user: { id: "u2", email: "admin@demo.local", full_name: "Diya Admin", is_platform_admin: false, timezone: "UTC" }, orgs: [] },
      org: undefined,
      summary: { id: "o1", slug: "demo", name: "Nexora Demo", role: "admin", status: "active" },
      can: (perm: string | string[]) => permissionsAllow(undefined, "admin", perm),
    } as unknown as OrgContextValue;

    render(
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <OrgProvider value={value}>
            <MembersVisibilityCard />
          </OrgProvider>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    const engSwitch = await screen.findByRole("switch", { name: "Show Members page to Data Engineer" });
    const ownerSwitch = screen.getByRole("switch", { name: "Show Members page to Owner" });
    expect(ownerSwitch).toBeDisabled();
    expect(engSwitch).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: /Only Owner & Admin/i }));
    expect(engSwitch).not.toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: /Save visibility/i }));
    await waitFor(() => {
      const patchCall = fetchSpy.mock.calls.find(([, init]) => init?.method === "PATCH");
      expect(patchCall).toBeTruthy();
      expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({
        settings: { members_visible_roles: ["owner", "admin"] },
      });
    });
  });

  it("renders nothing for non-admin/owner roles", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const value = {
      slug: "demo",
      me: { user: { id: "u3", email: "eng@demo.local", full_name: "Eng", is_platform_admin: false, timezone: "UTC" }, orgs: [] },
      org: undefined,
      summary: { id: "o1", slug: "demo", name: "Nexora Demo", role: "data_engineer", status: "active" },
      can: (perm: string | string[]) => permissionsAllow(undefined, "data_engineer", perm),
    } as unknown as OrgContextValue;

    const { container } = render(
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <OrgProvider value={value}>
            <MembersVisibilityCard />
          </OrgProvider>
        </TooltipProvider>
      </QueryClientProvider>,
    );
    expect(container.firstChild).toBeNull();
  });
});
