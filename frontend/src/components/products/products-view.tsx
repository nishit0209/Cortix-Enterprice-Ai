"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Boxes, Check, Database, GitMerge, HelpCircle, Info, Lightbulb, Plus, RefreshCw, Search, Settings2, Sparkles, Split, Trash2, Undo2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { useOrgContext } from "@/components/shell/org-context";
import { DatasetPicker } from "@/components/ask/dataset-picker";
import { JobProgress } from "@/components/jobs/job-progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pager } from "@/components/ui/pager";
import { StatCard } from "@/components/ui/stat-card";
import { FeatureStatusBadge, StatusBadge } from "@/components/ui/status";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { errorMessage } from "@/lib/errors";
import { displayValue } from "@/lib/mdm";
import { useTabParam } from "@/lib/use-tab-param";
import { explainProductMatch } from "@/lib/match-explain";
import { useDatasets } from "@/lib/queries/datasets";
import {
  aliasesToText,
  MATCH_WEIGHT_KEYS,
  PRODUCT_FIELDS,
  searchModeMessage,
  settingsError,
  textToAliases,
  useBulkDecideProductMatches,
  useProductSettings,
  useUndoProductMatch,
  useUpdateProductSettings,
  weightShares,
  useCreateProductSource,
  useDecideCorrection,
  useDecideProductMatch,
  useDeleteProductSource,
  useProductCorrections,
  useProductMatches,
  useProductRuns,
  useProducts,
  useProductSearch,
  useProductSources,
  useStartProductRun,
  type ProductCorrection,
  type ProductMaster,
  type ProductMatch,
  type ProductSettings,
  type ProductSource,
} from "@/lib/queries/products";
import { cn, formatFraction, formatNumber, formatRelative, titleCase } from "@/lib/utils";
import { ColumnMapping, CompareRecords, excludedByPolicy, FeatureBars, ModuleError, NativeSelect, RunList, ScoreBar } from "@/components/mdm/common";

const PRIORITY = ["sku", "name", "brand", "category", "pack_size", "unit", "price", "external_id"];

function useDebounced(value: string, ms = 300) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const PRODUCT_TABS = ["products", "search", "matches", "corrections", "sources", "runs", "settings"] as const;

export function ProductsView() {
  const { slug, can } = useOrgContext();
  const canManage = can("products.manage");
  const canReview = can("products.review");
  const sources = useProductSources(slug);
  const pending = useProductMatches(slug, "pending_review", canReview);
  const proposed = useProductCorrections(slug, "proposed", canReview);
  const runs = useProductRuns(slug);
  const start = useStartProductRun(slug);
  const [job, setJob] = React.useState<{ id: string; kind: string } | null>(null);
  const [tab, setTab] = useTabParam(PRODUCT_TABS, "products");
  const count = (items: unknown[] | undefined, more: boolean) => (items ? `${formatNumber(items.length)}${more ? "+" : ""}` : "—");

  const run = async (kind: "normalize" | "enrich") => {
    try {
      const res = await start.mutateAsync(kind);
      setJob({ id: res.job_id, kind });
      toast.success(kind === "normalize" ? "Normalization started" : "Enrichment started");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product 360"
        badge={<FeatureStatusBadge status="prototype" />}
        description="Normalize product feeds into stable masters: SKU, brand and unit normalization, duplicate and variant matching with review, quality scores, approved corrections and semantic search."
        actions={
          canManage && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => run("enrich")} disabled={!!job || start.isPending}>
                <Wand2 /> Suggest corrections
              </Button>
              <Button onClick={() => run("normalize")} loading={start.isPending} disabled={!!job}>
                <RefreshCw /> Normalize & match
              </Button>
            </div>
          )
        }
      />
      {job && (
        <Card className="p-4">
          <JobProgress
            org={slug}
            jobId={job.id}
            title={job.kind === "normalize" ? "Normalizing products" : "Suggesting corrections"}
            onDone={() => {
              void runs.refetch();
              setTimeout(() => setJob(null), 4000);
            }}
          />
        </Card>
      )}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Product 360 summary">
        <StatCard label="Sources" icon={<Database />} loading={sources.isLoading} value={sources.data ? formatNumber(sources.data.length) : "—"} hint={sources.data ? `${formatNumber(sources.data.reduce((a, s) => a + s.record_count, 0))} records` : undefined} />
        <StatCard label="Matches to review" icon={<GitMerge />} accent="warning" loading={canReview && pending.isLoading} value={canReview ? count(pending.items, pending.hasNext) : "—"} />
        <StatCard label="Proposed corrections" icon={<Wand2 />} accent="teal" loading={canReview && proposed.isLoading} value={canReview ? count(proposed.items, proposed.hasNext) : "—"} />
        <StatCard
          label="Last run"
          icon={<RefreshCw />}
          accent="success"
          loading={runs.isLoading}
          value={runs.items?.[0] ? <StatusBadge status={runs.items[0].status} /> : "Never"}
          hint={runs.items?.[0] ? `${titleCase(runs.items[0].kind)} · ${formatRelative(runs.items[0].finished_at ?? runs.items[0].created_at)}` : undefined}
        />
      </section>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Product 360 sections" className="flex-wrap">
          <TabsTrigger value="products">
            <Boxes /> Products
          </TabsTrigger>
          <TabsTrigger value="search">
            <Sparkles /> Search
          </TabsTrigger>
          {canReview && (
            <TabsTrigger value="matches">
              <GitMerge /> Match review
            </TabsTrigger>
          )}
          {canReview && (
            <TabsTrigger value="corrections">
              <Wand2 /> Corrections
            </TabsTrigger>
          )}
          <TabsTrigger value="sources">
            <Database /> Sources
          </TabsTrigger>
          <TabsTrigger value="runs">
            <RefreshCw /> Runs
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings2 /> Matching settings
          </TabsTrigger>
        </TabsList>
        <TabsContent value="products">
          <MasterList />
        </TabsContent>
        <TabsContent value="search">
          <SemanticSearch />
        </TabsContent>
        {canReview && (
          <TabsContent value="matches">
            <MatchReview />
          </TabsContent>
        )}
        {canReview && (
          <TabsContent value="corrections">
            <Corrections />
          </TabsContent>
        )}
        <TabsContent value="sources">
          <Sources />
        </TabsContent>
        <TabsContent value="runs">
          <Card>
            <CardHeader title="Runs" description="Normalization rebuilds masters (ids stay stable, review decisions and approved corrections are kept). Enrichment proposes corrections from local rules." />
            <CardContent>
              {runs.isError ? (
                <ModuleError compact error={runs.error} what="Product runs" onRetry={() => void runs.refetch()} />
              ) : (
                <>
                  <RunList runs={runs.items} loading={runs.isLoading} empty={<EmptyState compact icon={<RefreshCw />} title="No runs yet" description="Map a source, then normalize." />} />
                  <Pager page={runs.page} hasPrev={runs.hasPrev} hasNext={runs.hasNext} onPrev={runs.goPrev} onNext={runs.goNext} loading={runs.isFetching} />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="settings">
          <MatchingSettings canEdit={canManage} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

const WEIGHT_LABEL: Record<string, string> = {
  name: "Product name",
  sku: "SKU / item code",
  size: "Pack size",
  price: "Price",
  brand: "Brand",
};

const pct = (v: number) => Math.round(v * 1000) / 10;

/** Matching thresholds, signal weights and brand aliases (GET/PATCH /products/settings). Applies on the next run. */
function MatchingSettings({ canEdit }: { canEdit: boolean }) {
  const { slug } = useOrgContext();
  const settings = useProductSettings(slug);
  const save = useUpdateProductSettings(slug);
  const [auto, setAuto] = React.useState("");
  const [review, setReview] = React.useState("");
  const [weights, setWeights] = React.useState<Record<string, string>>({});
  const [aliases, setAliases] = React.useState("");
  const load = React.useCallback((d: ProductSettings, useDefaults = false) => {
    const src = useDefaults ? d.defaults : d;
    setAuto(String(pct(src.auto_threshold)));
    setReview(String(pct(src.review_threshold)));
    setWeights(Object.fromEntries(MATCH_WEIGHT_KEYS.map((k) => [k, String(src.weights[k] ?? 0)])));
    if (!useDefaults) setAliases(aliasesToText(d.brand_aliases));
  }, []);
  React.useEffect(() => {
    if (settings.data) load(settings.data);
  }, [settings.data, load]);
  if (settings.isError) return <Card><ModuleError error={settings.error} what="Matching settings" onRetry={() => void settings.refetch()} /></Card>;
  if (!settings.data) return <Skeleton className="h-96 rounded-card" />;
  const numWeights = Object.fromEntries(
    MATCH_WEIGHT_KEYS.map((k) => [k, (weights[k] ?? "").trim() === "" ? NaN : Number(weights[k])]),
  ) as ProductSettings["weights"];
  const autoN = Number(auto) / 100;
  const reviewN = Number(review) / 100;
  const parsed = textToAliases(aliases);
  const problem =
    auto.trim() === "" || review.trim() === ""
      ? "Enter both thresholds."
      : settingsError(autoN, reviewN, numWeights) ?? (parsed.bad.length ? `Brand aliases: line ${parsed.bad.join(", ")} needs the form “alias = brand”.` : null);
  const shares = weightShares(numWeights);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    try {
      await save.mutateAsync({ auto_threshold: autoN, review_threshold: reviewN, weights: numWeights, brand_aliases: parsed.aliases });
      toast.success("Matching settings saved. Run “Normalize & match” to apply them.");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Card>
        <CardHeader
          title="When are two records the same product?"
          description="Every pair of records gets a match score from 0 to 100%. These two lines decide what happens to it. Changes apply on the next “Normalize & match” run; decisions a reviewer already made are kept."
        />
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="ps-auto" label="Merge automatically at or above (%)" hint={`Default ${pct(settings.data.defaults.auto_threshold)}%. Higher = fewer automatic merges, more pairs to review.`}>
              <Input type="number" min={1} max={100} step={0.5} value={auto} onChange={(e) => setAuto(e.target.value)} disabled={!canEdit} />
            </Field>
            <Field id="ps-review" label="Send to review at or above (%)" hint={`Default ${pct(settings.data.defaults.review_threshold)}%. Pairs below this are treated as different products.`}>
              <Input type="number" min={1} max={99} step={0.5} value={review} onChange={(e) => setReview(e.target.value)} disabled={!canEdit} />
            </Field>
          </div>
          {Number.isFinite(autoN) && Number.isFinite(reviewN) && reviewN < autoN && (
            <ul className="grid gap-1.5 text-sm sm:grid-cols-3" aria-label="What each score range does">
              <li className="rounded-md border border-success/30 bg-success-soft px-3 py-2 text-success">{auto}% – 100%: merged automatically</li>
              <li className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-warning">{review}% – below {auto}%: a person reviews</li>
              <li className="rounded-md border border-border bg-surface-2 px-3 py-2 text-fg-muted">below {review}%: kept separate</li>
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader
          title="How much each signal counts"
          description="Weights are relative (0–10): 2 counts twice as much as 1. Fixed safety rules still apply on top: a different pack size is never merged, and different brands score at most 50%."
        />
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {MATCH_WEIGHT_KEYS.map((k) => (
              <Field key={k} id={`ps-w-${k}`} label={WEIGHT_LABEL[k]} hint={`${shares[k] ?? 0}% of the score · default ${settings.data.defaults.weights[k]}`}>
                <Input type="number" min={0} max={10} step={0.05} value={weights[k] ?? ""} onChange={(e) => setWeights((w) => ({ ...w, [k]: e.target.value }))} disabled={!canEdit} />
              </Field>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Brand aliases" description="One per line, written “alias = brand”, for spellings suppliers use for the same brand (e.g. Sahyadri Ltd = Sahyadri)." />
        <CardContent>
          <Field id="ps-aliases" label="Aliases" hint={`${Object.keys(parsed.aliases).length} alias${Object.keys(parsed.aliases).length === 1 ? "" : "es"}`}>
            <Textarea rows={5} value={aliases} onChange={(e) => setAliases(e.target.value)} disabled={!canEdit} className="font-mono text-xs" />
          </Field>
        </CardContent>
      </Card>
      {canEdit ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {problem && <p className="mr-auto text-sm text-danger" role="alert">{problem}</p>}
          <Button type="button" variant="ghost" onClick={() => load(settings.data!, true)}>
            Reset thresholds and weights to defaults
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!!problem}>
            Save settings
          </Button>
        </div>
      ) : (
        <p className="flex items-center gap-1.5 text-sm text-fg-muted">
          <Info className="size-4" aria-hidden /> Only users who manage Product 360 can change these settings.
        </p>
      )}
    </form>
  );
}

export function QualityCell({ value }: { value: number | null }) {
  // apps/products scores quality on 0-100.
  return <ScoreBar value={value === null ? null : value / 100} label="Quality score" />;
}

function MasterList() {
  const { slug } = useOrgContext();
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [brand, setBrand] = React.useState("");
  const [category, setCategory] = React.useState("");
  const term = useDebounced(search.trim());
  const b = useDebounced(brand.trim());
  const c = useDebounced(category.trim());
  const list = useProducts(slug, { search: term || undefined, brand: b || undefined, category: c || undefined });
  const columns = React.useMemo<DataTableColumn<ProductMaster>[]>(
    () => [
      {
        id: "name",
        accessorFn: (p) => p.name,
        header: "Product",
        cell: ({ row }) => (
          <Link href={`/o/${slug}/products/${row.original.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
            {row.original.name}
          </Link>
        ),
      },
      { id: "sku", accessorFn: (p) => p.sku ?? "", header: "SKU", cell: ({ row }) => <span className="font-mono text-xs">{row.original.sku ?? "—"}</span> },
      { id: "brand", accessorFn: (p) => p.brand ?? "", header: "Brand", cell: ({ row }) => row.original.brand ?? "—" },
      { id: "category", accessorFn: (p) => p.category ?? "", header: "Category", cell: ({ row }) => row.original.category ?? "—" },
      { id: "size", accessorFn: (p) => p.size ?? "", header: "Size", cell: ({ row }) => row.original.size ?? "—" },
      { id: "price", accessorFn: (p) => p.price ?? 0, header: "Price", meta: { align: "right" }, cell: ({ row }) => <span className="tabular">{row.original.price === null ? "—" : formatNumber(row.original.price)}</span> },
      { id: "records", accessorFn: (p) => p.record_count, header: "Records", meta: { align: "right" }, cell: ({ row }) => <span className="tabular">{formatNumber(row.original.record_count)}</span> },
      { id: "quality", accessorFn: (p) => p.quality ?? 0, header: "Quality", cell: ({ row }) => <QualityCell value={row.original.quality} /> },
    ],
    [slug],
  );
  if (list.isError) return <Card><ModuleError error={list.error} what="Product masters" onRetry={() => void list.refetch()} /></Card>;
  const filtered = term || b || c;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, SKU or brand" className="pl-8" aria-label="Search products" />
        </div>
        <Input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Brand" className="w-36" aria-label="Brand filter" />
        <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="w-36" aria-label="Category filter" />
      </div>
      <DataTable
        caption="Product masters"
        columns={columns}
        data={list.items}
        loading={list.isLoading}
        getRowId={(p) => p.id}
        pageSize={50}
        columnToggle={false}
        onRowClick={(p) => router.push(`/o/${slug}/products/${p.id}`)}
        emptyState={
          <EmptyState
            compact
            icon={<Boxes />}
            title={filtered ? "No matching products" : "No product masters yet"}
            description={filtered ? "Try other filters." : "Map a supplier or catalog dataset under Sources, then run Normalize & match."}
          />
        }
      />
      <Pager page={list.page} hasPrev={list.hasPrev} hasNext={list.hasNext} onPrev={list.goPrev} onNext={list.goNext} loading={list.isFetching} />
    </div>
  );
}

function SemanticSearch() {
  const { slug } = useOrgContext();
  const [input, setInput] = React.useState("");
  const [q, setQ] = React.useState("");
  const res = useProductSearch(slug, q);
  const notice = res.data ? searchModeMessage(res.data) : null;
  return (
    <Card>
      <CardHeader title="Search products" description="Describe what you're looking for; semantic search runs on local embeddings, nothing leaves this server." />
      <CardContent className="space-y-3">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQ(input.trim());
          }}
        >
          <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. 1 litre toned milk pouch" maxLength={500} aria-label="Search query" />
          <Button type="submit" disabled={!input.trim()} loading={res.isFetching}>
            <Search /> Search
          </Button>
        </form>
        {res.data && (
          <div className="flex items-center gap-2 text-xs">
            <Badge tone={res.data.search_mode === "semantic" ? "success" : "warning"}>{res.data.search_mode === "semantic" ? "Semantic" : "Keyword"}</Badge>
            {notice && (
              <span role="status" className="flex items-center gap-1 text-fg-muted">
                <Info className="size-3.5" /> {notice}
              </span>
            )}
          </div>
        )}
        {res.isError ? (
          <ModuleError compact error={res.error} what="Product search" />
        ) : res.data && !res.data.items.length ? (
          <EmptyState compact icon={<Search />} title="No products found" />
        ) : (
          <ul className="divide-y divide-border">
            {(res.data?.items ?? []).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <Link href={`/o/${slug}/products/${p.id}`} className="font-medium hover:underline">
                    {p.name}
                  </Link>
                  <p className="text-xs text-fg-muted">{[p.brand, p.category, p.size, p.sku].filter(Boolean).join(" · ")}</p>
                </div>
                {typeof p.score === "number" && <span className="tabular text-xs text-fg-muted">relevance {formatFraction(p.score, 0)}</span>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function MatchReview() {
  const { slug } = useOrgContext();
  const [status, setStatus] = React.useState("pending_review");
  const list = useProductMatches(slug, status);
  const bulk = useBulkDecideProductMatches(slug);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [ask, setAsk] = React.useState<"confirm" | "reject" | null>(null);
  const pendingView = status === "pending_review";
  const pageIds = React.useMemo(() => (pendingView ? (list.items ?? []).filter((m) => m.status === "pending_review").map((m) => m.id) : []), [list.items, pendingView]);
  // Selection is per page: drop ids that are no longer shown (decided elsewhere, another page or filter).
  React.useEffect(() => {
    setSelected((s) => {
      const keep = new Set([...s].filter((id) => pageIds.includes(id)));
      return keep.size === s.size ? s : keep;
    });
  }, [pageIds]);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const runBulk = async () => {
    if (!ask) return;
    try {
      const res = await bulk.mutateAsync({ ids: [...selected], decision: ask });
      const what = ask === "confirm" ? "merged" : "kept apart";
      toast.success(`${formatNumber(res.decided)} pair${res.decided === 1 ? "" : "s"} ${what}${res.skipped ? ` · ${formatNumber(res.skipped)} already decided` : ""}`);
      setSelected(new Set());
      setAsk(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  if (list.isError) return <Card><ModuleError error={list.error} what="Match review" onRetry={() => void list.refetch()} /></Card>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-sm text-fg-muted">
          {status === "recent"
            ? "Your latest decisions, newest first. Undo puts a pair back in the queue; undoing a merge splits the product again."
            : "Pairs the matcher was not sure about. Each duplicate you merge leaves one product in the catalog, so search, quality and reports count it once; keeping a pair apart stops it from being suggested again."}
        </p>
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Match status" className="w-auto">
          <option value="pending_review">Pending review</option>
          <option value="recent">Recently decided (undo)</option>
          <option value="confirmed">Confirmed</option>
          <option value="rejected">Rejected</option>
          <option value="auto_merged">Auto-merged</option>
        </NativeSelect>
      </div>
      {pendingView && pageIds.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={allOnPage}
              onCheckedChange={(v) => setSelected(v === true ? new Set(pageIds) : new Set())}
              aria-label="Select every pair on this page"
            />
            {selected.size ? `${formatNumber(selected.size)} selected` : "Select all on this page"}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" disabled={!selected.size || bulk.isPending} onClick={() => setAsk("reject")}>
              <Split /> Different products{selected.size ? ` (${selected.size})` : ""}
            </Button>
            <Button size="sm" disabled={!selected.size || bulk.isPending} onClick={() => setAsk("confirm")}>
              <GitMerge /> Same product{selected.size ? ` (${selected.size})` : ""}
            </Button>
          </div>
        </Card>
      )}
      {list.isLoading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : !list.items?.length ? (
        <Card>
          <EmptyState
            icon={<Check />}
            title={pendingView ? "Nothing to review" : status === "recent" ? "No decisions yet" : "No matches with this status"}
          />
        </Card>
      ) : (
        list.items.map((m) => (
          <ProductMatchCard
            key={m.id}
            match={m}
            selected={pendingView ? selected.has(m.id) : undefined}
            onSelect={pendingView ? (on) => toggle(m.id, on) : undefined}
          />
        ))
      )}
      <Pager page={list.page} hasPrev={list.hasPrev} hasNext={list.hasNext} onPrev={list.goPrev} onNext={list.goNext} loading={list.isFetching} />
      <ConfirmDialog
        open={ask !== null}
        onOpenChange={(o) => !o && setAsk(null)}
        tone={ask === "confirm" ? "default" : "danger"}
        title={ask === "confirm" ? `Merge ${selected.size} pair${selected.size === 1 ? "" : "s"}?` : `Keep ${selected.size} pair${selected.size === 1 ? "" : "s"} apart?`}
        description={
          ask === "confirm"
            ? "Each selected pair becomes one master product. Check the pairs first: a wrong merge mixes two products' prices and suppliers. You can undo any of them from “Recently decided”."
            : "The selected pairs stay separate products and are not suggested again. You can undo any of them from “Recently decided”."
        }
        confirmLabel={ask === "confirm" ? "Merge" : "Keep apart"}
        loading={bulk.isPending}
        onConfirm={runBulk}
      />
    </div>
  );
}

function ProductMatchCard({ match, selected, onSelect }: { match: ProductMatch; selected?: boolean; onSelect?: (on: boolean) => void }) {
  const { slug } = useOrgContext();
  const decide = useDecideProductMatch(slug);
  const undo = useUndoProductMatch(slug);
  const [note, setNote] = React.useState("");
  const [askUndo, setAskUndo] = React.useState(false);
  const pending = match.status === "pending_review";
  const decided = match.status === "confirmed" || match.status === "rejected";
  const run = async (decision: "confirm" | "reject") => {
    try {
      await decide.mutateAsync({ id: match.id, decision, note });
      toast.success(decision === "confirm" ? "Merged into one product" : "Kept as separate products");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const runUndo = async () => {
    try {
      await undo.mutateAsync(match.id);
      toast.success(match.status === "confirmed" ? "Merge undone; the pair is back in review" : "Decision undone; the pair is back in review");
      setAskUndo(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const label = (r: ProductMatch["record_a"]) => (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge tone="outline">{r.source_system ?? "source"}</Badge>
      <span className="font-mono text-[11px]">{r.source_key}</span>
      {r.master_id && (
        <Link className="text-[11px] text-accent hover:underline" href={`/o/${slug}/products/${r.master_id}`}>
          master
        </Link>
      )}
    </span>
  );
  return (
    <Card className={cn("space-y-3 p-4", selected && "ring-2 ring-accent/40")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onSelect && pending && (
            <Checkbox checked={!!selected} onCheckedChange={(v) => onSelect(v === true)} aria-label="Select this pair for a bulk decision" />
          )}
          <ScoreBar value={match.score} label="Match score" />
          <StatusBadge status={match.status} />
          {decided && match.decided_at && <span className="text-xs text-fg-muted">decided {formatRelative(match.decided_at)}</span>}
        </div>
        {pending && (
          <div className="flex flex-wrap items-center gap-2">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className="h-8 w-48" aria-label="Decision note" maxLength={500} />
            <Button size="sm" variant="secondary" onClick={() => void run("reject")} disabled={decide.isPending}>
              <Split /> Different products
            </Button>
            <Button size="sm" onClick={() => void run("confirm")} loading={decide.isPending}>
              <GitMerge /> Same product
            </Button>
          </div>
        )}
        {decided && (
          <Button size="sm" variant="secondary" onClick={() => setAskUndo(true)} disabled={undo.isPending}>
            <Undo2 /> Undo decision
          </Button>
        )}
      </div>
      {match.note && decided && <p className="text-xs text-fg-muted">Note: {match.note}</p>}
      <MatchReasons match={match} />
      <CompareRecords
        a={{ ...(match.record_a.attributes ?? {}), ...prefixed(match.record_a.normalized) }}
        b={{ ...(match.record_b.attributes ?? {}), ...prefixed(match.record_b.normalized) }}
        labelA={label(match.record_a)}
        labelB={label(match.record_b)}
        priority={PRIORITY}
        primary={PRIORITY}
        details={
          <div className="space-y-2">
            <p className="text-xs font-medium text-fg-muted">Matcher scores (0–100%)</p>
            <FeatureBars features={match.features} />
          </div>
        }
      />
      {pending && (
        <p className="text-xs text-fg-muted">
          <strong className="font-medium text-fg">Same product</strong>: the two records become one master product, with both
          suppliers linked. <strong className="font-medium text-fg">Different products</strong>: they stay two products and
          this pair is not suggested again.
        </p>
      )}
      <ConfirmDialog
        open={askUndo}
        onOpenChange={setAskUndo}
        tone="default"
        title="Undo this decision?"
        description={
          match.status === "confirmed"
            ? "The merged product is split back into two products (unless other confirmed pairs still link the records), and this pair returns to the review queue."
            : "This pair returns to the review queue so it can be decided again. No products change."
        }
        confirmLabel="Undo"
        loading={undo.isPending}
        onConfirm={runUndo}
      />
    </Card>
  );
}

const TONE = {
  same: { icon: <Check className="size-3.5" />, cls: "border-success/30 bg-success-soft text-success" },
  different: { icon: <AlertTriangle className="size-3.5" />, cls: "border-warning/40 bg-warning-soft text-warning" },
  unknown: { icon: <HelpCircle className="size-3.5" />, cls: "border-border bg-surface-2 text-fg-muted" },
} as const;

/** Why this pair is in review, in plain words, plus a short guide to deciding. */
function MatchReasons({ match }: { match: ProductMatch }) {
  const { signals, hint } = explainProductMatch(match.features, match.record_a, match.record_b);
  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-1.5" aria-label="Why this pair is in review">
        {signals.map((s) => (
          <li key={s.key} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs", TONE[s.tone].cls)}>
            {TONE[s.tone].icon}
            {s.text}
          </li>
        ))}
      </ul>
      <p className="flex items-start gap-1.5 text-xs text-fg-muted">
        <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
        <span>
          <span className="font-medium text-fg">How to decide: </span>
          {hint}
        </span>
      </p>
    </div>
  );
}

function prefixed(n: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(n ?? {})) if (v !== null && typeof v !== "object") out[`normalized ${k}`] = v;
  return out;
}

function Corrections() {
  const { slug } = useOrgContext();
  const [status, setStatus] = React.useState("proposed");
  const list = useProductCorrections(slug, status);
  const decide = useDecideCorrection(slug);
  const act = async (c: ProductCorrection, decision: "approve" | "reject") => {
    try {
      await decide.mutateAsync({ id: c.id, decision });
      toast.success(decision === "approve" ? "Applied to the product" : "Correction rejected");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  if (list.isError) return <Card><ModuleError error={list.error} what="Corrections" onRetry={() => void list.refetch()} /></Card>;
  return (
    <Card>
      <CardHeader
        title="Corrections"
        description="Proposed by people or by enrichment rules. Nothing changes until a reviewer approves; approved values survive re-runs."
        actions={
          <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Correction status" className="w-auto">
            <option value="proposed">Proposed</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </NativeSelect>
        }
      />
      <CardContent>
        {list.isLoading ? (
          <Skeleton className="h-40" />
        ) : !list.items?.length ? (
          <EmptyState compact icon={<Wand2 />} title="No corrections" description={status === "proposed" ? "Run Suggest corrections or propose one from a product page." : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-fg-muted">
                <tr>
                  <th className="py-2 pr-3 text-left font-medium">Product</th>
                  <th className="py-2 pr-3 text-left font-medium">Field</th>
                  <th className="py-2 pr-3 text-left font-medium">Change</th>
                  <th className="py-2 pr-3 text-left font-medium">Why</th>
                  <th className="py-2 text-right font-medium" />
                </tr>
              </thead>
              <tbody>
                {list.items.map((c) => (
                  <tr key={c.id} className="border-t border-border align-top">
                    <td className="py-2 pr-3">
                      <Link href={`/o/${slug}/products/${c.master_id}`} className="text-accent hover:underline">
                        Open
                      </Link>
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs">{c.field}</td>
                    <td className="py-2 pr-3">
                      <span className="text-fg-muted line-through">{displayValue(c.old_value) || "—"}</span> → <span className="font-medium">{displayValue(c.new_value)}</span>
                    </td>
                    <td className="py-2 pr-3 text-xs text-fg-muted">
                      {c.reason || "—"}
                      <span className="block text-fg-subtle">
                        {titleCase(c.origin)}
                        {c.confidence !== null ? ` · ${formatFraction(c.confidence, 0)} confidence` : ""} · {formatRelative(c.created_at)}
                      </span>
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {c.status === "proposed" ? (
                        <span className="inline-flex gap-1">
                          <Button size="xs" variant="secondary" onClick={() => void act(c, "reject")} disabled={decide.isPending}>
                            <X /> Reject
                          </Button>
                          <Button size="xs" onClick={() => void act(c, "approve")} disabled={decide.isPending}>
                            <Check /> Approve
                          </Button>
                        </span>
                      ) : (
                        <StatusBadge status={c.status} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={list.page} hasPrev={list.hasPrev} hasNext={list.hasNext} onPrev={list.goPrev} onNext={list.goNext} loading={list.isFetching} />
      </CardContent>
    </Card>
  );
}

function Sources() {
  const { slug, can } = useOrgContext();
  const canManage = can("products.manage");
  const sources = useProductSources(slug);
  const datasets = useDatasets(slug);
  const del = useDeleteProductSource(slug);
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState<ProductSource | null>(null);
  if (sources.isError) return <Card><ModuleError error={sources.error} what="Product sources" onRetry={() => void sources.refetch()} /></Card>;
  return (
    <Card>
      <CardHeader
        title="Sources"
        description="Supplier feeds and catalogs mapped to product fields. Lower priority numbers are trusted more when values disagree."
        actions={
          canManage && (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus /> Map a dataset
            </Button>
          )
        }
      />
      <CardContent>
        {sources.isLoading ? (
          <Skeleton className="h-32" />
        ) : !(sources.data ?? []).length ? (
          <EmptyState compact icon={<Database />} title="No sources mapped" />
        ) : (
          <ul className="divide-y divide-border">
            {sources.data!.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{s.name}</span>
                    <StatusBadge status={s.status} />
                    <span className="text-xs text-fg-subtle">priority {s.priority}</span>
                  </div>
                  <p className="text-xs text-fg-muted">
                    <Link href={`/o/${slug}/data/datasets/${s.dataset_id}`} className="hover:underline">
                      {(datasets.data ?? []).find((d) => d.id === s.dataset_id)?.name ?? "Dataset"}
                    </Link>{" "}
                    · {formatNumber(s.record_count)} records · {s.last_synced_at ? `synced ${formatRelative(s.last_synced_at)}` : "not synced yet"}
                  </p>
                  <p className="text-xs text-fg-subtle">
                    {Object.entries(s.mapping)
                      .map(([k, v]) => `${k} ← ${Array.isArray(v) ? v.join(", ") : v}`)
                      .join(" · ")}
                  </p>
                  {s.last_error && <p className="text-xs text-danger">{s.last_error}</p>}
                </div>
                {canManage && (
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${s.name}`} onClick={() => setPending(s)}>
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <AddProductSource open={open} onOpenChange={setOpen} />
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title={`Remove "${pending?.name ?? ""}"?`}
        description="Its records leave the masters on the next normalization run."
        confirmLabel="Remove source"
        loading={del.isPending}
        onConfirm={async () => {
          if (!pending) return;
          try {
            await del.mutateAsync(pending.id);
            setPending(null);
            toast.success("Source removed");
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
      />
    </Card>
  );
}

function AddProductSource({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { slug } = useOrgContext();
  const datasets = useDatasets(slug);
  const create = useCreateProductSource(slug);
  const [datasetId, setDatasetId] = React.useState<string | null>(null);
  const [mapping, setMapping] = React.useState<Record<string, string | string[]>>({});
  const [name, setName] = React.useState("");
  const [priority, setPriority] = React.useState("100");
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!open) {
      setDatasetId(null);
      setMapping({});
      setName("");
      setError(null);
    }
  }, [open]);
  const submit = async () => {
    setError(null);
    if (!datasetId) return setError("Choose a dataset.");
    if (!mapping.name && !mapping.sku) return setError("Map at least the product name or SKU.");
    try {
      await create.mutateAsync({ dataset_id: datasetId, mapping, name: name.trim() || undefined, priority: Number(priority) || 100 });
      toast.success("Source mapped. Run Normalize & match to load it.");
      onOpenChange(false);
    } catch (e) {
      const blocked = excludedByPolicy(e);
      setError(blocked.length ? `Masked or denied for you by the data policy: ${blocked.join(", ")}` : errorMessage(e));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader title="Map a dataset to product fields" />
        <DialogBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <span className="mb-1 block text-xs font-medium">Dataset</span>
              <DatasetPicker datasets={datasets.data ?? []} value={datasetId} onChange={(id) => (setDatasetId(id), setMapping({}))} />
            </div>
            <Field id="ps-name" label="Name">
              <Input id="ps-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
            </Field>
            <Field id="ps-priority" label="Priority">
              <Input id="ps-priority" type="number" min={0} max={10000} value={priority} onChange={(e) => setPriority(e.target.value)} />
            </Field>
          </div>
          <ColumnMapping
            org={slug}
            datasetId={datasetId}
            fields={[...PRODUCT_FIELDS.map((k) => ({ key: k, label: titleCase(k.replace(/_/g, " ")) })), { key: "attributes", label: "Extra attributes", multi: true }]}
            value={mapping}
            onChange={setMapping}
          />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} loading={create.isPending}>
            Save mapping
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
