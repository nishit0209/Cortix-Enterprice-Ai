"use client";

/** Product 360 (API_SPECIFICATION Phase 7; as built in `apps/products/views.py`). */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, fetchAll, type Query } from "@/lib/api";
import { isUnavailableEndpoint } from "@/lib/errors";
import type { JobAccepted } from "./customers";
import { useCursorList } from "./paged";

const o = (org: string) => `/orgs/${encodeURIComponent(org)}/products`;
const retry = (n: number, e: unknown) => !isUnavailableEndpoint(e) && n < 1;

export interface ProductSource {
  id: string;
  name: string;
  source_system: string;
  dataset_id: string;
  mapping: Record<string, string | string[]>;
  priority: number;
  status: string;
  last_error: string | null;
  record_count: number;
  last_synced_at: string | null;
  created_at: string;
}

export interface ProductRun {
  id: string;
  kind: string;
  status: string;
  job_id: string | null;
  options: Record<string, unknown>;
  stats: Record<string, unknown> | null;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface ProductMaster {
  id: string;
  sku: string | null;
  name: string;
  brand: string | null;
  category: string | null;
  size: string | null;
  price: number | null;
  record_count: number;
  sources: string[];
  quality: number | null;
  updated_at: string;
  score?: number;
}

export interface ProductRecord {
  id: string;
  source_system?: string;
  source_key?: string;
  attributes?: Record<string, unknown>;
  normalized?: Record<string, unknown>;
  master_id?: string | null;
}

export interface ProductMatch {
  id: string;
  score: number;
  status: string;
  features: Record<string, unknown>;
  record_a: ProductRecord;
  record_b: ProductRecord;
  note: string;
  decided_at: string | null;
  created_at: string;
}

export interface ProductCorrection {
  id: string;
  master_id: string;
  field: string;
  old_value: unknown;
  new_value: unknown;
  reason: string;
  confidence: number | null;
  origin: string;
  status: string;
  decided_at: string | null;
  applied_at: string | null;
  note: string;
  created_at: string;
}

export interface ProductAttribute {
  key: string;
  value: unknown;
  origin: string;
}

export interface ProductDetail extends ProductMaster {
  values: Record<string, unknown>;
  overrides: Record<string, unknown>;
  quality_detail: { completeness: number; validity: number; consistency: number; overall: number; issues: unknown } | null;
  attributes: ProductAttribute[];
  records: ProductRecord[];
  matches: ProductMatch[];
  corrections: ProductCorrection[];
}

export interface ProductSearchResult {
  query: string;
  search_mode: "semantic" | "text";
  reason: string | null;
  items: ProductMaster[];
}

export const productKeys = {
  all: (org: string) => ["org", org, "products"] as const,
  list: (org: string) => ["org", org, "products", "list"] as const,
  detail: (org: string, id: string) => ["org", org, "products", "detail", id] as const,
  sources: (org: string) => ["org", org, "products", "sources"] as const,
  runs: (org: string) => ["org", org, "products", "runs"] as const,
  matches: (org: string) => ["org", org, "products", "matches"] as const,
  corrections: (org: string) => ["org", org, "products", "corrections"] as const,
  search: (org: string, q: string, brand: string, category: string) => ["org", org, "products", "search", q, brand, category] as const,
  settings: (org: string) => ["org", org, "products", "settings"] as const,
};

export const MATCH_WEIGHT_KEYS = ["name", "sku", "size", "price", "brand"] as const;
export type MatchWeightKey = (typeof MATCH_WEIGHT_KEYS)[number];

export interface ProductSettings {
  auto_threshold: number;
  review_threshold: number;
  weights: Record<MatchWeightKey, number>;
  brand_aliases: Record<string, string>;
  defaults: { auto_threshold: number; review_threshold: number; weights: Record<MatchWeightKey, number> };
}

/** Server-side limit of one bulk review call (`apps/products/services.BULK_LIMIT`). */
export const BULK_MATCH_LIMIT = 200;

export const PRODUCT_FIELDS = ["sku", "name", "brand", "category", "price", "pack_size", "unit", "external_id"] as const;
export const CORRECTABLE_FIELDS = ["name", "brand", "category", "size", "price", "sku"] as const;

export function useProducts(org: string, query: Query) {
  return useCursorList<ProductMaster>(productKeys.list(org), o(org), { query });
}

export function useProduct(org: string, id: string) {
  return useQuery({ queryKey: productKeys.detail(org, id), retry, queryFn: ({ signal }) => api.get<ProductDetail>(`${o(org)}/${id}`, { signal }) });
}

export function useProductSources(org: string) {
  return useQuery({ queryKey: productKeys.sources(org), retry, queryFn: ({ signal }) => fetchAll<ProductSource>(`${o(org)}/sources`, { signal }) });
}

export function useProductRuns(org: string) {
  return useCursorList<ProductRun>(productKeys.runs(org), `${o(org)}/runs`, { limit: 20 });
}

/** `status` "recent" = decisions a reviewer made, newest first (the list the Undo button works from). */
export function useProductMatches(org: string, status: string, enabled = true) {
  const query = status === "recent" ? { status: "confirmed,rejected", order: "recent" } : { status };
  return useCursorList<ProductMatch>(productKeys.matches(org), `${o(org)}/matches`, { query, limit: 20, enabled });
}

export function useProductCorrections(org: string, status: string, enabled = true) {
  return useCursorList<ProductCorrection>(productKeys.corrections(org), `${o(org)}/corrections`, { query: { status }, limit: 25, enabled });
}

export function useProductSearch(org: string, q: string, brand = "", category = "") {
  return useQuery({
    queryKey: productKeys.search(org, q, brand, category),
    enabled: q.trim().length > 0,
    retry,
    queryFn: ({ signal }) =>
      api.post<ProductSearchResult>(`${o(org)}/search`, { query: q.trim(), k: 30, brand: brand || undefined, category: category || undefined }, { signal }),
  });
}

function useInvalidate(org: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: productKeys.all(org) });
}

export function useCreateProductSource(org: string) {
  const inv = useInvalidate(org);
  return useMutation({
    mutationFn: (body: { dataset_id: string; mapping: Record<string, string | string[]>; name?: string; priority?: number }) => api.post<ProductSource>(`${o(org)}/sources`, body),
    onSuccess: inv,
  });
}

export function useDeleteProductSource(org: string) {
  const inv = useInvalidate(org);
  return useMutation({ mutationFn: (id: string) => api.delete(`${o(org)}/sources/${id}`), onSuccess: inv });
}

export function useStartProductRun(org: string) {
  const inv = useInvalidate(org);
  return useMutation({ mutationFn: (kind: "normalize" | "enrich") => api.post<JobAccepted>(`${o(org)}/${kind}`, {}), onSuccess: inv });
}

export function useDecideProductMatch(org: string) {
  const inv = useInvalidate(org);
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: "confirm" | "reject"; note?: string }) =>
      api.post<ProductMatch>(`${o(org)}/matches/${id}/decision`, { decision, note: note || undefined }),
    onSuccess: inv,
  });
}

export function useUndoProductMatch(org: string) {
  const inv = useInvalidate(org);
  return useMutation({ mutationFn: (id: string) => api.post<ProductMatch>(`${o(org)}/matches/${id}/undo`, {}), onSuccess: inv });
}

export function useBulkDecideProductMatches(org: string) {
  const inv = useInvalidate(org);
  return useMutation({
    mutationFn: ({ ids, decision }: { ids: string[]; decision: "confirm" | "reject" }) =>
      api.post<{ decided: number; skipped: number }>(`${o(org)}/matches/bulk-decision`, { ids, decision }),
    onSuccess: inv,
  });
}

export function useProductSettings(org: string) {
  return useQuery({ queryKey: productKeys.settings(org), retry, queryFn: ({ signal }) => api.get<ProductSettings>(`${o(org)}/settings`, { signal }) });
}

export function useUpdateProductSettings(org: string) {
  const inv = useInvalidate(org);
  return useMutation({
    mutationFn: (body: Partial<Pick<ProductSettings, "auto_threshold" | "review_threshold" | "weights" | "brand_aliases">>) =>
      api.patch<ProductSettings>(`${o(org)}/settings`, body),
    onSuccess: inv,
  });
}

/** Checks the matching form before it is sent; returns a message or null. Same rules as the server. */
export function settingsError(auto: number, review: number, weights: Record<string, number>): string | null {
  if (![auto, review].every(Number.isFinite)) return "Enter both thresholds.";
  if (!(review > 0 && review < auto && auto <= 1)) return "The review threshold must be above 0 and below the auto-merge threshold (at most 100%).";
  const vals = Object.values(weights);
  if (vals.some((v) => !Number.isFinite(v) || v < 0 || v > 10)) return "Each weight must be a number from 0 to 10.";
  if (vals.reduce((a, v) => a + v, 0) <= 0) return "At least one weight must be above 0.";
  return null;
}

/** Each signal's share of the score, in percent (weights are relative, so 2/1/1 means 50/25/25). */
export function weightShares(weights: Record<string, number>): Record<string, number> {
  const total = Object.values(weights).reduce((a, v) => a + (Number.isFinite(v) && v > 0 ? v : 0), 0);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(weights)) out[k] = total > 0 && v > 0 ? Math.round((v / total) * 100) : 0;
  return out;
}

/** Brand aliases as editable lines "alias = brand", and back. Blank or malformed lines are reported, not dropped silently. */
export function aliasesToText(aliases: Record<string, string>): string {
  return Object.entries(aliases).map(([k, v]) => `${k} = ${v}`).join("\n");
}

export function textToAliases(text: string): { aliases: Record<string, string>; bad: number[] } {
  const aliases: Record<string, string> = {};
  const bad: number[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const at = line.indexOf("=");
    const k = at > 0 ? line.slice(0, at).trim() : "";
    const v = at > 0 ? line.slice(at + 1).trim() : "";
    if (!k || !v) bad.push(i + 1);
    else aliases[k] = v;
  });
  return { aliases, bad };
}

export function useDecideCorrection(org: string) {
  const inv = useInvalidate(org);
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: "approve" | "reject"; note?: string }) =>
      api.post<ProductCorrection>(`${o(org)}/corrections/${id}/decision`, { decision, note: note || undefined }),
    onSuccess: inv,
  });
}

export function useProposeCorrection(org: string) {
  const inv = useInvalidate(org);
  return useMutation({
    mutationFn: (body: { master_id: string; field: string; value: unknown; reason?: string }) => api.post<ProductCorrection>(`${o(org)}/corrections`, body),
    onSuccess: inv,
  });
}

/** Copy for the `reason` of a text-mode search (`apps/products/services.search`). */
export function searchModeMessage(res: Pick<ProductSearchResult, "search_mode" | "reason">): string | null {
  if (res.search_mode === "semantic") return null;
  if (res.reason === "model_unavailable") return "Semantic search is unavailable (the local embedding model isn't installed), so these are keyword matches.";
  if (res.reason === "not_indexed") return "Products aren't indexed for semantic search yet (run normalization), so these are keyword matches.";
  return "Showing keyword matches.";
}
