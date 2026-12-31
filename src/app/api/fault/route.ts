import { readFault } from "@/lib/fault";

/**
 * A fault report from a reader's browser: the kind of error, where in our code, and which section.
 * One line in the server log and nothing else. `readFault` refuses anything that could be someone's words.
 * The static build, which has no server, leaves src/app/api out (scripts/build-artifact.mjs).
 */
export async function POST(req: Request) {
  const from = req.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return new Response(null, { status: 403 });
  const text = await req.text();
  const fault = text.length <= 1500 ? readFault(text) : null;
  if (!fault) return new Response(null, { status: 400 });
  console.error("sepra-fault", JSON.stringify(fault));
  return new Response(null, { status: 204 });
}
