// WORKER-SIDE. Prepares the photos the operator can choose from for each website article: the
// background photos of the carousel deck, copied into Storage. The first one offered, and the
// default, is the photo on that story's own slide, so the website and the social post match.
import { createHash } from "node:crypto";

import type { ServiceClient } from "@/lib/supabase-service";
import { fetchRenderInput, templateSlides } from "@/lib/visuals/render";
import { assignSections, assignSlides, isoWeekNumber, storySections } from "@/lib/visuals/sections";
import type { Slide, SlidesTransport } from "@/lib/visuals/slides-client";
import { readCarouselDeck } from "@/lib/visuals/template";
import type { DigestRun } from "@/types";

export const PHOTO_OPTIONS = 6;
const PHOTO_FOLDER = "website-photos";
const DOWNLOAD_TIMEOUT_MS = 30_000;

export interface PhotoOptions {
  bucket: string;
  deckId: string;
  fetchImpl?: typeof fetch;
}

/** The slide's photo: its rearmost image, which fills the slide behind the design. */
export function backgroundPhotoUrl(slide: Slide): string | null {
  return slide.pageElements?.find((element) => element.image?.contentUrl)?.image?.contentUrl ?? null;
}

/**
 * Offer photos for every story of the week that has a website article and none offered yet, so
 * redrawing the slides keeps the operator's choice. Returns the number of stories prepared.
 * Throws on failure: the caller treats photos as optional.
 */
export async function prepareWebsitePhotos(
  slides: SlidesTransport,
  client: ServiceClient,
  digest: DigestRun,
  options: PhotoOptions,
): Promise<number> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const [articles, offered] = await Promise.all([
    client.from("website_article").select("cluster_id").eq("digest_id", digest.id),
    client.from("website_photo").select("cluster_id").eq("digest_id", digest.id),
  ]);
  const readError = articles.error ?? offered.error;
  if (readError) throw new Error(readError.message);
  const waiting = new Set((articles.data ?? []).map((row) => row.cluster_id));
  for (const row of offered.data ?? []) waiting.delete(row.cluster_id);
  if (waiting.size === 0) return 0;

  const input = await fetchRenderInput(client, digest.id);
  if (!input.ok) throw new Error(input.message);
  const presentation = await slides.getPresentation(options.deckId);
  if (!presentation.ok) throw new Error(presentation.message);
  const deck = readCarouselDeck(templateSlides(presentation.data));

  // The same choice the renderer makes (render.ts, buildCarouselPlans).
  const details = input.data.copies.map((copy) => input.data.details.get(copy.cluster_id) ?? null);
  const ownSlides = assignSlides(assignSections(details), deck.stories, isoWeekNumber(digest.window_start));

  const stored = new Map<string, string>();
  const store = async (slide: Slide): Promise<string | null> => {
    const known = stored.get(slide.objectId);
    if (known) return known;
    const url = backgroundPhotoUrl(slide);
    if (!url) return null;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`photo download failed: ${String(response.status)}`);
    const contentType = response.headers.get("content-type") ?? "";
    if (!/^image\/(?:jpeg|png)/.test(contentType)) throw new Error(`unexpected photo type "${contentType}"`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    // Named by content: the same photo is stored, and later uploaded to WordPress, only once.
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 24);
    const path = `${PHOTO_FOLDER}/${hash}.${contentType.startsWith("image/png") ? "png" : "jpg"}`;
    const { error } = await client.storage.from(options.bucket).upload(path, bytes, { contentType, upsert: true });
    if (error) throw new Error(`photo upload failed: ${error.message}`);
    stored.set(slide.objectId, path);
    return path;
  };

  let prepared = 0;
  for (const [index, copy] of input.data.copies.entries()) {
    if (!waiting.has(copy.cluster_id)) continue;
    const own = ownSlides[index];
    const sections = storySections(details[index]);
    const pool = deck.stories.filter((story) => sections.includes(story.section));
    // Continue from the story's own slide, so stories of one week are not all offered the same six.
    const start = own ? pool.indexOf(own) : 0;
    const paths: string[] = [];
    for (let step = 0; step < pool.length && paths.length < PHOTO_OPTIONS; step += 1) {
      const path = await store(pool[(Math.max(start, 0) + step) % pool.length].slide);
      if (path && !paths.includes(path)) paths.push(path);
    }
    if (paths.length === 0) continue;

    const { error } = await client
      .from("website_photo")
      .insert({ digest_id: digest.id, cluster_id: copy.cluster_id, options: paths, chosen_path: paths[0] });
    if (error) throw new Error(error.message);
    prepared += 1;
  }
  return prepared;
}
