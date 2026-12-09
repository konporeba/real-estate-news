// WORKER-SIDE (and Phase 5's app-side twin): posts the rendered images to the operator's Facebook
// Page via the Meta Graph API. Every image is uploaded as an unpublished Page photo first, then
// one feed post references all of them together — a single image still uses this same two-step
// shape (Facebook's single-photo endpoint could post directly), keeping one code path per platform
// rather than a single-vs-carousel branch inside this module.
import { truncateForPlatform } from "@/lib/publishing/caption";
import { createGraphClient, type GraphClient } from "@/lib/publishing/graph-api";
import type { Publisher, PublishAttempt } from "@/lib/publishing/types";

export interface FacebookCredentials {
  accessToken: string;
  pageId: string;
}

/** Effectively unbounded for this use case (Facebook's actual feed-post cap); kept for symmetry with the other platforms. */
export const FACEBOOK_MAX_CAPTION_LENGTH = 63_206;

/**
 * Build a Facebook publisher. Returns null when credentials are absent — the createEmailClient /
 * createSlidesClient precedent — so the caller surfaces `not_configured` instead of a crash.
 */
export function createFacebookPublisher(credentials: FacebookCredentials | null): Publisher | null {
  if (!credentials) return null;
  const clientFor = (token: string) => createGraphClient(fetch, token);
  return buildFacebookPublisher(credentials.pageId, clientFor(credentials.accessToken), clientFor);
}

/**
 * Exchange the configured token for the Page's own access token.
 *
 * Facebook only accepts the unpublished photo uploads below from a token that acts AS the Page
 * ("(#200) Unpublished posts must be posted to a page as the page itself"). META_ACCESS_TOKEN is
 * shared with Instagram and is a system-user token, which Instagram accepts but this step does
 * not. `GET /{page-id}?fields=access_token` returns the Page token for any token with a role on
 * the Page; for a non-expiring system-user token the Page token never expires either. Fetched per
 * publish rather than stored, so there is no second secret to keep in step with the first.
 */
async function pageClient(
  pageId: string,
  client: GraphClient,
  clientFor: (token: string) => GraphClient,
): Promise<{ ok: true; client: GraphClient } | { ok: false; error: string }> {
  const lookup = await client.get(pageId, { fields: "access_token" });
  if (!lookup.ok) return { ok: false, error: `could not get the Page access token: ${lookup.error}` };
  const token = lookup.data.access_token;
  if (typeof token !== "string" || token.length === 0) {
    return {
      ok: false,
      error:
        "could not get the Page access token: Meta returned none — the token needs a role on the Page " +
        "(pages_show_list + pages_manage_posts)",
    };
  }
  return { ok: true, client: clientFor(token) };
}

/** Split out so the request sequencing can be unit-tested against a fake Graph client. */
export function buildFacebookPublisher(
  pageId: string,
  client: GraphClient,
  clientFor: (token: string) => GraphClient,
): Publisher {
  return {
    async publish(images, rawCaption): Promise<PublishAttempt> {
      if (images.length === 0) return { ok: false, error: "no images to publish" };
      const caption = truncateForPlatform(rawCaption, FACEBOOK_MAX_CAPTION_LENGTH);

      const page = await pageClient(pageId, client, clientFor);
      if (!page.ok) return page;

      const photoIds: string[] = [];
      for (const image of images) {
        const uploaded = await page.client.post(`${pageId}/photos`, { url: image, published: "false" });
        if (!uploaded.ok) return uploaded;
        photoIds.push(String(uploaded.data.id));
      }

      const attachedMedia = JSON.stringify(photoIds.map((id) => ({ media_fbid: id })));
      const posted = await page.client.post(`${pageId}/feed`, { message: caption, attached_media: attachedMedia });
      if (!posted.ok) return posted;
      return { ok: true, postId: String(posted.data.id) };
    },
  };
}
