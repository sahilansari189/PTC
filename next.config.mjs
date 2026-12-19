import { baseContentSecurityPolicy } from "./security-policy.mjs";

const enforce = process.env.PTC_SCRIPT_CSP_ENFORCE === "yes";
const isPreview = process.env.VERCEL_ENV === "preview";
const baseline = { key: "Content-Security-Policy", value: baseContentSecurityPolicy };
// Exclusions mirror the proxy matcher. Preserve the existing policy for these routes.
const nonDocumentPaths = [
  "/api/:path*", "/_next/:path*", "/_vercel/:path*", "/icon/:path*", "/opengraph-image/:path*",
  "/:path(.*\\.[^/]+)",
];

export default {
  poweredByHeader: false,
  async redirects() {
    return [{ source: "/terms-and-conditions", destination: "/terms", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      ...(enforce ? nonDocumentPaths.map(source => ({ source, headers: [baseline] })) : []),
      {
        source: "/:path*",
        headers: [
          ...(enforce ? [] : [baseline]),
          ...(isPreview ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  env: {
    // Use the same build-time switch for config and proxy so they cannot disagree at runtime.
    PTC_CSP_COMPILED: enforce ? "enforce" : "off",
    FORMS_ENABLED:
      process.env.SUPABASE_URL &&
      (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY)
        ? "yes"
        : "no",
  },
};
