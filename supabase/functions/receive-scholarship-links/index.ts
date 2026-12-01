import { sql } from "../_shared/db.ts";
import { json } from "../_shared/http.ts";
import {
  checkCollectorKey,
  cleanLinks,
  COLLECTOR_SOURCES,
  keyed,
} from "../_shared/scholarship-links.ts";

/**
 * O26: the GitHub Actions collector sends the notice links it read from the Ministry of Education and DAAD lists,
 * or the reason it could not read one. Only a caller with the shared SCHOLARSHIP_LINKS_KEY is accepted.
 */
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const given = req.headers.get("x-collector-key") ?? "";
  if (!checkCollectorKey(given, Deno.env.get("SCHOLARSHIP_LINKS_KEY"))) {
    return json({ error: "forbidden" }, 403);
  }

  const body = (await req.json().catch(() => null)) as {
    source?: unknown;
    links?: unknown;
    error?: unknown;
  } | null;
  const source = typeof body?.source === "string" ? body.source : "";
  if (!COLLECTOR_SOURCES.includes(source)) return json({ error: "unknown_source" }, 400);

  if (typeof body?.error === "string") {
    await sql`select private.fail_scholarship_links(${source}, ${body.error.slice(0, 500)})`;
    return json({ source, failed: true });
  }
  if (!Array.isArray(body?.links)) return json({ error: "no_links" }, 400);

  const links = keyed(source, cleanLinks(source, body.links));
  const [row] = await sql`
    select private.set_scholarship_links(${source}, ${sql.json(links as never)}) as kept`;
  return json({ source, received: body.links.length, kept: Number(row?.kept ?? 0) });
});
