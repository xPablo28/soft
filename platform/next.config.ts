import type { NextConfig } from "next";

/**
 * Campus pages embed OpenStreetMap. A policy without `frame-src` falls back to
 * `default-src`, which nothing else sets, so the maps render as empty boxes.
 * This applies in both environments.
 */
const MAP_FRAME_SRC = "frame-src https://www.openstreetmap.org";

/**
 * Framing policy.
 *
 * In production the site may only be framed by itself. In development it must
 * also be frameable by the sandbox preview, which serves the dev server inside
 * an iframe from https://<port>-<id>.e2b.app: `X-Frame-Options` cannot express
 * "self plus one other origin" and would blank the preview, so development
 * relies on `frame-ancestors` alone.
 */
const FRAME_HEADERS =
  process.env.NODE_ENV === "production"
    ? [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: `frame-ancestors 'none'; ${MAP_FRAME_SRC}` },
      ]
    : [{ key: "Content-Security-Policy", value: `frame-ancestors 'self' https://*.e2b.app; ${MAP_FRAME_SRC}` }];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Sandbox previews serve the dev server through a proxied host, so Next.js
  // must accept cross-origin requests for its own dev assets in development.
  allowedDevOrigins: ["*.e2b.app"],
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  // The repository root also has a package-lock.json for the older research
  // app; pin tracing to this app so Next.js does not guess the wrong root.
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    "/*": [
      "./supabase/migrations/0001_init.sql",
      "./supabase/migrations/0002_password_change_required.sql",
      "./supabase/migrations/0003_demo_inventory.sql",
    ],
  },
  async redirects() {
    return [
      // The staff sign-in form lives in the public layout. It used to sit under
      // /admin, where the console layout bounced signed-out visitors back to the
      // same address forever. Redirect at the edge, before any layout runs.
      { source: "/admin/login", destination: "/admin-login", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(), camera=(), microphone=()" },
        ].concat(FRAME_HEADERS),
      },
    ];
  },
};

export default nextConfig;
