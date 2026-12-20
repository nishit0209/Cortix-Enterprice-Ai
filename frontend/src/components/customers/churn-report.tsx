"use client";

/**
 * Customer 360 churn report (Runs & scoring tab): what the latest churn scoring says, in plain words.
 * KPI tiles per risk band, the risk distribution, the most common reasons and recommended actions for at-risk
 * customers, and the at-risk customer list with a link to each profile and a CSV export. Everything comes from
 * GET /customers/churn-report; customers without orders are counted but left out (their score says little).
 */

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Download, ExternalLink, IndianRupee, Search, ShieldCheck, TrendingDown, Users } from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useOrgContext } from "@/components/shell/org-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ChartCard, ChartTooltip, chartTheme } from "@/components/ui/chart-card";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { ModuleError } from "@/components/mdm/common";
import {
  BAND_META,
  bandOf,
  customersCsv,
  filterCustomers,
  formatInr,
  formatRiskShare,
  share,
  summarySentence,
  TIER_LABEL,
  type BandFilter,
  type SortMode,
} from "@/lib/churn-report";
import { useChurnReport, type ChurnReport as Report, type RiskBand } from "@/lib/queries/customers";
import { cn, formatFraction, formatNumber, formatRelative, titleCase } from "@/lib/utils";

const PAGE = 15;

export function ChurnReport() {
  const { slug } = useOrgContext();
  const report = useChurnReport(slug);

  if (report.isLoading) {
    return (
      <div className="space-y-4" aria-busy>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }
  if (report.isError) {
    return (
      <Card>
        <CardContent className="pt-5">
          <ModuleError error={report.error} what="Churn report" onRetry={() => void report.refetch()} />
        </CardContent>
      </Card>
    );
  }
  const data = report.data;
  if (!data?.totals || data.totals.with_orders === 0) {
    return (
      <Card>
        <CardHeader title="Churn report" description="Who is likely to stop buying, why, and what to do about it." />
        <CardContent>
          <EmptyState
            compact
            icon={<TrendingDown />}
            title="No churn scores yet"
            description="Publish the training set, train and promote a churn model in the ML workspace, then press Score customers above. The report appears here."
          />
        </CardContent>
      </Card>
    );
  }
  return <ReportBody data={data} />;
}

function ReportBody({ data }: { data: Report }) {
  const t = data.totals!;
  const pct = (n: number) => formatFraction(share(n, t.with_orders));
  const hi = data.thresholds.high;
  const med = data.thresholds.medium;
  const run = data.run;
  const sentence = summarySentence(data);

  return (
    <section className="space-y-4" aria-labelledby="churn-report-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="churn-report-title" className="text-base font-semibold text-fg">
            Churn report
          </h2>
          <p className="text-sm text-fg-muted">
            Churn = no order in the next {data.window_days} days.
            {run && (
              <>
                {" "}From <span className="font-medium text-fg">{run.model_name ?? "the churn model"}</span>
                {run.model_version ? ` v${run.model_version}` : ""}
                {run.model_stage ? ` (${run.model_stage})` : ""}, scored {formatRelative(run.finished_at)}.
              </>
            )}
          </p>
        </div>
      </div>

      {data.rules_changed && (
        <div role="status" className="flex items-start gap-3 rounded-card border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            The retention rules were changed after this scoring run. Risk groups, actions and offers below still use the
            old rules: run <span className="font-medium">Score customers</span> again to apply the new ones.
          </p>
        </div>
      )}

      {sentence && (
        <div className="flex items-start gap-3 rounded-card border border-border bg-surface-2 p-4 text-sm">
          <TrendingDown className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <p className="text-fg">
            <span className="font-medium">{sentence}</span>{" "}
            <span className="text-fg-muted">
              {formatNumber(t.bands.high)} customers are at high risk and together have spent {formatInr(t.spend_at_risk)} so far.
              {t.no_orders > 0 && ` ${formatNumber(t.no_orders)} customers with no orders yet are left out: the model has no buying history to judge them by.`}
            </span>
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={BAND_META.high.label} value={formatNumber(t.bands.high)} icon={<AlertTriangle />} accent="warning"
          hint={`${pct(t.bands.high)} of customers · risk ≥ ${formatFraction(hi)}`} />
        <StatCard label={BAND_META.medium.label} value={formatNumber(t.bands.medium)} icon={<Users />} accent="warning"
          hint={`${pct(t.bands.medium)} · risk ${formatFraction(med)}–${formatFraction(hi)}`} />
        <StatCard label={BAND_META.low.label} value={formatNumber(t.bands.low)} icon={<ShieldCheck />} accent="success"
          hint={`${pct(t.bands.low)} · risk below ${formatFraction(med)}`} />
        <StatCard label="Spend of high-risk customers" value={formatInr(t.spend_at_risk)} icon={<IndianRupee />} accent="accent"
          hint={`${formatFraction(share(t.spend_at_risk, t.spend_total))} of all customer spend so far`} />
      </div>

      <RiskMix data={data} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Distribution data={data} />
        <Reasons data={data} />
      </div>

      <Actions data={data} />
      <CustomerTable data={data} />
    </section>
  );
}

/* ---------------- risk mix: one segmented bar ---------------- */

function RiskMix({ data }: { data: Report }) {
  const t = data.totals!;
  const bands: RiskBand[] = ["high", "medium", "low"];
  return (
    <Card>
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-fg">Risk mix of {formatNumber(t.with_orders)} customers with orders</span>
          <span className="text-fg-muted">Average risk {formatFraction(t.avg_probability)}</span>
        </div>
        <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img"
          aria-label={bands.map((b) => `${BAND_META[b].label}: ${t.bands[b]}`).join(", ")}>
          {bands.map((b) =>
            t.bands[b] > 0 ? (
              <div key={b} style={{ width: `${share(t.bands[b], t.with_orders) * 100}%`, background: BAND_META[b].color }} />
            ) : null,
          )}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-fg-muted">
          {bands.map((b) => (
            <li key={b} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: BAND_META[b].color }} aria-hidden />
              {BAND_META[b].label}
              <span className="tabular font-medium text-fg">{formatNumber(t.bands[b])}</span>
              <span>({formatFraction(share(t.bands[b], t.with_orders))})</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/* ---------------- probability distribution ---------------- */

function Distribution({ data }: { data: Report }) {
  const rows = data.histogram.map((b) => ({
    range: `${Math.round(b.from * 100)}–${Math.round(b.to * 100)}%`,
    count: b.count,
    band: bandOf((b.from + b.to) / 2, data.thresholds),
  }));
  return (
    <ChartCard
      title="How risky are customers?"
      description="Number of customers by churn probability. Red bars are the customers to act on first."
      height={240}
      table={{
        columns: [
          { key: "range", label: "Churn probability" },
          { key: "count", label: "Customers", align: "right", format: (v) => formatNumber(v as number) },
        ],
        rows,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barCategoryGap={2}>
          <XAxis dataKey="range" {...chartTheme.axis} interval={0} tick={{ ...chartTheme.axis.tick, fontSize: 10 }} />
          <YAxis {...chartTheme.axis} allowDecimals={false} width={44} />
          <Tooltip cursor={chartTheme.tooltipCursor}
            content={<ChartTooltip formatter={(v) => `${formatNumber(v as number)} customers`} />} />
          <Bar dataKey="count" name="Customers" radius={[4, 4, 0, 0]}>
            {rows.map((r) => <Cell key={r.range} fill={BAND_META[r.band].color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/* ---------------- reasons and actions: labelled bar lists ---------------- */

function BarList({ items, total }: { items: Array<{ key: string; label: string; hint?: string; value: number }>; total: number }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.key} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-fg">
              {i.label}
              {i.hint && <span className="ml-1.5 text-xs text-fg-subtle">{i.hint}</span>}
            </span>
            <span className="tabular shrink-0 text-xs text-fg-muted">
              <span className="font-medium text-fg">{formatNumber(i.value)}</span> {i.value === 1 ? "customer" : "customers"} ·{" "}
              {formatRiskShare(share(i.value, total))}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-surface-2">
            <div className="h-2 rounded-full" style={{ width: `${(i.value / max) * 100}%`, background: "var(--chart-1)" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Reasons({ data }: { data: Report }) {
  const atRisk = data.reasons_coverage?.at_risk ?? 0;
  return (
    <ChartCard
      title="Why customers are at risk"
      description={`Business reasons checked on each of the ${formatNumber(atRisk)} high- and medium-risk customers' own numbers. One customer can have several.`}
      height={260}
      empty={data.reasons.length === 0 ? <EmptyState compact title="No reasons yet" description="No at-risk customers matched a reason rule." /> : undefined}
      table={{
        columns: [
          { key: "label", label: "Reason" },
          { key: "rule", label: "Rule" },
          { key: "customers", label: "Customers", align: "right", format: (v) => formatNumber(v as number) },
          { key: "share", label: "Share of at-risk", align: "right", format: (v) => formatRiskShare(v as number) },
        ],
        rows: data.reasons,
      }}
    >
      <BarList items={data.reasons.slice(0, 6).map((r) => ({ key: r.key, label: r.label, hint: r.rule, value: r.customers }))} total={atRisk} />
    </ChartCard>
  );
}

const PRIORITY_TONE = { high: "danger", medium: "warning", low: "neutral" } as const;

function Actions({ data }: { data: Report }) {
  const atRisk = data.reasons_coverage?.at_risk ?? 0;
  const tiers = data.value_tiers;
  if (data.actions.length === 0) return null;
  return (
    <Card>
      <CardHeader
        title="Retention playbook"
        description={`What to do for the ${formatNumber(atRisk)} at-risk customers, most urgent first. Fix service problems before selling, spend effort on top customers, and keep customers gone for over a year on cheap automated messages. Offers are suggestions: adjust them to your margins.`}
      />
      <CardContent className="space-y-3">
        {tiers && (
          <p className="text-xs text-fg-muted">
            At-risk customers by value: <span className="font-medium text-fg">{formatNumber(tiers.high)}</span> {TIER_LABEL.high.toLowerCase()}s (top 20%),{" "}
            <span className="font-medium text-fg">{formatNumber(tiers.medium)}</span> mid value,{" "}
            <span className="font-medium text-fg">{formatNumber(tiers.low)}</span> low value (bottom 40%).
          </p>
        )}
        <div className="scrollbar-thin overflow-x-auto rounded-control border border-border">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-surface-2 text-xs text-fg-muted">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Action</th>
                <th className="px-3 py-2 text-right font-medium">Customers</th>
                <th className="px-3 py-2 text-left font-medium">Who does it</th>
                <th className="px-3 py-2 text-left font-medium">Channel</th>
                <th className="px-3 py-2 text-left font-medium">Suggested offer</th>
              </tr>
            </thead>
            <tbody>
              {data.actions.map((a) => (
                <tr key={a.action} className="border-t border-border align-top">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      {a.priority && <Badge tone={PRIORITY_TONE[a.priority]}>{titleCase(a.priority)}</Badge>}
                      <span className="font-medium text-fg">{a.title}</span>
                    </div>
                    {a.description && <p className="mt-1 max-w-md text-xs text-fg-muted">{a.description}</p>}
                  </td>
                  <td className="tabular px-3 py-2.5 text-right">
                    <span className="font-medium text-fg">{formatNumber(a.customers)}</span>
                    <div className="text-xs text-fg-muted">{formatRiskShare(share(a.customers, atRisk))}</div>
                  </td>
                  <td className="px-3 py-2.5 text-fg">{a.owner ?? "—"}</td>
                  <td className="px-3 py-2.5 text-fg-muted">{a.channel ?? "—"}</td>
                  <td className="px-3 py-2.5 text-fg-muted">{a.offer ?? <span className="text-fg-subtle">No incentive</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------------- customer list ---------------- */

const FILTERS: Array<{ value: BandFilter; label: string }> = [
  { value: "at_risk", label: "At risk" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
  { value: "all", label: "All" },
];

function CustomerTable({ data }: { data: Report }) {
  const { slug } = useOrgContext();
  const [band, setBand] = React.useState<BandFilter>("at_risk");
  const [search, setSearch] = React.useState("");
  const [sort, setSort] = React.useState<SortMode>("risk");
  const [page, setPage] = React.useState(0);
  const rows = React.useMemo(() => filterCustomers(data.customers, band, search, sort), [data.customers, band, search, sort]);
  React.useEffect(() => setPage(0), [band, search, sort]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const visible = rows.slice(page * PAGE, page * PAGE + PAGE);
  const truncated = data.customers.length < (data.totals?.with_orders ?? 0);

  const exportCsv = () => {
    const blob = new Blob([customersCsv(rows)], { type: "text/csv;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `churn-${band}-customers.csv`;
    a.click();
    URL.revokeObjectURL(href);
  };

  return (
    <Card>
      <CardHeader
        title="Customers by churn risk"
        description={`${sort === "value" ? "Most spend at risk first (risk × total spend)" : "Highest risk first"}${truncated ? ` (top ${formatNumber(data.customers.length)} of ${formatNumber(data.totals?.with_orders ?? 0)})` : ""}. Open a profile to see the full history.`}
        actions={
          <Button variant="secondary" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
            <Download /> Export CSV
          </Button>
        }
      />
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-control border border-border p-0.5" role="group" aria-label="Risk filter">
            {FILTERS.map((f) => (
              <button key={f.value} type="button" onClick={() => setBand(f.value)} aria-pressed={band === f.value}
                className={cn("rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors",
                  band === f.value ? "bg-surface-2 text-fg" : "text-fg-muted hover:text-fg")}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="pl-8" aria-label="Search customers" />
          </div>
          <div className="flex rounded-control border border-border p-0.5" role="group" aria-label="Sort">
            {([["risk", "Highest risk"], ["value", "Most spend at risk"]] as const).map(([v, label]) => (
              <button key={v} type="button" onClick={() => setSort(v)} aria-pressed={sort === v}
                className={cn("rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors",
                  sort === v ? "bg-surface-2 text-fg" : "text-fg-muted hover:text-fg")}>
                {label}
              </button>
            ))}
          </div>
          <span className="text-xs text-fg-muted">{formatNumber(rows.length)} customers</span>
        </div>

        {visible.length === 0 ? (
          <EmptyState compact title="No customers match" description="Try another risk filter or clear the search." />
        ) : (
          <div className="scrollbar-thin overflow-x-auto rounded-control border border-border">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="bg-surface-2 text-xs text-fg-muted">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Customer</th>
                  <th className="px-3 py-2 text-left font-medium">Churn risk</th>
                  <th className="px-3 py-2 text-left font-medium">Value</th>
                  <th className="px-3 py-2 text-left font-medium">Why</th>
                  <th className="px-3 py-2 text-left font-medium">Recommended action</th>
                  <th className="px-3 py-2 text-right font-medium">Total spend</th>
                  <th className="px-3 py-2 text-right font-medium">Orders</th>
                  <th className="px-3 py-2 text-right font-medium">Last order</th>
                  <th className="px-3 py-2"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => {
                  const meta = c.band ? BAND_META[c.band] : null;
                  return (
                    <tr key={c.profile_id} className="border-t border-border align-top">
                      <td className="px-3 py-2">
                        <div className="font-medium text-fg">{c.name ?? "Unnamed customer"}</div>
                        {c.email && <div className="text-xs text-fg-muted">{c.email}</div>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          {meta && <Badge tone={meta.tone}>{meta.short}</Badge>}
                          <span className="tabular font-medium text-fg">{formatRiskShare(c.probability)}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-fg-muted">{c.value_tier ? TIER_LABEL[c.value_tier] : "—"}</td>
                      <td className="px-3 py-2">
                        {c.reasons.length ? (
                          <ul className="space-y-0.5">
                            {c.reasons.map((r) => (
                              <li key={r.label}>
                                <span className="font-medium text-fg">{r.label}:</span> <span className="text-fg-muted">{r.detail}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-fg-subtle">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="text-fg">{c.action ?? "—"}</div>
                        {c.action_owner && <div className="text-xs text-fg-muted">{c.action_owner}</div>}
                      </td>
                      <td className="tabular px-3 py-2 text-right">{formatInr(c.monetary)}</td>
                      <td className="tabular px-3 py-2 text-right">{formatNumber(c.order_count)}</td>
                      <td className="tabular whitespace-nowrap px-3 py-2 text-right text-fg-muted">
                        {c.recency_days === null ? "—" : `${formatNumber(c.recency_days)} days ago`}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Button asChild variant="ghost" size="xs">
                          <Link href={`/o/${slug}/customers/${c.profile_id}`}>
                            Details <ExternalLink />
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 text-xs text-fg-muted">
            <span>
              Page {page + 1} of {pages}
            </span>
            <Button variant="secondary" size="xs" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>
              Previous
            </Button>
            <Button variant="secondary" size="xs" onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}>
              Next
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
