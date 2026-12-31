// Builds the single-page, relative-path version of Sepra into ./artifact
import { execSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

// A static page has no server, so the api routes step aside while it is built.
const API = "src/app/api";
const ASIDE = "src/.api-aside";
renameSync(API, ASIDE);
try {
  execSync("next build", { stdio: "inherit", env: { ...process.env, NEXT_PUBLIC_SPA: "1" } });
} finally {
  renameSync(ASIDE, API);
}

const out = ".next-artifact"; // with distDir set, `output: export` writes here
const dest = "artifact";
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest);
cpSync(join(out, "index.html"), join(dest, "index.html"));
// public/ files (app icons, web manifest) sit at the export root
for (const f of readdirSync("public")) cpSync(join(out, f), join(dest, f), { recursive: true });
// Hosts may reserve names starting with "_": ship Next's _next/ as assets/,
// and leave out underscore files a single static page never loads
// (_buildManifest, _ssgManifest, _not-found, pages/_app, pages/_error).
cpSync(join(out, "_next"), join(dest, "assets"), {
  recursive: true,
  filter: (src) => !src.split("/").slice(-1)[0].startsWith("_") || src.endsWith("/_next"),
});

// The build uses a placeholder asset prefix; make every asset path relative.
// CSS url()s resolve against the stylesheet, so fonts there become ../media/.
const PH = "/__lifeos_rel__/_next/";
const REL = "./assets/";
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
for (const f of walk(dest)) {
  if (!/\.(html|js|css)$/.test(f)) continue;
  let txt = readFileSync(f, "utf8");
  if (!txt.includes("__lifeos_rel__")) continue;
  if (f.endsWith(".css")) txt = txt.replaceAll(PH + "static/media/", "../media/");
  txt = txt.replaceAll(PH, REL).replaceAll("/__lifeos_rel__", ".");
  writeFileSync(f, txt);
}
// RSC payload files aren't needed for a single static page
for (const f of walk(dest)) if (f.endsWith(".txt")) rmSync(f);
console.log("artifact ready:", walk(dest).length, "files", existsSync(join(dest, "index.html")) ? "" : "(missing index!)");

// Security headers for static hosts that read a _headers file (Netlify, Cloudflare Pages).
// Other hosts: copy these into the host's own header settings.
process.env.NODE_ENV = "production";
const { securityHeaders } = await import("../next.config.mjs");
writeFileSync(join(dest, "_headers"), "/*\n" + securityHeaders.map((h) => `  ${h.key}: ${h.value}`).join("\n") + "\n");
