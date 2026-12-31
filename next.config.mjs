/** @type {import('next').NextConfig} */
const spa = process.env.NEXT_PUBLIC_SPA === "1";
const dev = process.env.NODE_ENV !== "production";

// Content Security Policy and the other security headers, sent on every page.
// - scripts: only this site, the 8x8 (JaaS) call library and Google sign-in (college mail). Inline scripts are still allowed because
//   Next.js writes its page data inline; a nonce-based policy would need every page rendered per request.
// - connect: https/wss anywhere, because reminder webhooks go to whatever URL the user sets.
//   Supabase and the AI services are covered by that too.
// - frames: only the in-page call providers. Add a host here before using it as an "embed" room.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://8x8.vc https://accounts.google.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https: wss:",
  "media-src 'self' blob:",
  "frame-src 'self' https://accounts.google.com https://8x8.vc https://*.8x8.vc https://*.daily.co",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

export const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self \"https://8x8.vc\" \"https://*.daily.co\"), microphone=(self \"https://8x8.vc\" \"https://*.daily.co\"), display-capture=(self \"https://8x8.vc\" \"https://*.daily.co\"), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // `npm run build:artifact` → one static index.html with relative asset paths,
  // hash-routed sections, so it can be hosted as a single page anywhere.
  // A static host can't take headers from here: scripts/build-artifact.mjs writes them to artifact/_headers.
  ...(spa
    ? {
        output: "export",
        assetPrefix: "/__lifeos_rel__", // rewritten to relative paths by scripts/build-artifact.mjs
        images: { unoptimized: true },
        distDir: ".next-artifact",
      }
    : {
        pageExtensions: ["server.ts", "tsx", "ts"], // api routes end in .server.ts, so the static build skips them
        async headers() {
          return [{ source: "/:path*", headers: securityHeaders }];
        },
      }),
};

export default nextConfig;
