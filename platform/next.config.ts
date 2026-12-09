import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Sandbox previews serve the dev server through a proxied host, so Next.js
  // must accept cross-origin requests for its own dev assets in development.
  allowedDevOrigins: ["*.e2b.app"],
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  outputFileTracingIncludes: {
    "/*": ["./supabase/migrations/0001_init.sql"],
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
