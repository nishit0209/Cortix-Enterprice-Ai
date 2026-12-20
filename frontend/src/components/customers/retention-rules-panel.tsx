"use client";

import * as React from "react";
import { RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { useOrgContext } from "@/components/shell/org-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ModuleError } from "@/components/mdm/common";
import { errorMessage } from "@/lib/errors";
import { useCustomerSettings, useUpdateRetentionRules } from "@/lib/queries/customers";
import { formToRules, rulesToForm, type RetentionForm } from "@/lib/retention-rules";

const PRIORITY_TONE = { high: "danger", medium: "warning", low: "outline" } as const;

/** The retention playbook's numbers and offers (PATCH /customers/settings {retention}). Applies on the next scoring run. */
export function RetentionRulesPanel() {
  const { slug, can } = useOrgContext();
  const canManage = can("customers.manage");
  const settings = useCustomerSettings(slug);
  const save = useUpdateRetentionRules(slug);
  const data = settings.data;
  const [form, setForm] = React.useState<RetentionForm | null>(null);
  const stored = JSON.stringify(data?.retention ?? null);
  React.useEffect(() => {
    if (data?.retention && data.retention_actions) setForm(rulesToForm(data.retention, data.retention_actions));
    // only when the stored rules change, not when another settings panel saves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored]);

  if (settings.isError) return <Card><ModuleError error={settings.error} what="Retention rules" onRetry={() => void settings.refetch()} /></Card>;
  if (!data || !form) return <Skeleton className="h-96 rounded-card" />;
  if (!data.retention_actions) return null; // older API without retention rules
  const parsed = formToRules(form);
  const set = (k: keyof Omit<RetentionForm, "offers">) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const defaults = data.defaults.retention;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ("error" in parsed) return;
    try {
      await save.mutateAsync(parsed.rules);
      toast.success("Retention rules saved. Score customers again to apply them to the report.");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const resetNumbers = () => setForm({ ...rulesToForm(defaults, data.retention_actions), offers: form.offers });
  const resetOffers = () => setForm({ ...form, offers: Object.fromEntries(data.retention_actions.map((a) => [a.code, a.default_offer])) });

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card>
        <CardHeader
          title="Retention rules"
          description="The numbers behind the churn report and the recommended actions. Defaults suit most retailers; adjust them to your business. Changes apply the next time customers are scored."
          actions={
            canManage && (
              <Button size="sm" type="submit" loading={save.isPending} disabled={"error" in parsed}>
                <Save /> Save rules
              </Button>
            )
          }
        />
        <CardContent className="space-y-5">
          <fieldset disabled={!canManage} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <legend className="mb-2 text-sm font-medium">Churn risk groups</legend>
            <Field id="rr-high" label="High risk at or above (%)" hint={`Default ${Math.round(defaults.high_churn * 100)}%`}>
              <Input type="number" min={1} max={99} step={1} value={form.high} onChange={set("high")} />
            </Field>
            <Field id="rr-medium" label="Medium risk at or above (%)" hint={`Default ${Math.round(defaults.medium_churn * 100)}%. Below this is low risk.`}>
              <Input type="number" min={1} max={99} step={1} value={form.medium} onChange={set("medium")} />
            </Field>
            <Field id="rr-lost" label="Treat as lost after (days without an order)" hint={`Default ${defaults.lost_after_days}. Lost customers get only cheap automated messages.`}>
              <Input type="number" min={30} max={3650} step={1} value={form.lostDays} onChange={set("lostDays")} />
            </Field>
          </fieldset>
          <fieldset disabled={!canManage} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <legend className="mb-2 text-sm font-medium">Customer value</legend>
            <Field id="rr-top" label="Top customers = top (%) by value" hint={`Default ${Math.round((1 - defaults.high_value_percentile) * 100)}%. They get phone calls and personal offers.`}>
              <Input type="number" min={1} max={99} step={1} value={form.topShare} onChange={set("topShare")} />
            </Field>
            <Field id="rr-low" label="Low-value customers = bottom (%)" hint={`Default ${Math.round(defaults.low_value_percentile * 100)}%. They get email instead of calls.`}>
              <Input type="number" min={1} max={99} step={1} value={form.lowShare} onChange={set("lowShare")} />
            </Field>
            <p className="self-end pb-2 text-xs text-fg-muted">
              Value = predicted customer value when a CLV model has scored, otherwise total past spend.
            </p>
          </fieldset>
          {"error" in parsed && (
            <p role="alert" className="text-sm text-danger">
              {parsed.error}
            </p>
          )}
          {canManage && (
            <Button type="button" variant="ghost" size="sm" onClick={resetNumbers}>
              <RotateCcw /> Reset numbers to defaults
            </Button>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader
          title="Offers per action"
          description="The incentive shown with each recommended action. Leave a box empty for no incentive. Match these to your margins: they are suggestions for your team, nothing is sent automatically."
          actions={
            canManage && (
              <Button type="button" variant="ghost" size="sm" onClick={resetOffers}>
                <RotateCcw /> Reset offers
              </Button>
            )
          }
        />
        <CardContent>
          <ul className="divide-y divide-border" aria-label="Offer per action">
            {data.retention_actions.map((a) => {
              const value = form.offers[a.code] ?? "";
              const changed = value.trim() !== a.default_offer;
              return (
                <li key={a.code} className="grid gap-2 py-3 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:items-center">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-fg">
                      {a.title}
                      <Badge tone={PRIORITY_TONE[a.priority as keyof typeof PRIORITY_TONE] ?? "outline"}>{a.priority}</Badge>
                      {changed && <Badge tone="outline">custom</Badge>}
                    </p>
                    <p className="text-xs text-fg-muted">
                      {a.owner} · {a.channel}
                    </p>
                  </div>
                  <Input
                    aria-label={`Offer for ${a.title}`}
                    value={value}
                    maxLength={200}
                    disabled={!canManage}
                    placeholder="No incentive"
                    onChange={(e) => setForm({ ...form, offers: { ...form.offers, [a.code]: e.target.value } })}
                  />
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </form>
  );
}
