/** @type {import('next').NextConfig} */
const spa = process.env.NEXT_PUBLIC_SPA === "1";

const nextConfig = {
  reactStrictMode: true,
  // `npm run build:artifact` → one static index.html with relative asset paths,
  // hash-routed sections, so it can be hosted as a single page anywhere.
  ...(spa && {
    output: "export",
    assetPrefix: "/__lifeos_rel__", // rewritten to relative paths by scripts/build-artifact.mjs
    images: { unoptimized: true },
    distDir: ".next-artifact",
  }),
};

export default nextConfig;
