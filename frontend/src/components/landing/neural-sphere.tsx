"use client";

import * as React from "react";

/**
 * A real-time 3D "neural sphere": points on a Fibonacci sphere, linked to their nearest neighbours, rotated in 3D and
 * projected with perspective on a 2D canvas. Orbit rings carry travelling data pulses. It follows the pointer,
 * pauses when off screen and stays still for prefers-reduced-motion. No WebGL or extra dependency needed.
 */

type Vec = [number, number, number];

/** Deterministic PRNG (mulberry32), so the scene is identical on every load. */
function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSphere(n: number) {
  const pts: Vec[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const rand = prng(7);
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    const jitter = 1 + (rand() - 0.5) * 0.05;
    pts.push([Math.cos(th) * r * jitter, y * jitter, Math.sin(th) * r * jitter]);
  }
  const edges: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const near: Array<[number, number]> = [];
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const dx = pts[i][0] - pts[j][0];
      const dy = pts[i][1] - pts[j][1];
      const dz = pts[i][2] - pts[j][2];
      near.push([dx * dx + dy * dy + dz * dz, j]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < 3; k++) if (near[k][1] > i) edges.push([i, near[k][1]]);
  }
  // pulses travel along a fixed set of edges
  const pulses = Array.from({ length: 34 }, () => ({
    e: Math.floor(rand() * edges.length),
    speed: 0.25 + rand() * 0.5,
    off: rand(),
  }));
  return { pts, edges, pulses };
}

export function NeuralSphere({ className, dark = true }: { className?: string; dark?: boolean }) {
  const ref = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // palette per theme: light backgrounds need deeper, more opaque colours
    const C = dark
      ? {
          back: "99,102,241",
          front: "56,189,248",
          nodeFront: "238,242,255",
          nodeBack: "129,140,248",
          ring: "129,140,248",
          glow: [0.14, 0.05],
          edgeA: 0.34,
          nodeA: 0.6,
        }
      : {
          back: "129,140,248",
          front: "2,132,199",
          nodeFront: "30,27,75",
          nodeBack: "99,102,241",
          ring: "99,102,241",
          glow: [0.08, 0.03],
          edgeA: 0.4,
          nodeA: 0.72,
        };
    // data pulses use the product's chart hues
    const PULSE = ["99,102,241", "14,165,233", "16,185,129", "245,158,11", "236,72,153", "139,92,246"];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { pts, edges, pulses } = buildSphere(460);
    const proj = new Float32Array(pts.length * 3);

    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(canvas);

    const rings: Array<{ tilt: number; yaw: number; r: number; speed: number }> = [
      { tilt: 1.15, yaw: 0.3, r: 1.34, speed: 0.22 },
      { tilt: 0.55, yaw: -0.7, r: 1.52, speed: -0.16 },
      { tilt: 1.75, yaw: 1.2, r: 1.7, speed: 0.12 },
    ];

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!visible || document.hidden) return;
      const t = reduce ? 0 : (now - start) / 1000;
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;

      const rotY = t * 0.12 + pointer.x * 0.55;
      const rotX = 0.32 + pointer.y * 0.28;
      const cy = Math.cos(rotY);
      const sy = Math.sin(rotY);
      const cx = Math.cos(rotX);
      const sx = Math.sin(rotX);
      const R = Math.min(w, h) * 0.34;
      const ox = w / 2;
      const oy = h / 2;
      const breathe = 1 + Math.sin(t * 0.8) * 0.012;

      const project = (x: number, y: number, z: number, out: number[] | Float32Array, o: number) => {
        // rotate around Y then X
        const x1 = x * cy + z * sy;
        const z1 = -x * sy + z * cy;
        const y2 = y * cx - z1 * sx;
        const z2 = y * sx + z1 * cx;
        const f = 3 / (3 - z2);
        out[o] = ox + x1 * R * f * breathe;
        out[o + 1] = oy + y2 * R * f * breathe;
        out[o + 2] = z2;
      };

      for (let i = 0; i < pts.length; i++) project(pts[i][0], pts[i][1], pts[i][2], proj, i * 3);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // inner glow
      const glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, R * 1.25);
      glow.addColorStop(0, `rgba(99,102,241,${C.glow[0]})`);
      glow.addColorStop(0.45, `rgba(14,165,233,${C.glow[1]})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // back rings first
      const ringPts: number[] = [0, 0, 0];
      const drawRing = (ring: (typeof rings)[number], front: boolean, ri: number) => {
        const ct = Math.cos(ring.tilt);
        const st = Math.sin(ring.tilt);
        const cyw = Math.cos(ring.yaw);
        const syw = Math.sin(ring.yaw);
        ctx.beginPath();
        let started = false;
        for (let a = 0; a <= 128; a++) {
          const th = (a / 128) * Math.PI * 2;
          let x = Math.cos(th) * ring.r;
          let y = 0;
          let z = Math.sin(th) * ring.r;
          const y1 = y * ct - z * st;
          const z1 = y * st + z * ct;
          y = y1;
          z = z1;
          const x2 = x * cyw + z * syw;
          const z2 = -x * syw + z * cyw;
          x = x2;
          z = z2;
          project(x, y, z, ringPts, 0);
          const isFront = ringPts[2] > 0;
          if (isFront !== front) {
            started = false;
            continue;
          }
          if (!started) {
            ctx.moveTo(ringPts[0], ringPts[1]);
            started = true;
          } else ctx.lineTo(ringPts[0], ringPts[1]);
        }
        ctx.strokeStyle = `rgba(${C.ring},${front ? 0.28 : 0.1})`;
        ctx.lineWidth = 1;
        ctx.stroke();
        // travelling satellite
        const th = t * ring.speed * Math.PI * 2;
        let x = Math.cos(th) * ring.r;
        let y = 0;
        let z = Math.sin(th) * ring.r;
        const y1 = y * ct - z * st;
        const z1 = y * st + z * ct;
        y = y1;
        z = z1;
        const x2 = x * cyw + z * syw;
        z = -x * syw + z * cyw;
        x = x2;
        project(x, y, z, ringPts, 0);
        if (ringPts[2] > 0 === front) {
          const g = ctx.createRadialGradient(ringPts[0], ringPts[1], 0, ringPts[0], ringPts[1], 14);
          g.addColorStop(0, `rgba(${PULSE[ri % PULSE.length]},0.9)`);
          g.addColorStop(1, `rgba(${PULSE[ri % PULSE.length]},0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ringPts[0], ringPts[1], 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = dark ? "#fff" : `rgb(${C.nodeFront})`;
          ctx.beginPath();
          ctx.arc(ringPts[0], ringPts[1], 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      rings.forEach((r, i) => drawRing(r, false, i));

      // edges
      ctx.lineWidth = 0.8;
      for (const [a, b] of edges) {
        const za = proj[a * 3 + 2];
        const zb = proj[b * 3 + 2];
        const depth = ((za + zb) / 2 + 1) / 2; // 0 back .. 1 front
        const alpha = 0.04 + depth * depth * C.edgeA;
        const teal = depth > 0.62;
        ctx.strokeStyle = teal ? `rgba(${C.front},${alpha})` : `rgba(${C.back},${alpha})`;
        ctx.beginPath();
        ctx.moveTo(proj[a * 3], proj[a * 3 + 1]);
        ctx.lineTo(proj[b * 3], proj[b * 3 + 1]);
        ctx.stroke();
      }

      // nodes
      for (let i = 0; i < pts.length; i++) {
        const z = proj[i * 3 + 2];
        const depth = (z + 1) / 2;
        const r = 0.6 + depth * 1.9;
        ctx.fillStyle =
          depth > 0.7 ? `rgba(230,240,255,${0.35 + depth * 0.6})` : `rgba(162,159,255,${0.15 + depth * 0.6})`;
        ctx.beginPath();
        ctx.arc(proj[i * 3], proj[i * 3 + 1], r, 0, Math.PI * 2);
        ctx.fill();
      }

      // data pulses along edges
      for (let pi = 0; pi < pulses.length; pi++) {
        const p = pulses[pi];
        const [a, b] = edges[p.e];
        const k = (t * p.speed + p.off) % 1;
        const x = proj[a * 3] + (proj[b * 3] - proj[a * 3]) * k;
        const y = proj[a * 3 + 1] + (proj[b * 3 + 1] - proj[a * 3 + 1]) * k;
        const depth = ((proj[a * 3 + 2] + proj[b * 3 + 2]) / 2 + 1) / 2;
        if (depth < 0.45) continue;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 7);
        g.addColorStop(0, `rgba(${PULSE[pi % PULSE.length]},${depth})`);
        g.addColorStop(1, `rgba(${PULSE[pi % PULSE.length]},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      rings.forEach((r, i) => drawRing(r, true, i));
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, [dark]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
