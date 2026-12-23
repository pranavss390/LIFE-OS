// Lets Node's own test runner follow the app's "@/..." imports, with no test packages to install.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

registerHooks({
  resolve(spec, ctx, next) {
    if (!spec.startsWith("@/")) return next(spec, ctx);
    const base = `${process.cwd()}/src/${spec.slice(2)}`;
    const file = [base, `${base}.ts`].find((f) => existsSync(f) && /\.\w+$/.test(f)) ?? base;
    return next(pathToFileURL(file).href, ctx);
  },
});
