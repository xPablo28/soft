import type { NextConfig } from "next";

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
    "/*": ["./supabase/migrations/0001_init.sql"],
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
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(), camera=(), microphone=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
