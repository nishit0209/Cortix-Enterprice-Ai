import { describe, expect, it } from "vitest";
import { ALL_NAV_ITEMS, canAccessRoute } from "./nav";
import { permissionsAllow } from "./permissions";

function visibleNavIds(role: string): string[] {
  const can = (perm: string | string[]) => permissionsAllow(undefined, role, perm);
  return ALL_NAV_ITEMS.filter((item) => !item.perm || can(item.perm)).map((item) => item.id);
}

describe("RBAC navigation and route access", () => {
  it("shows governance and admin pages to owner and admin", () => {
    for (const role of ["owner", "admin"]) {
      const can = (perm: string | string[]) => permissionsAllow(undefined, role, perm);
      const ids = visibleNavIds(role);
      expect(ids).toContain("ai-policy");
      expect(ids).toContain("policies");
      expect(ids).toContain("audit");
      expect(ids).toContain("members");
      expect(ids).toContain("usage");
      expect(ids).toContain("settings");
      for (const path of [
        "/o/demo/dashboard",
        "/o/demo/settings",
        "/o/demo/settings/usage",
        "/o/demo/settings/ai-policy",
        "/o/demo/settings/members",
        "/o/demo/governance",
        "/o/demo/audit",
      ]) {
        expect(canAccessRoute(path, "demo", can), `${role} -> ${path}`).toBe(true);
      }
    }
  });

  it("hides admin settings, usage, AI policy, access policies and audit log from data_engineer, analyst and data_scientist", () => {
    for (const role of ["data_engineer", "analyst", "data_scientist"]) {
      const can = (perm: string | string[]) => permissionsAllow(undefined, role, perm);
      const ids = visibleNavIds(role);
      expect(ids, role).not.toContain("ai-policy");
      expect(ids, role).not.toContain("policies");
      expect(ids, role).not.toContain("audit");
      expect(ids, role).not.toContain("usage");
      expect(ids, role).not.toContain("settings");
      for (const path of [
        "/o/demo/settings",
        "/o/demo/settings/usage",
        "/o/demo/settings/ai-policy",
        "/o/demo/governance",
        "/o/demo/audit",
      ]) {
        expect(canAccessRoute(path, "demo", can), `${role} -> ${path}`).toBe(false);
      }
      expect(canAccessRoute("/o/demo/dashboard", "demo", can)).toBe(true);
      expect(canAccessRoute("/o/demo/data/datasets", "demo", can)).toBe(true);
    }
  });

  it("hides restricted operational and admin pages from viewer", () => {
    const can = (perm: string | string[]) => permissionsAllow(undefined, "viewer", perm);
    const ids = visibleNavIds("viewer");
    for (const hidden of ["sources", "pipelines", "automation", "ai-policy", "policies", "audit", "members", "usage", "settings"]) {
      expect(ids).not.toContain(hidden);
      const item = ALL_NAV_ITEMS.find((i) => i.id === hidden)!;
      expect(canAccessRoute(`/o/demo${item.path}`, "demo", can), `viewer -> ${item.path}`).toBe(false);
    }
    expect(canAccessRoute("/o/demo/ask/sql", "demo", can)).toBe(false);
    expect(canAccessRoute("/o/demo/ml/new", "demo", can)).toBe(false);
    expect(canAccessRoute("/o/demo/dashboard", "demo", can)).toBe(true);
    expect(canAccessRoute("/o/demo/dashboards", "demo", can)).toBe(true);
  });

  it("allows auditor to view audit log and read-only members, but hides ask, sources, documents and admin settings", () => {
    const can = (perm: string | string[]) => permissionsAllow(undefined, "auditor", perm);
    const ids = visibleNavIds("auditor");
    expect(ids).toContain("audit");
    expect(ids).toContain("members");
    for (const hidden of ["ask", "sources", "documents", "ai-policy", "policies", "usage", "settings"]) {
      expect(ids).not.toContain(hidden);
    }
    expect(canAccessRoute("/o/demo/audit", "demo", can)).toBe(true);
    expect(canAccessRoute("/o/demo/settings", "demo", can)).toBe(false);
    expect(canAccessRoute("/o/demo/settings/usage", "demo", can)).toBe(false);
    expect(canAccessRoute("/o/demo/settings/ai-policy", "demo", can)).toBe(false);
    expect(canAccessRoute("/o/demo/ask", "demo", can)).toBe(false);
  });
});
