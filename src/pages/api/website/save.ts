// Saves the approval page's website articles: edited texts in both languages and the chosen photos.
// The rules live in @/lib/website/rules (shared with the island) and @/lib/website/save.
import type { APIRoute } from "astro";

import { createServiceClient } from "@/lib/supabase-admin";
import { websiteSaveRequestSchema } from "@/lib/website/rules";
import { saveWebsiteEdits } from "@/lib/website/save";

export const prerender = false;

const STATUS_FOR = { not_found: 404, not_allowed: 409, invalid_request: 400, database_error: 500 } as const;

function fail(status: number, reason: string, message: string): Response {
  return Response.json({ ok: false, reason, message }, { status });
}

export const POST: APIRoute = async (context) => {
  // Checked before the body is read; see /api/digest/copy for why the middleware doesn't do it.
  if (!context.locals.operatorAuthenticated) return fail(401, "unauthorized", "operator session required");

  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return fail(400, "invalid_request", "request body must be JSON");
  }
  const parsed = websiteSaveRequestSchema.safeParse(body);
  if (!parsed.success) return fail(400, "invalid_request", "Some fields are empty or too long.");

  const client = createServiceClient();
  if (!client) return fail(503, "not_configured", "Supabase is not configured");

  const result = await saveWebsiteEdits(client, parsed.data);
  if (result.ok) return Response.json({ ok: true });
  if (result.reason === "database_error") {
    console.error(`website save failed: ${result.message}`);
    return fail(500, result.reason, "The articles could not be saved. Please try again.");
  }
  return fail(STATUS_FOR[result.reason], result.reason, result.message);
};
