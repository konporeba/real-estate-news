// SERVER-ONLY, ASTRO-SIDE. Builds the same Publisher clients Phase 4's worker builds
// (src/worker/publish.ts's buildPublishers), but reading credentials from astro:env/server
// instead of process.env -- the Astro-side twin of src/lib/supabase-admin.ts. Never import it
// from a React island, any client-reachable path, or anything under src/worker/ — the worker runs
// in plain Node, where astro:env/server does not resolve, and uses src/worker/env.ts instead.
import {
  LINKEDIN_ACCESS_TOKEN,
  LINKEDIN_API_VERSION,
  LINKEDIN_CLIENT_ID,
  LINKEDIN_CLIENT_SECRET,
  LINKEDIN_ORGANIZATION_ID,
  LINKEDIN_REFRESH_TOKEN,
  META_ACCESS_TOKEN,
  META_IG_USER_ID,
  META_PAGE_ID,
  PUBLISHING_ENABLED,
  WORDPRESS_APP_PASSWORD,
  WORDPRESS_URL,
  WORDPRESS_USER,
} from "astro:env/server";

import { createFacebookPublisher } from "@/lib/publishing/facebook";
import { createInstagramPublisher } from "@/lib/publishing/instagram";
import { createLinkedinPublisher, linkedinCredentialsFromEnv } from "@/lib/publishing/linkedin";
import { publishingEnabled, testPublishers } from "@/lib/publishing/test-publisher";
import type { Publisher } from "@/lib/publishing/types";
import { SELECTION_PLATFORMS } from "@/lib/selection/rules";
import {
  createWordpressClient,
  testWebsiteClient,
  wordpressCredentialsFromEnv,
  type WebsiteClient,
} from "@/lib/website/wordpress";
import type { SelectionPlatform } from "@/types";

/** False in test mode: pages use it to say that nothing is really posted. */
export function isPublishingEnabled(): boolean {
  return publishingEnabled(PUBLISHING_ENABLED);
}

/**
 * The platforms the story picker may offer. In test mode every platform is offered, because
 * posting is simulated anyway. Once posting is live, only the platforms with credentials are:
 * offering one without them (LinkedIn, until it is set up) records a guaranteed `not_configured`
 * failure on publish day.
 */
export function selectablePlatforms(): SelectionPlatform[] {
  if (!isPublishingEnabled()) return [...SELECTION_PLATFORMS];
  const configured = buildPublishers();
  return SELECTION_PLATFORMS.filter((platform) => platform in configured);
}

/**
 * Which platform clients are usable, built from the app's own environment. Mirrors
 * src/worker/publish.ts's buildPublishers() exactly, credential-source aside, so the manual
 * "Publish now" route and the scheduled worker build identical Publisher instances.
 */
export function buildPublishers(): Partial<Record<SelectionPlatform, Publisher>> {
  if (!isPublishingEnabled()) return testPublishers();

  const publishers: Partial<Record<SelectionPlatform, Publisher>> = {};

  const instagram = createInstagramPublisher(
    META_ACCESS_TOKEN && META_IG_USER_ID ? { accessToken: META_ACCESS_TOKEN, igUserId: META_IG_USER_ID } : null,
  );
  if (instagram) publishers.instagram = instagram;

  const facebook = createFacebookPublisher(
    META_ACCESS_TOKEN && META_PAGE_ID ? { accessToken: META_ACCESS_TOKEN, pageId: META_PAGE_ID } : null,
  );
  if (facebook) publishers.facebook = facebook;

  const linkedin = createLinkedinPublisher(
    linkedinCredentialsFromEnv({
      LINKEDIN_ORGANIZATION_ID,
      LINKEDIN_ACCESS_TOKEN,
      LINKEDIN_CLIENT_ID,
      LINKEDIN_CLIENT_SECRET,
      LINKEDIN_REFRESH_TOKEN,
      LINKEDIN_API_VERSION,
    }),
  );
  if (linkedin) publishers.linkedin = linkedin;

  return publishers;
}

/** The website, mirroring src/worker/publish.ts's buildWebsiteClient(), credential source aside. */
export function buildWebsiteClient(): WebsiteClient | null {
  if (!isPublishingEnabled()) return testWebsiteClient();
  return createWordpressClient(wordpressCredentialsFromEnv({ WORDPRESS_URL, WORDPRESS_USER, WORDPRESS_APP_PASSWORD }));
}
