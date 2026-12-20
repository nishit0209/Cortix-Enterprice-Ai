import type { NextConfig } from "next";

/** Django API origin as seen from the Next.js server (Docker service name in compose, 127.0.0.1 in local dev to avoid IPv6 ::1 fallback delays on Windows). */
const API_INTERNAL_URL = (process.env.API_INTERNAL_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

/**
 * Content-Security-Policy: the app loads nothing from other sites (fonts are self-hosted, the API is proxied under
 * /api), so every source is 'self'. Next.js inlines its bootstrap scripts, hence 'unsafe-inline' for scripts; the
 * policy still blocks scripts, frames, forms and connections to any other origin, and framing of this site.
 * `next dev` also needs 'unsafe-eval' for fast refresh, so that is added only outside production builds.
 */
const isProd = process.env.NODE_ENV === "production";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isProd ? "" : " ws: wss:"}`,
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "manifest-src 'self'",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  // Django routes have no trailing slash; never let Next add or strip one on proxied paths.
  skipTrailingSlashRedirect: true,
  experimental: {
    middlewareClientMaxBodySize: "250mb",
    serverActions: {
      bodySizeLimit: "250mb",
    },
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "@xyflow/react",
      "framer-motion",
      "@radix-ui/react-avatar",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-label",
      "@radix-ui/react-popover",
      "@radix-ui/react-scroll-area",
      "@radix-ui/react-select",
      "@radix-ui/react-separator",
      "@radix-ui/react-slot",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
      "@tanstack/react-query",
      "@tanstack/react-table",
    ],
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_INTERNAL_URL}/api/:path*` },
      { source: "/healthz", destination: `${API_INTERNAL_URL}/healthz` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Content-Security-Policy", value: CSP },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
