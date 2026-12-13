// Creates a new signing key pair for Pro redeem codes.
//   public half  → src/lib/pro-key.ts (shipped in the app; can only VERIFY codes)
//   private half → secrets/mint-key.txt (keep secret; can CREATE codes)
// Running this again invalidates every code issued with the old key.
import { mkdirSync, writeFileSync } from "node:fs";

const { subtle } = globalThis.crypto;
const kp = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const priv = await subtle.exportKey("jwk", kp.privateKey);
const pub = await subtle.exportKey("jwk", kp.publicKey);

const b64u = (s) => Buffer.from(s).toString("base64url");
const mintKey = "LOSKEY1." + b64u(JSON.stringify({ d: priv.d, x: priv.x, y: priv.y }));

writeFileSync(
  "src/lib/pro-key.ts",
  `/** Public half of the redeem-code signing key (safe to publish). Regenerate with scripts/generate-mint-key.mjs */\n` +
    `export const PUBLIC_JWK: JsonWebKey = ${JSON.stringify({ kty: "EC", crv: "P-256", x: pub.x, y: pub.y }, null, 2)};\n`,
);
mkdirSync("secrets", { recursive: true });
writeFileSync(
  "secrets/mint-key.txt",
  `SEPRA OS — YOUR PRIVATE MINT KEY\n` +
    `Keep this secret. Anyone who has it can create Pro codes for your app.\n` +
    `Paste it into the mint page (yourdomain.com/#mint) on your own device.\n\n${mintKey}\n`,
);
console.log("New key pair written. Public key:", pub.x.slice(0, 8) + "…");
