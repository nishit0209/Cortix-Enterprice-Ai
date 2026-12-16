"use client";

import * as React from "react";
import { Eye, Lock, RotateCcw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useOrgContext } from "@/components/shell/org-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Switch } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/feedback";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/errors";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/permissions";
import { useRoles, useUpdateOrg } from "@/lib/queries/org";

const LOCKED_ROLES = new Set(["owner", "admin"]);

function rolesWithMembersAccess(roles: Array<{ key: string; permissions: string[] }>, settingsRoles?: unknown): string[] {
  const fromRoles = roles.filter((r) => LOCKED_ROLES.has(r.key) || r.permissions.includes("members.view")).map((r) => r.key);
  if (fromRoles.length) return Array.from(new Set(["owner", "admin", ...fromRoles]));
  if (Array.isArray(settingsRoles)) {
    return Array.from(new Set(["owner", "admin", ...settingsRoles.filter((x): x is string => typeof x === "string")]));
  }
  return ["owner", "admin"];
}

function useMembersVisibilityState() {
  const { slug, org, summary, can } = useOrgContext();
  const roleKey = org?.role ?? summary?.role;
  const canConfigure = (roleKey === "owner" || roleKey === "admin") && can("org.settings.edit");
  const roles = useRoles(slug, canConfigure);
  const update = useUpdateOrg(slug);

  const serverSelected = React.useMemo(
    () => rolesWithMembersAccess(roles.data ?? [], org?.settings?.members_visible_roles),
    [roles.data, org?.settings?.members_visible_roles],
  );

  const [selected, setSelected] = React.useState<string[]>(serverSelected);
  React.useEffect(() => {
    setSelected(serverSelected);
  }, [serverSelected]);

  const roleList = React.useMemo(
    () =>
      roles.data?.length
        ? roles.data
        : ["owner", "admin", "data_engineer", "analyst", "data_scientist", "viewer", "auditor"].map((key) => ({
            id: key,
            key,
            name: ROLE_LABELS[key] ?? key,
            description: ROLE_DESCRIPTIONS[key] ?? "",
            is_system: true,
            permissions: [],
          })),
    [roles.data],
  );

  const dirty = React.useMemo(() => {
    const a = new Set(serverSelected);
    const b = new Set(selected);
    if (a.size !== b.size) return true;
    for (const k of a) if (!b.has(k)) return true;
    return false;
  }, [serverSelected, selected]);

  const toggle = (key: string, checked: boolean) => {
    if (LOCKED_ROLES.has(key)) return;
    setSelected((prev) => (checked ? Array.from(new Set([...prev, key])) : prev.filter((x) => x !== key)));
  };

  const save = async (onSuccess?: () => void) => {
    try {
      const normalized = Array.from(new Set(["owner", "admin", ...selected]));
      await update.mutateAsync({ settings: { members_visible_roles: normalized } });
      toast.success("Members page visibility updated");
      onSuccess?.();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return {
    canConfigure,
    loading: roles.isLoading,
    roles: roleList,
    selected,
    dirty,
    saving: update.isPending,
    toggle,
    onlyAdmins: () => setSelected(["owner", "admin"]),
    reset: () => setSelected(serverSelected),
    save,
  };
}

function VisibilityRows({
  roles,
  selected,
  loading,
  onToggle,
}: {
  roles: Array<{ id: string; key: string; name: string; description?: string }>;
  selected: string[];
  loading: boolean;
  onToggle: (key: string, checked: boolean) => void;
}) {
  if (loading) {
    return (
      <div className="space-y-2.5">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-control" />
        ))}
      </div>
    );
  }
  return (
    <div className="divide-y divide-border rounded-control border border-border">
      {roles.map((r) => {
        const locked = LOCKED_ROLES.has(r.key);
        const checked = locked || selected.includes(r.key);
        const label = r.name || ROLE_LABELS[r.key] || r.key;
        const desc = r.description || ROLE_DESCRIPTIONS[r.key] || "";
        return (
          <label
            key={r.key}
            className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm transition-colors hover:bg-surface-2/60"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-medium text-fg">
                <span>{label}</span>
                {locked ? (
                  <Badge tone="neutral">
                    <Lock /> Always on
                  </Badge>
                ) : checked ? (
                  <Badge tone="success">Visible</Badge>
                ) : (
                  <Badge tone="neutral">Hidden</Badge>
                )}
              </div>
              {desc && <p className="mt-0.5 text-xs text-fg-muted">{desc}</p>}
            </div>
            <Switch
              checked={checked}
              disabled={locked}
              aria-label={`Show Members page to ${label}`}
              onCheckedChange={(v) => onToggle(r.key, v)}
            />
          </label>
        );
      })}
    </div>
  );
}

/** Settings card letting Owners and Admins choose which roles can view the Members page. */
export function MembersVisibilityCard() {
  const s = useMembersVisibilityState();
  if (!s.canConfigure) return null;

  return (
    <Card>
      <CardHeader
        icon={<Eye />}
        title="Members page visibility"
        description="Choose which roles can see the Members page in the sidebar and view teammates. Role changes, invites and removals always stay restricted to Owners and Admins."
        actions={
          <Button type="button" size="xs" variant="secondary" onClick={s.onlyAdmins} disabled={s.saving}>
            <ShieldCheck /> Only Owner &amp; Admin
          </Button>
        }
      />
      <CardContent>
        <VisibilityRows roles={s.roles} selected={s.selected} loading={s.loading} onToggle={s.toggle} />
      </CardContent>
      <CardFooter>
        <span>Applies immediately across the sidebar and member directory.</span>
        <div className="flex items-center gap-2">
          {s.dirty && (
            <Button type="button" size="sm" variant="ghost" onClick={s.reset} disabled={s.saving}>
              <RotateCcw /> Reset
            </Button>
          )}
          <Button type="button" size="sm" onClick={() => void s.save()} loading={s.saving} disabled={!s.dirty}>
            Save visibility
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}

/** Dialog wrapper opened from the Members page header for Owners and Admins. */
export function MembersVisibilityDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const s = useMembersVisibilityState();
  if (!s.canConfigure) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader
          icon={<Eye />}
          title="Members page visibility"
          description="Control which roles can open the Members page. Changing roles and inviting members always stay restricted to Owners and Admins."
        />
        <DialogBody className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-fg-muted">Toggle access per role:</span>
            <Button type="button" size="xs" variant="secondary" onClick={s.onlyAdmins} disabled={s.saving}>
              <ShieldCheck /> Only Owner &amp; Admin
            </Button>
          </div>
          <VisibilityRows roles={s.roles} selected={s.selected} loading={s.loading} onToggle={s.toggle} />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void s.save(() => onOpenChange(false))} loading={s.saving} disabled={!s.dirty}>
            Save visibility
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
