"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useInView, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  Check,
  CircleCheck,
  LayoutDashboard,
  LogIn,
  Menu,
  Minus,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { triggerTopLoader } from "@/components/shell/top-loader";
import { useMe } from "@/lib/queries/auth";
import { homeFor } from "@/lib/routing";
import { cn } from "@/lib/utils";
import { CHECKS, COMPARE, COST, HUE, MODULES, PILLARS, SHOWCASE, STACK, STEPS, type Cell } from "./content";
import { NeuralSphere } from "./neural-sphere";
import { ScreenFrame, Tilt, useFinePointer } from "./tilt";
import s from "./landing.module.css";

const ease = [0.16, 1, 0.3, 1] as const;

function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none", transform: "none" } }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.9, ease, delay }}
    >
      {children}
    </motion.div>
  );
}

/** Coloured icon tile: tinted background + hairline in the item's hue, icon in the hue itself. */
function Tile({ color, children, className }: { color: string; children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn("grid size-10 shrink-0 place-items-center rounded-lg border", className)}
      style={{
        color,
        background: `color-mix(in oklab, ${color} 14%, transparent)`,
        borderColor: `color-mix(in oklab, ${color} 32%, transparent)`,
      }}
    >
      {children}
    </div>
  );
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <div className="inline-flex items-center gap-2.5 font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--l-accent)]">
      <span className="h-px w-6 bg-[var(--l-accent)]" />
      {children}
    </div>
  );
}

function SectionTitle({ kicker, title, sub }: { kicker: string; title: React.ReactNode; sub?: string }) {
  return (
    <Reveal className="mx-auto max-w-3xl text-center">
      <Kicker>{kicker}</Kicker>
      <h2 className="mt-5 text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--l-fg)] sm:text-[48px]">
        {title}
      </h2>
      {sub && <p className="mt-5 text-[17px] leading-7 text-[var(--l-fg-3)]">{sub}</p>}
    </Reveal>
  );
}

/**
 * Link to the user's dashboard that re-checks the session with the server on every click. Signed-out (or expired)
 * visitors always land on /login, even if a stale "signed in" state is still cached in the page.
 */
function DashLink({
  signedIn,
  dashHref,
  className,
  children,
}: {
  signedIn: boolean;
  dashHref: string;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const me = useMe();
  const [busy, setBusy] = React.useState(false);
  const onClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work normally
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    triggerTopLoader();
    try {
      const fresh = (await me.refetch()).data;
      router.push(fresh ? homeFor(fresh) : "/login");
    } catch {
      router.push("/login");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Link href={signedIn ? dashHref : "/login"} onClick={onClick} aria-busy={busy || undefined} className={className}>
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------ nav */
function Nav({ signedIn, dashHref }: { signedIn: boolean; dashHref: string }) {
  const [scrolled, setScrolled] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const links = [
    ["Product", "#product"],
    ["How it works", "#how"],
    ["Modules", "#modules"],
    ["Security", "#security"],
    ["Compare", "#compare"],
  ];
  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300",
        scrolled ? "border-b border-[var(--l-line)] bg-[var(--l-nav)] backdrop-blur-xl" : "bg-transparent",
      )}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Cortix home">
          <LogoMark size={30} />
          <span className="text-[15px] font-bold tracking-[0.16em] text-[var(--l-fg)]">CORTIX</span>
        </Link>
        <div className="hidden items-center gap-8 md:flex">
          {links.map(([label, href]) => (
            <a
              key={href}
              href={href}
              className="text-[14px] text-[var(--l-fg-3)] transition-colors hover:text-[var(--l-fg)]"
            >
              {label}
            </a>
          ))}
        </div>
        <div className="hidden items-center gap-3 md:flex">
          <ThemeToggle />
          {signedIn ? (
            <DashLink
              signedIn={signedIn}
              dashHref={dashHref}
              className="inline-flex h-10 items-center gap-2 rounded-lg px-4 text-[14px] font-medium bg-[var(--l-primary)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.25),0_6px_20px_-8px_var(--l-primary)] transition hover:bg-[var(--l-primary-hover)]"
            >
              <LayoutDashboard className="size-4" /> Open dashboard
            </DashLink>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-[14px] font-medium text-[var(--l-fg-2)] transition hover:text-[var(--l-fg)]"
              >
                <LogIn className="size-4" /> Log in
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-10 items-center gap-2 rounded-lg px-4 text-[14px] font-medium bg-[var(--l-primary)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.25),0_6px_20px_-8px_var(--l-primary)] transition hover:bg-[var(--l-primary-hover)]"
              >
                Get started <ArrowRight className="size-4" />
              </Link>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button className="text-[var(--l-fg-2)] " aria-label="Open menu" onClick={() => setOpen((v) => !v)}>
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="border-t border-[var(--l-line-2)] bg-[var(--l-nav-solid)] px-5 pb-6 pt-3 backdrop-blur-xl md:hidden"
          >
            {links.map(([label, href]) => (
              <a
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="block py-3 text-[15px] text-[var(--l-fg-2)]"
              >
                {label}
              </a>
            ))}
            <DashLink
              signedIn={signedIn}
              dashHref={dashHref}
              className="mt-3 flex h-11 items-center justify-center gap-2 rounded-lg text-[15px] font-semibold bg-[var(--l-primary)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.25),0_6px_20px_-8px_var(--l-primary)] transition hover:bg-[var(--l-primary-hover)]"
            >
              {signedIn ? "Open dashboard" : "Log in to dashboard"}
            </DashLink>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

/* ------------------------------------------------------------------ hero */
function Hero({ signedIn, dashHref, dark }: { signedIn: boolean; dashHref: string; dark: boolean }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const rotateX = useTransform(scrollYProgress, [0, 0.55], [26, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.55], [0.9, 1]);
  const y = useTransform(scrollYProgress, [0, 0.55], [0, -40]);
  const sphereY = useTransform(scrollYProgress, [0, 1], [0, 220]);
  const sphereO = useTransform(scrollYProgress, [0, 0.5], [1, 0.25]);

  const words = ["Ask", "your", "data"];
  return (
    <section ref={ref} className="relative pt-32 sm:pt-40">
      <div className={cn("pointer-events-none absolute inset-0", s.grid)} />
      <div className={cn("pointer-events-none absolute inset-0", s.mesh)} />

      <motion.div
        style={{ y: sphereY, opacity: sphereO }}
        className="pointer-events-none absolute left-1/2 top-6 h-[760px] w-[760px] -translate-x-1/2 sm:top-0 sm:h-[900px] sm:w-[900px]"
      >
        <NeuralSphere dark={dark} className="h-full w-full opacity-60 sm:opacity-100" />
      </motion.div>

      <div className="relative mx-auto max-w-5xl px-5 text-center">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease }}>
          <Kicker>Enterprise AI &amp; Data Intelligence Platform</Kicker>
        </motion.div>
        <h1 className="mt-7 text-[48px] font-semibold leading-[0.98] tracking-[-0.045em] text-[var(--l-fg)] sm:text-[84px] lg:text-[104px]">
          {words.map((w, i) => (
            <motion.span
              key={w}
              className="inline-block pr-[0.22em]"
              initial={{ opacity: 0, y: 40, filter: "blur(14px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
              transition={{ duration: 1, ease, delay: 0.15 + i * 0.12 }}
            >
              {w}
            </motion.span>
          ))}
          <br />
          <motion.span
            className={cn("inline-block", s.accentText)}
            initial={{ opacity: 0, y: 40, filter: "blur(14px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
            transition={{ duration: 1.1, ease, delay: 0.55 }}
          >
            anything.
          </motion.span>
        </h1>
        <motion.p
          className="mx-auto mt-7 max-w-2xl text-[17px] leading-8 text-[var(--l-fg-3)] sm:text-[19px]"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease, delay: 0.8 }}
        >
          Cortix connects, cleans and governs your company data, then lets anyone ask questions in plain language,
          predict what happens next and search every document — in one privacy-first platform.
        </motion.p>
        <motion.div
          className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease, delay: 0.95 }}
        >
          <DashLink
            signedIn={signedIn}
            dashHref={dashHref}
            className="group inline-flex h-11 items-center gap-2.5 rounded-lg px-6 text-[15px] font-medium bg-[var(--l-primary)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.25),0_6px_20px_-8px_var(--l-primary)] transition hover:bg-[var(--l-primary-hover)]"
          >
            <LayoutDashboard className="size-[18px]" />
            {signedIn ? "Open your dashboard" : "Log in to dashboard"}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </DashLink>
          <a
            href="#product"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--l-line-2)] bg-[var(--l-tint-1)] px-6 text-[15px] font-medium text-[var(--l-fg-2)] backdrop-blur transition hover:bg-[var(--l-tint-2)]"
          >
            Explore the product <ArrowRight className="size-4" />
          </a>
        </motion.div>
        <motion.div
          className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-[var(--l-fg-4)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 1.2 }}
        >
          {["Runs on PostgreSQL alone", "synthetic_only AI policy by default", "10 modules, one login"].map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <CircleCheck className="size-3.5 text-[var(--l-teal)]" /> {t}
            </span>
          ))}
        </motion.div>
      </div>

      {/* 3D product window */}
      <div className="relative mx-auto mt-16 max-w-6xl px-5 sm:mt-20" style={{ perspective: 1800 }}>
        <motion.div style={{ rotateX, scale, y, transformStyle: "preserve-3d", transformOrigin: "50% 0%" }}>
          <Tilt max={4}>
            <ScreenFrame>
              <Image
                src="/landing/dashboard.webp"
                alt="The Cortix overview dashboard with KPI cards and revenue by region"
                width={1920}
                height={1080}
                priority
                unoptimized
                className="h-auto w-full"
              />
            </ScreenFrame>
            {/* floating glass chips at different depths */}
            <div
              className={cn("absolute -left-4 top-[18%] hidden sm:block lg:-left-14", s.float)}
              style={{ "--z": "80px" } as React.CSSProperties}
            >
              <GlassChip
                color={HUE.emerald}
                icon={<ShieldCheck className="size-4" />}
                title="SQLGuard"
                sub="Read-only · policy applied"
              />
            </div>
            <div
              className={cn("absolute -right-4 top-[42%] hidden sm:block lg:-right-16", s.floatSlow)}
              style={{ "--z": "120px" } as React.CSSProperties}
            >
              <GlassChip
                color={HUE.amber}
                icon={<span className="font-mono text-[13px] font-bold">99</span>}
                title="Avg data quality"
                sub="Score out of 100"
              />
            </div>
            <div
              className={cn("absolute bottom-[10%] left-[8%] hidden md:block", s.floatSlow)}
              style={{ "--z": "60px" } as React.CSSProperties}
            >
              <GlassChip
                color={HUE.indigo}
                icon={<Sparkles className="size-4" />}
                title="Ask AI"
                sub="“Show total revenue by region”"
              />
            </div>
          </Tilt>
        </motion.div>
        <div className="pointer-events-none absolute inset-x-0 -bottom-10 h-40 bg-gradient-to-b from-transparent to-[var(--l-bg)]" />
      </div>
    </section>
  );
}

function GlassChip({ icon, title, sub, color }: { icon: React.ReactNode; title: string; sub: string; color: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--l-line-2)] bg-[var(--l-chip)] px-4 py-3 shadow-[0_12px_32px_-16px_rgba(0,0,0,0.5)]">
      <Tile color={color} className="size-9">
        {icon}
      </Tile>
      <div className="text-left">
        <div className="text-[13px] font-semibold text-[var(--l-fg)]">{title}</div>
        <div className="text-[12px] text-[var(--l-fg-3)]">{sub}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ marquee */
function StackMarquee() {
  const items = [...STACK, ...STACK];
  return (
    <section className="relative border-y border-[var(--l-line)] bg-[var(--l-tint-0)] py-7">
      <p className="mb-5 text-center text-[12px] font-semibold uppercase tracking-[0.24em] text-[var(--l-fg-4)]">
        Built on a proven, open stack
      </p>
      <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
        <div className={s.marquee}>
          {items.map((t, i) => (
            <span
              key={i}
              className="mx-8 whitespace-nowrap text-[20px] font-semibold tracking-tight text-[var(--l-fg-4)]"
            >
              {t}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ problem → solution */
function Problem() {
  const before = ["BI dashboards", "ETL pipelines", "AutoML", "Document search", "Approvals"];
  return (
    <section className="relative mx-auto max-w-7xl px-5 py-28 lg:px-8">
      <SectionTitle
        kicker="The problem"
        title={
          <>
            Your answers are already in your data.
            <br />
            <span className="text-[var(--l-fg-4)]">{"They're just scattered."}</span>
          </>
        }
        sub="Spreadsheets, databases and PDFs live in different places. Every new report means another tool, another licence and another wait for an analyst."
      />
      <div className="mt-16 grid items-center gap-8 lg:grid-cols-[1fr_auto_1fr]">
        <Reveal className="rounded-2xl border border-[var(--l-line)] bg-[var(--l-tint-1)] p-7">
          <div className="text-[13px] font-semibold uppercase tracking-[0.18em] text-[var(--l-fg-4)]">
            Without Cortix
          </div>
          <div className="mt-5 space-y-3">
            {before.map((t, i) => (
              <motion.div
                key={t}
                initial={{ opacity: 0, x: -20, rotate: i % 2 ? 1.5 : -1.5 }}
                whileInView={{ opacity: 1, x: 0, rotate: 0, transitionEnd: { transform: "none" } }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08, duration: 0.6, ease }}
                className="flex items-center justify-between rounded-xl border border-[var(--l-line)] bg-[var(--l-surface)] px-4 py-3 text-[15px] text-[var(--l-fg-3)]"
              >
                <span className="flex items-center gap-2.5">
                  <span className="size-1.5 rounded-full bg-[#f43f5e]" />
                  {t}
                </span>
                <span className="rounded-md bg-[#f43f5e]/10 px-2 py-0.5 font-mono text-[11px] text-[#f43f5e]">
                  separate tool
                </span>
              </motion.div>
            ))}
          </div>
        </Reveal>
        <Reveal delay={0.2} className="flex justify-center">
          <div className="grid size-16 place-items-center rounded-full border border-[var(--l-line-2)] bg-[var(--l-tint-1)]">
            <ArrowRight className="size-6 text-[var(--l-accent)] max-lg:rotate-90" />
          </div>
        </Reveal>
        <Reveal
          delay={0.3}
          className={cn(
            "rounded-2xl border border-[var(--l-accent)]/40 bg-[var(--l-surface)] p-7 shadow-[0_0_0_4px_var(--l-accent-soft)]",
          )}
        >
          <div className="flex items-center gap-2.5">
            <LogoMark size={26} />
            <span className="text-[13px] font-semibold uppercase tracking-[0.18em] text-[var(--l-accent)]">
              With Cortix
            </span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {["One login", "One data layer", "One governance model", "One audit trail"].map((t) => (
              <div
                key={t}
                className="rounded-xl border border-[var(--l-line-2)] bg-[var(--l-tint-1)] px-4 py-5 text-[16px] font-semibold text-[var(--l-fg)]"
              >
                <Check className="mb-2 size-4 text-[#10b981]" />
                {t}
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ showcase */
function Showcase() {
  const fine = useFinePointer();
  const [active, setActive] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  React.useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setActive((a) => (a + 1) % SHOWCASE.length), 6500);
    return () => window.clearInterval(id);
  }, [paused]);
  const cur = SHOWCASE[active];
  return (
    <section id="product" className="relative scroll-mt-20 py-28">
      <div className="relative mx-auto max-w-7xl px-5 lg:px-8">
        <SectionTitle
          kicker="The product"
          title={
            <>
              One workspace. <span className={s.gradText}>Every data job.</span>
            </>
          }
          sub="Real screens from Cortix, running on a sample company with synthetic data."
        />
        <div
          className="mt-14 flex flex-wrap justify-center gap-2"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {SHOWCASE.map((f, i) => (
            <button
              key={f.id}
              onClick={() => setActive(i)}
              className={cn(
                "relative inline-flex h-9 items-center gap-2 overflow-hidden rounded-lg border px-3.5 text-[14px] font-medium transition",
                i === active
                  ? "text-[var(--l-fg)]"
                  : "border-[var(--l-line-2)] bg-[var(--l-tint-1)] text-[var(--l-fg-3)] hover:text-[var(--l-fg)]",
              )}
              style={
                i === active
                  ? {
                      borderColor: `color-mix(in oklab, ${f.color} 45%, transparent)`,
                      background: `color-mix(in oklab, ${f.color} 12%, transparent)`,
                    }
                  : undefined
              }
            >
              <f.icon className="size-4" style={{ color: f.color }} /> {f.label}
              {i === active && !paused && (
                <motion.span
                  key={active}
                  className="absolute bottom-0 left-0 h-[2px]"
                  style={{ background: f.color }}
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 6.5, ease: "linear" }}
                />
              )}
            </button>
          ))}
        </div>

        <div
          className="mt-12 grid items-center gap-12 lg:grid-cols-[0.85fr_1.4fr]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={cur.id}
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.5, ease }}
            >
              <Tile color={cur.color} className="size-11">
                <cur.icon className="size-5" />
              </Tile>
              <h3 className="mt-6 text-[30px] font-semibold leading-tight tracking-[-0.02em] text-[var(--l-fg)] sm:text-[36px]">
                {cur.title}
              </h3>
              <p className="mt-4 text-[16px] leading-7 text-[var(--l-fg-3)]">{cur.body}</p>
              <ul className="mt-6 space-y-3">
                {cur.bullets.map((b) => (
                  <li key={b} className="flex gap-3 text-[15px] text-[var(--l-fg-2)]">
                    <CircleCheck className="mt-0.5 size-[18px] shrink-0" style={{ color: cur.color }} />
                    {b}
                  </li>
                ))}
              </ul>
            </motion.div>
          </AnimatePresence>
          <div style={{ perspective: 1600 }}>
            <AnimatePresence mode="wait">
              <motion.div
                key={cur.id}
                initial={fine ? { opacity: 0, rotateY: -18, rotateX: 6, scale: 0.94, x: 40 } : { opacity: 0, x: 24 }}
                animate={
                  fine
                    ? { opacity: 1, rotateY: -6, rotateX: 3, scale: 1, x: 0 }
                    : { opacity: 1, x: 0, transitionEnd: { transform: "none" } }
                }
                exit={fine ? { opacity: 0, rotateY: 10, scale: 0.96, x: -30 } : { opacity: 0, x: -24 }}
                transition={{ duration: 0.7, ease }}
                style={fine ? { transformStyle: "preserve-3d" } : undefined}
              >
                <Tilt max={6}>
                  <ScreenFrame>
                    <Image
                      src={cur.image}
                      alt={cur.alt}
                      width={1920}
                      height={1080}
                      unoptimized
                      className="h-auto w-full"
                    />
                  </ScreenFrame>
                </Tilt>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ how it works */
function HowItWorks() {
  return (
    <section id="how" className="relative scroll-mt-20 border-y border-[var(--l-line)] bg-[var(--l-tint-0)] py-28">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <SectionTitle
          kicker="How it works"
          title={
            <>
              From raw files to decisions, <span className={s.gradText}>in six steps.</span>
            </>
          }
        />
        <div className="relative mt-16">
          <div className="absolute left-0 right-0 top-[30px] hidden h-px bg-[var(--l-tint-2)] lg:block">
            <div className={cn("h-px w-full", s.beam)} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
            {STEPS.map((st, i) => (
              <Reveal key={st.n} delay={i * 0.08}>
                <div className="relative">
                  <div className="relative z-10 mx-auto w-fit rounded-xl bg-[var(--l-bg)] lg:mx-0">
                    <Tile color={st.color} className="size-[60px] rounded-xl">
                      <st.icon className="size-6" />
                    </Tile>
                  </div>
                  <div className="mt-5 font-mono text-[12px]" style={{ color: st.color }}>
                    {st.n}
                  </div>
                  <div className="mt-1 text-[19px] font-semibold text-[var(--l-fg)]">{st.title}</div>
                  <p className="mt-2 text-[14px] leading-6 text-[var(--l-fg-3)]">{st.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ modules */
function Modules() {
  return (
    <section id="modules" className="relative scroll-mt-20 py-28">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <SectionTitle
          kicker="10 built-in modules"
          title={
            <>
              Everything a data team needs. <span className="text-[var(--l-fg-4)]">Nothing bolted on.</span>
            </>
          }
        />
        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {MODULES.map((m, i) => (
            <Reveal key={m.code} delay={(i % 5) * 0.06}>
              <Tilt max={12} className="h-full">
                <div
                  className="group relative h-full overflow-hidden rounded-xl border border-[var(--l-line)] bg-[var(--l-tint-1)] p-5 transition-colors hover:border-[color-mix(in_oklab,var(--c)_50%,transparent)]"
                  style={{ "--c": m.color } as React.CSSProperties}
                >
                  <div className="flex items-center justify-between">
                    <Tile color={m.color}>
                      <m.icon className="size-5" />
                    </Tile>
                    <span className="font-mono text-[12px] font-medium" style={{ color: m.color }}>
                      {m.code}
                    </span>
                  </div>
                  <div className="mt-5 text-[16px] font-semibold text-[var(--l-fg)]">{m.title}</div>
                  <p className="mt-2 text-[13.5px] leading-[1.55] text-[var(--l-fg-3)]">{m.body}</p>
                </div>
              </Tilt>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ security */
function Security() {
  const ref = React.useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-120px" });
  return (
    <section id="security" className={cn("relative scroll-mt-20 overflow-hidden py-28", s.band)}>
      <div className="relative mx-auto max-w-7xl px-5 lg:px-8">
        <SectionTitle
          kicker="Security by architecture"
          title={
            <>
              {"Trust that's enforced "}
              <span className={s.gradText}>in the database.</span>
            </>
          }
          sub="Most AI tools add security at the end. Cortix checks tenant boundaries, privacy rules and query safety before any data is read or sent to an AI."
        />
        <div className="mt-16 grid gap-10 lg:grid-cols-2">
          <div className="grid gap-4 sm:grid-cols-2">
            {PILLARS.map((p, i) => (
              <Reveal key={p.title} delay={i * 0.08}>
                <div className="h-full rounded-2xl border border-[var(--l-line)] bg-[var(--l-tint-1)] p-6">
                  <Tile color={p.color}>
                    <p.icon className="size-5" />
                  </Tile>
                  <div className="mt-4 text-[17px] font-semibold text-[var(--l-fg)]">{p.title}</div>
                  <p className="mt-2 text-[14px] leading-6 text-[var(--l-fg-3)]">{p.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={0.15}>
            <div
              ref={ref}
              className="relative overflow-hidden rounded-2xl border border-[var(--l-line-2)] bg-[var(--l-panel)] p-7"
            >
              <div className="flex items-center justify-between">
                <div className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[var(--l-accent)]">
                  SQLGuard · 13-step firewall
                </div>
                <ShieldCheck className="size-5 text-[var(--l-teal)]" />
              </div>
              <div className="relative mt-5 overflow-hidden rounded-xl border border-white/[0.07] bg-[#0b0d13] p-5 font-mono text-[14px] leading-7 text-[#e8eaee]">
                <div
                  className={cn(
                    "pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/0 via-white/[0.05] to-white/0",
                    s.scan,
                  )}
                />
                <div>
                  <span className="text-[#a29fff]">SELECT</span> region, <span className="text-[#5eead4]">SUM</span>
                  (revenue)
                </div>
                <div>
                  <span className="text-[#a29fff]">FROM</span> sales <span className="text-[#a29fff]">GROUP BY</span>{" "}
                  region;
                </div>
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={inView ? { opacity: 1, y: 0 } : {}}
                  transition={{ delay: 0.6 }}
                  className="mt-2 inline-flex rounded-full border border-[#3dd68c]/40 bg-[#3dd68c]/10 px-3 py-0.5 text-[12px] font-semibold text-[#3dd68c]"
                >
                  ✓ ALLOWED · READ-ONLY
                </motion.div>
                <div className="my-4 h-px bg-white/[0.07]" />
                <div className="relative inline-block text-white/80">
                  <span className="text-[#a29fff]">DELETE FROM</span> sales;
                  <motion.span
                    initial={{ width: 0 }}
                    animate={inView ? { width: "100%" } : {}}
                    transition={{ delay: 1.1, duration: 0.5 }}
                    className="absolute left-0 top-1/2 h-[2px] bg-[#f26d6d]"
                  />
                </div>
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={inView ? { opacity: 1, y: 0 } : {}}
                  transition={{ delay: 1.5 }}
                  className="mt-2 flex"
                >
                  <span className="rounded-full border border-[#f26d6d]/40 bg-[#f26d6d]/10 px-3 py-0.5 text-[12px] font-semibold text-[#ff8a8a]">
                    ✕ BLOCKED
                  </span>
                </motion.div>
              </div>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {CHECKS.map((c, i) => (
                  <motion.li
                    key={c}
                    initial={{ opacity: 0, x: 12 }}
                    animate={inView ? { opacity: 1, x: 0 } : {}}
                    transition={{ delay: 0.4 + i * 0.15, ease }}
                    className="flex items-center gap-2.5 text-[14px] text-[var(--l-fg-2)]"
                  >
                    <span className="grid size-5 place-items-center rounded-full bg-[#3dd68c]/15 text-[var(--l-green)]">
                      <Check className="size-3" />
                    </span>
                    {c}
                  </motion.li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ stats */
function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [v, setV] = React.useState(0);
  React.useEffect(() => {
    if (!inView) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 1600);
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, to]);
  return (
    <span ref={ref}>
      {v.toLocaleString("en-US")}
      {suffix}
    </span>
  );
}

function Stats() {
  const stats: Array<{ to: number; suffix?: string; label: string; color: string }> = [
    { to: 10, label: "built-in modules", color: HUE.indigo },
    { to: 13, label: "SQLGuard checks on every query", color: HUE.emerald },
    { to: 3, label: "OCR languages: English, Hindi, Gujarati", color: HUE.sky },
    { to: 5219, suffix: "+", label: "automated backend tests passing", color: HUE.amber },
  ];
  return (
    <section className="mx-auto max-w-7xl px-5 pb-10 pt-20 lg:px-8">
      <div className="grid gap-px overflow-hidden rounded-2xl border border-[var(--l-line)] bg-[var(--l-tint-2)] sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((st) => (
          <div key={st.label} className="relative bg-[var(--l-bg-2)] px-7 py-9">
            <span className="absolute left-7 top-0 h-[3px] w-10 rounded-b" style={{ background: st.color }} />
            <div className="font-mono text-[44px] font-medium leading-[1.15] tracking-[-0.04em] text-[var(--l-fg)]">
              <CountUp to={st.to} suffix={st.suffix} />
            </div>
            <div className="mt-1 text-[14px] text-[var(--l-fg-3)]">{st.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ compare */
function CellMark({ v }: { v: Cell }) {
  if (v === "yes") return <Check className="mx-auto size-5 text-[var(--l-green)]" />;
  if (v === "partial") return <Minus className="mx-auto size-5 text-[var(--l-fg-4)]" />;
  return <X className="mx-auto size-5 text-[var(--l-fg-4)]" />;
}

function Compare() {
  return (
    <section id="compare" className="relative scroll-mt-20 py-28">
      <div className="mx-auto max-w-6xl px-5 lg:px-8">
        <SectionTitle
          kicker="Why Cortix"
          title={
            <>
              Built in, <span className={s.gradText}>not bought separately.</span>
            </>
          }
          sub="How Cortix compares with traditional BI, generic AI chat and a stack of separate tools."
        />
        <Reveal className="mt-14 overflow-x-auto rounded-2xl border border-[var(--l-line)] bg-[var(--l-tint-1)]">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="border-b border-[var(--l-line)] text-[13px] text-[var(--l-fg-4)]">
                <th className="px-6 py-5 font-medium">Capability</th>
                <th className="px-4 py-5 text-center font-medium">Traditional BI</th>
                <th className="px-4 py-5 text-center font-medium">Generic AI chat</th>
                <th className="px-4 py-5 text-center font-medium">Multi-tool stack</th>
                <th className="bg-[var(--l-primary)] px-4 py-5 text-center font-semibold text-white">
                  <span className="inline-flex items-center gap-2">
                    <LogoMark size={18} /> Cortix
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((r) => (
                <tr key={r.feature} className="border-b border-[var(--l-line)] last:border-0">
                  <td className="px-6 py-4 text-[15px] text-[var(--l-fg-2)]">{r.feature}</td>
                  <td className="px-4 py-4">
                    <CellMark v={r.bi} />
                  </td>
                  <td className="px-4 py-4">
                    <CellMark v={r.ai} />
                  </td>
                  <td className="px-4 py-4">
                    <CellMark v={r.stack} />
                  </td>
                  <td className="bg-[var(--l-accent-soft)] px-4 py-4">
                    <CellMark v="yes" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>
        <p className="mt-4 text-center text-[13px] text-[var(--l-fg-4)]">
          <Minus className="mr-1 inline size-3.5 text-[var(--l-fg-4)]" /> needs an add-on, a separate product or custom
          work
        </p>

        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {COST.map((c, i) => (
            <Reveal key={c.title} delay={i * 0.07}>
              <div className="h-full rounded-2xl border border-[var(--l-line)] bg-[var(--l-tint-1)] p-6">
                <Tile color={c.color}>
                  <c.icon className="size-5" />
                </Tile>
                <div className="mt-4 text-[16px] font-semibold text-[var(--l-fg)]">{c.title}</div>
                <p className="mt-2 text-[14px] leading-6 text-[var(--l-fg-3)]">{c.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ CTA + footer */
function FinalCta({ signedIn, dashHref }: { signedIn: boolean; dashHref: string }) {
  return (
    <section className="relative px-5 pb-24 pt-10">
      <Reveal
        className={cn(
          "relative mx-auto max-w-6xl overflow-hidden rounded-2xl px-6 py-20 text-center sm:px-16",
          s.ctaBand,
        )}
      >
        <div className={cn("pointer-events-none absolute inset-0", s.ctaGrid)} />
        <div className="relative">
          <div className="mx-auto w-fit">
            <LogoMark size={56} />
          </div>
          <h2 className="mt-8 text-[38px] font-semibold leading-[1.05] tracking-[-0.035em] text-white sm:text-[60px]">
            Ask. Clean. <span className="text-[#c7d2fe]">Predict.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-[17px] leading-7 text-white/75">
            See what your data can do. Log in to the dashboard and explore the sample company.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <DashLink
              signedIn={signedIn}
              dashHref={dashHref}
              className="inline-flex h-12 items-center gap-2.5 rounded-lg bg-white px-7 text-[15px] font-semibold text-[#3730a3] shadow-[0_8px_24px_-10px_rgba(0,0,0,0.5)] transition hover:bg-white/90"
            >
              <LayoutDashboard className="size-[18px]" /> {signedIn ? "Open your dashboard" : "Log in to dashboard"}
            </DashLink>
            {!signedIn && (
              <Link
                href="/signup"
                className="inline-flex h-12 items-center gap-2 rounded-lg border border-white/30 px-7 text-[15px] font-medium text-white transition hover:bg-white/10"
              >
                Create an account <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-[var(--l-line)] px-5 py-10">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-[13px] text-[var(--l-fg-4)] sm:flex-row lg:px-3">
        <div className="flex items-center gap-2.5">
          <LogoMark size={22} />
          <span className="font-semibold tracking-[0.14em] text-[var(--l-fg-2)]">CORTIX</span>
          <span>· Enterprise AI &amp; Data Intelligence Platform</span>
        </div>
        <div className="flex gap-6">
          <a href="#product" className="hover:text-[var(--l-fg-2)]">
            Product
          </a>
          <a href="#security" className="hover:text-[var(--l-fg-2)]">
            Security
          </a>
          <Link href="/login" className="hover:text-[var(--l-fg-2)]">
            Log in
          </Link>
        </div>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ page */
export function LandingPage() {
  const me = useMe();
  const signedIn = !!me.data;
  const dashHref = me.data ? homeFor(me.data) : "/login";
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const dark = !mounted || resolvedTheme !== "light";
  return (
    <div className={cn("min-h-dvh font-sans antialiased", s.page)}>
      <Nav signedIn={signedIn} dashHref={dashHref} />
      <main>
        <Hero signedIn={signedIn} dashHref={dashHref} dark={dark} />
        <StackMarquee />
        <Problem />
        <Showcase />
        <HowItWorks />
        <Modules />
        <Security />
        <Stats />
        <Compare />
        <FinalCta signedIn={signedIn} dashHref={dashHref} />
      </main>
      <Footer />
    </div>
  );
}
