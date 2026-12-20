/**
 * Plain-language reasons for a Product 360 match in the review queue: which details agree, which differ, and a short
 * guide to deciding. Built from the matcher's own feature scores (`apps.products.matching.score_pair`) and the two
 * records' normalized values, so it never claims more than the matcher measured.
 */

export type SignalTone = "same" | "different" | "unknown";

export interface MatchSignal {
  key: string;
  tone: SignalTone;
  text: string;
}

export interface MatchExplanation {
  signals: MatchSignal[];
  /** |a - b| / max(a, b), 0..1, or null when a side has no price. */
  priceGap: number | null;
  hint: string;
}

type Rec = { normalized?: Record<string, unknown> | null; attributes?: Record<string, unknown> | null } | null | undefined;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const rupees = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

function quantity(r: Rec): string | null {
  const q = r?.normalized?.quantity;
  if (Array.isArray(q) && q.length === 2 && num(q[0]) !== null && typeof q[1] === "string") return `${num(q[0])} ${q[1]}`;
  return str(r?.normalized?.size) ?? null;
}

const brand = (r: Rec) => str(r?.normalized?.brand_display) ?? str(r?.normalized?.brand);
const price = (r: Rec) => num(r?.normalized?.price) ?? num(r?.attributes?.price);

export function priceGap(a: number | null, b: number | null): number | null {
  if (a === null || b === null || a <= 0 || b <= 0) return null;
  return Math.abs(a - b) / Math.max(a, b);
}

export function explainProductMatch(features: Record<string, unknown> | null | undefined, a: Rec, b: Rec): MatchExplanation {
  const f = features ?? {};
  const signals: MatchSignal[] = [];

  const name = num(f.name);
  if (name !== null) {
    if (name >= 0.95) signals.push({ key: "name", tone: "same", text: "Names match" });
    else if (name >= 0.75) signals.push({ key: "name", tone: "same", text: `Names are similar (${pct(name)})` });
    else signals.push({ key: "name", tone: "different", text: `Names differ (${pct(name)} alike)` });
  }

  const br = num(f.brand);
  const ba = brand(a), bb = brand(b);
  if (br === 1) signals.push({ key: "brand", tone: "same", text: ba ? `Same brand (${ba})` : "Same brand" });
  else if (br === 0) signals.push({ key: "brand", tone: "different", text: ba && bb ? `Different brands (${ba} vs ${bb})` : "Different brands" });
  else signals.push({ key: "brand", tone: "unknown", text: "Brand missing on one side" });

  const size = num(f.size);
  const qa = quantity(a), qb = quantity(b);
  if (size === 1) signals.push({ key: "size", tone: "same", text: qa ? `Same pack size (${qa})` : "Same pack size" });
  else if (size === 0) signals.push({ key: "size", tone: "different", text: qa && qb ? `Different pack size (${qa} vs ${qb})` : "Different pack size" });
  else signals.push({ key: "size", tone: "unknown", text: "Pack size missing on one side" });

  const sku = f.sku === null || f.sku === undefined ? null : num(f.sku);
  if (sku === 1) signals.push({ key: "sku", tone: "same", text: "Same SKU" });
  else if (sku !== null && sku >= 0.9) signals.push({ key: "sku", tone: "same", text: "SKU codes look alike" });
  else if (sku === 0) signals.push({ key: "sku", tone: "different", text: "Different SKUs in the same code system" });
  else signals.push({ key: "sku", tone: "unknown", text: "SKUs not comparable (each supplier uses its own codes)" });

  const pa = price(a), pb = price(b);
  const gap = priceGap(pa, pb);
  if (gap === null) signals.push({ key: "price", tone: "unknown", text: "Price missing on one side" });
  else if (gap <= 0.02) signals.push({ key: "price", tone: "same", text: `Same price (${rupees(pa as number)})` });
  else if (gap <= 0.1) signals.push({ key: "price", tone: "same", text: `Similar price (${pct(gap)} apart)` });
  else signals.push({ key: "price", tone: "different", text: `Price differs ${pct(gap)} (${rupees(pa as number)} vs ${rupees(pb as number)})` });

  const differs = (k: string) => signals.some((s) => s.key === k && s.tone === "different");
  let hint: string;
  if (differs("brand") || differs("size")) {
    hint = "A different brand or pack size almost always means different products: choose Different products unless the data is wrong.";
  } else if (differs("name")) {
    hint = "The names differ: check whether they describe the same item before merging.";
  } else if (differs("price")) {
    hint = "Everything matches except the price. A large gap often means a different model or variant; if it is the same item sold at another supplier's price, choose Same product.";
  } else {
    hint = "The key details agree. Unless something in the names says otherwise, this is likely the same product.";
  }
  return { signals, priceGap: gap, hint };
}
