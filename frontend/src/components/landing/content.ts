/**
 * Copy for the public landing page. Every claim here matches README.md, docs/PRODUCT_OVERVIEW.md and
 * docs/FEATURE_STATUS.md; product screenshots under /public/landing are real captures of the app.
 */
import {
  Bot,
  Boxes,
  Brain,
  Database,
  FileSearch,
  Gauge,
  GitBranch,
  KeyRound,
  Languages,
  LayoutDashboard,
  Lock,
  MessageSquareText,
  Network,
  Package,
  Plug,
  ScanSearch,
  ServerCog,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";

/**
 * Landing colour system. Hues come from the product's own chart palette (globals.css --chart-*), so the marketing
 * page and the app speak the same visual language. Each feature/module keeps one hue everywhere it appears.
 */
export const HUE = {
  indigo: "#6366f1",
  sky: "#0ea5e9",
  teal: "#14b8a6",
  emerald: "#10b981",
  amber: "#f59e0b",
  orange: "#f97316",
  pink: "#ec4899",
  rose: "#f43f5e",
  violet: "#8b5cf6",
  lime: "#84cc16",
} as const;

export type Showcase = {
  id: string;
  label: string;
  icon: LucideIcon;
  title: string;
  body: string;
  bullets: string[];
  image: string;
  alt: string;
  color: string;
};

export const SHOWCASE: Showcase[] = [
  {
    id: "ask",
    color: HUE.indigo,
    label: "Ask AI",
    icon: MessageSquareText,
    title: "Ask business questions. Get answers you can verify.",
    body: "Type a question in plain language and Cortix returns the exact SQL that ran, an auto-selected chart, a table and written insights.",
    bullets: [
      "Live streaming stages: understanding, SQL, validation, running, explaining",
      "Pin any answer to a dashboard in one click",
      "A built-in query builder and cache answer common questions without spending AI tokens",
    ],
    image: "/landing/ask-ai-chart.webp",
    alt: "Cortix Ask AI answering 'Show total revenue by region' with a bar chart and insights",
  },
  {
    id: "sql",
    color: HUE.emerald,
    label: "Transparent SQL",
    icon: ShieldCheck,
    title: "Every query is visible and checked before it runs.",
    body: "The SQL behind every answer is shown in full. Each query passes SQLGuard first: read-only, allowlisted, masked and row-filtered for the person asking.",
    bullets: [
      "Read-only SELECT only",
      "Column masks and row policies applied automatically",
      "Cost gate and a LIMIT 1001 safety cap",
    ],
    image: "/landing/ask-ai-sql.webp",
    alt: "The generated SQL for an Ask AI answer, marked 'policy applied'",
  },
  {
    id: "clean",
    color: HUE.amber,
    label: "Visual ETL",
    icon: Workflow,
    title: "Clean messy data without writing code.",
    body: "Drag-and-drop pipelines with 13 transform steps, intermediate previews, schedules, retries and run history.",
    bullets: [
      "Trim, deduplicate, fill nulls, filter, join, aggregate and more",
      "Automatic profiling and PII flags",
      "Quality score from 0 to 100 on every dataset",
    ],
    image: "/landing/pipeline-builder.webp",
    alt: "The Cortix pipeline builder with Trim whitespace, Deduplicate and Fill nulls steps",
  },
  {
    id: "ml",
    color: HUE.violet,
    label: "No-code ML",
    icon: Brain,
    title: "Predict what happens next, and see why.",
    body: "A guided wizard runs automatic EDA, recommends models in plain English, trains on CPU and explains every prediction with SHAP.",
    bullets: [
      "Classification, regression, forecasting and clustering",
      "Approval-gated model registry, Playground and Prediction API",
      "Drift monitoring with PSI per feature",
    ],
    image: "/landing/ml-prediction-shap.webp",
    alt: "A live churn prediction in the ML Playground with SHAP top contributions",
  },
  {
    id: "docs",
    color: HUE.sky,
    label: "Documents",
    icon: FileSearch,
    title: "Search every document, with page citations.",
    body: "Upload PDF, Word, Excel or text. OCR reads scanned pages in English, Hindi and Gujarati, and every answer points to the exact page.",
    bullets: [
      "Hybrid keyword and semantic search",
      "Local multilingual embeddings: no document text leaves for search",
      "Summaries, entity extraction and document comparison",
    ],
    image: "/landing/document-search.webp",
    alt: "Document search results for 'payment terms' with page numbers",
  },
  {
    id: "policy",
    color: HUE.pink,
    label: "AI data policy",
    icon: Lock,
    title: "AI that follows your data rules.",
    body: "The default policy, synthetic_only, never sends real company data to the AI provider. Anything more needs explicit admin consent.",
    bullets: [
      "Four policy tiers, from synthetic_only to full",
      "Password confirmation for privacy changes",
      "Every change is written to a tamper-resistant audit log",
    ],
    image: "/landing/ai-data-policy.webp",
    alt: "The AI data policy page showing the Synthetic only policy as active",
  },
];

export type Step = { n: string; icon: LucideIcon; title: string; body: string; color: string };

export const STEPS: Step[] = [
  {
    n: "01",
    color: HUE.sky,
    icon: Plug,
    title: "Connect",
    body: "CSV, Excel, JSON, an external PostgreSQL database with encrypted credentials, or PDF and Word files.",
  },
  {
    n: "02",
    color: HUE.teal,
    icon: ScanSearch,
    title: "Profile",
    body: "Column types, missing values and PII are detected automatically, and every dataset gets a 0–100 quality score.",
  },
  {
    n: "03",
    color: HUE.amber,
    icon: Workflow,
    title: "Clean",
    body: "A visual 13-step pipeline builder, a lineage graph and a semantic layer with business names.",
  },
  {
    n: "04",
    color: HUE.violet,
    icon: Database,
    title: "Isolate",
    body: "Each organization's data is separated inside PostgreSQL with FORCE row-level security and its own warehouse schema.",
  },
  {
    n: "05",
    color: HUE.emerald,
    icon: ShieldCheck,
    title: "Protect",
    body: "SQLGuard, column masks, row filters and the AI data policy check every query before it runs.",
  },
  {
    n: "06",
    color: HUE.indigo,
    icon: Sparkles,
    title: "Decide",
    body: "Dashboards, Ask AI, machine learning, documents, Customer and Product 360, and approval-gated automation.",
  },
];

export type Module = { code: string; icon: LucideIcon; title: string; body: string; color: string };

export const MODULES: Module[] = [
  {
    code: "A",
    color: HUE.indigo,
    icon: LayoutDashboard,
    title: "Executive Dashboards",
    body: "KPI cards, drag-and-drop widgets and AI answers pinned in one click.",
  },
  {
    code: "B",
    color: HUE.amber,
    icon: Database,
    title: "Data Engineering Hub",
    body: "Connectors, profiling, PII flags, quality rules, visual ETL and lineage.",
  },
  {
    code: "C",
    color: HUE.violet,
    icon: MessageSquareText,
    title: "Conversational BI",
    body: "Plain language to SQL, chart, table and insights, streamed live.",
  },
  {
    code: "D",
    color: HUE.sky,
    icon: Users,
    title: "Customer 360",
    body: "Fuzzy identity matching, review queue, timeline, RFM and churn scores.",
  },
  {
    code: "E",
    color: HUE.orange,
    icon: Package,
    title: "Product 360",
    body: "SKU and unit normalization, duplicate detection and approved corrections.",
  },
  {
    code: "F",
    color: HUE.teal,
    icon: FileSearch,
    title: "Document Intelligence",
    body: "OCR in three languages, hybrid search and page-cited answers.",
  },
  {
    code: "G",
    color: HUE.pink,
    icon: Brain,
    title: "No-Code ML Workspace",
    body: "Auto-EDA, CPU training, SHAP, registry, Playground, API and drift.",
  },
  {
    code: "H",
    color: HUE.lime,
    icon: Bot,
    title: "Workflow Automation",
    body: "Schedules, signed webhooks, events and a password-gated approvals inbox.",
  },
  {
    code: "I",
    color: HUE.emerald,
    icon: Lock,
    title: "Governance & Security",
    body: "Column masks, row policies, 'Preview as member' and a SHA-256 audit log.",
  },
  {
    code: "J",
    color: HUE.rose,
    icon: KeyRound,
    title: "Admin Console",
    body: "Members, roles, MFA, API keys, AI budgets and a platform super-admin.",
  },
];

export const PILLARS: Array<{ icon: LucideIcon; title: string; body: string; color: string }> = [
  {
    icon: Lock,
    title: "Privacy-first AI",
    color: HUE.pink,
    body: "synthetic_only by default: confidential datasets never go to an external AI without authorization.",
  },
  {
    icon: ShieldCheck,
    title: "13-step SQLGuard",
    color: HUE.emerald,
    body: "SQLGlot AST validation on every AI or manual query, with allowlists, masks and a cost gate.",
  },
  {
    icon: Network,
    title: "Database-level isolation",
    color: HUE.sky,
    body: "PostgreSQL FORCE row-level security bound to the current organization. It fails closed if unset.",
  },
  {
    icon: Gauge,
    title: "Approvals and audit",
    color: HUE.amber,
    body: "High-impact actions need password re-authentication and are written to a chained audit log.",
  },
];

export const CHECKS = [
  "Read-only SELECT only",
  "DROP / DELETE / INSERT blocked",
  "Table & function allowlists",
  "Row & column masks applied",
  "EXPLAIN cost gate",
  "LIMIT 1001 safety cap",
];

export type Cell = "yes" | "partial" | "no";
export const COMPARE: Array<{ feature: string; bi: Cell; ai: Cell; stack: Cell }> = [
  { feature: "Conversational BI (plain language to SQL)", bi: "partial", ai: "partial", stack: "partial" },
  { feature: "AI query firewall (SQLGuard)", bi: "no", ai: "no", stack: "partial" },
  { feature: "Visual data cleaning and quality scores", bi: "partial", ai: "no", stack: "partial" },
  { feature: "No-code ML with SHAP and a prediction API", bi: "no", ai: "no", stack: "partial" },
  { feature: "Multilingual OCR with cited answers", bi: "no", ai: "partial", stack: "partial" },
  { feature: "Customer 360 and Product 360", bi: "no", ai: "no", stack: "partial" },
  { feature: "Row/column masking and tenant isolation", bi: "partial", ai: "no", stack: "partial" },
];

export const COST: Array<{ icon: LucideIcon; title: string; body: string; color: string }> = [
  {
    icon: Boxes,
    title: "Five products in one",
    color: HUE.amber,
    body: "BI, ETL, AutoML, document search and approvals share one deployment.",
  },
  {
    icon: ServerCog,
    title: "PostgreSQL is enough",
    color: HUE.sky,
    body: "Runs on a single machine or VPS. Redis, S3 and pgvector are optional switches.",
  },
  {
    icon: Languages,
    title: "Local AI where it counts",
    color: HUE.violet,
    body: "Multilingual embeddings and all ML models run on CPU: no GPU or vector-database fees.",
  },
  {
    icon: GitBranch,
    title: "Quota shield",
    color: HUE.emerald,
    body: "The query builder and cache answer common BI questions with zero AI tokens.",
  },
];

export const STACK = [
  "PostgreSQL",
  "Django",
  "Next.js",
  "TypeScript",
  "Google Gemini",
  "scikit-learn",
  "XGBoost",
  "SHAP",
  "Polars",
  "SQLGlot",
  "Tesseract OCR",
];
