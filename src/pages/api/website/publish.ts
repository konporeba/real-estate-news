// Puts a week's articles on the client's website: the first half of "Publish now", and the retry
// for articles that failed. Separate from /api/publish/trigger because a Worker request may only
// make a limited number of outgoing calls, and the two together could exceed it.
import type { APIRoute } from "astro";
import { z } from "zod";

import { buildWebsiteClient } from "@/lib/publishing-admin";
import { createServiceClient } from "@/lib/supabase-admin";
import { runWebsitePublish } from "@/lib/website/publish";
import type { PublicationErrorReason } from "@/types";

export const prerender = false;

const requestSchema = z.object({ digestId: z.uuid() });

const STATUS_BY_REASON: Record<PublicationErrorReason, number> = {
  unauthorized: 401,
  invalid_request: 400,
  wrong_status: 409,
  not_found: 404,
  not_configured: 503,
  database_error: 500,
};

function fail(reason: PublicationErrorReason, message: string): Response {
  return Response.json({ ok: false, reason, message }, { status: STATUS_BY_REASON[reason] });
}

export const POST: APIRoute = async (context) => {
  if (!context.locals.operatorAuthenticated) return fail("unauthorized", "operator session required");

  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return fail("invalid_request", "request body must be JSON");
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return fail("invalid_request", "digestId must be a valid uuid");

  const client = createServiceClient();
  if (!client) return fail("not_configured", "Supabase is not configured");

  const outcome = await runWebsitePublish(client, parsed.data.digestId, buildWebsiteClient());
  if (!outcome.ok) {
    console.error(`website publish failed for ${parsed.data.digestId}: ${outcome.reason}: ${outcome.message}`);
    return fail(outcome.reason, "The articles could not be published. Please try again.");
  }
  return Response.json({ ok: true, articles: outcome.data });
};
