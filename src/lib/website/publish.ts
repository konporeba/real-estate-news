// SHARED between both runtimes, like src/lib/publishing/run.ts: puts a week's articles on the
// website. Runs before the social posts so their link leads somewhere, but never blocks them:
// every failure is recorded on its own article and can be retried from the approval page.
import { signAssetUrls } from "@/lib/publishing/assets";
import type { ServiceClient } from "@/lib/supabase-service";
import { buildPostHtml } from "@/lib/website/content";
import type { WebsiteLanguage } from "@/lib/website/rules";
import { NEWS_PAGE_PATH, type SitePhoto, type SitePost, type Step, type WebsiteClient } from "@/lib/website/wordpress";
import type { DigestStatus, KeyStatistic, PublicationResult, WebsiteArticleRow, WebsiteOutcome } from "@/types";

const PUBLISHABLE_STATUSES: DigestStatus[] = ["approved", "skipped", "published"];

/** A run that took articles this long ago is dead; its articles may be taken again. */
const STALE_CLAIM_MS = 10 * 60_000;

function databaseFail(error: { code: string; message: string }): PublicationResult<never> {
  return { ok: false, reason: "database_error", message: `${error.code}: ${error.message}` };
}

/** The photo's file name without folder or extension: a hash of its bytes (website-photos.ts). */
function photoKey(path: string): string {
  return path.replace(/^.*\//, "").replace(/\.\w+$/, "");
}

/**
 * Publish every article of the week that isn't on the website yet. `site` is null when WordPress
 * isn't configured. An empty result means there was nothing to do.
 */
export async function runWebsitePublish(
  client: ServiceClient,
  digestId: string,
  site: WebsiteClient | null,
  now: Date = new Date(),
): Promise<PublicationResult<WebsiteOutcome[]>> {
  const { data: digest, error: digestError } = await client
    .from("digest")
    .select("status")
    .eq("id", digestId)
    .maybeSingle();
  if (digestError) return databaseFail(digestError);
  if (!digest) return { ok: false, reason: "not_found", message: `no digest ${digestId}` };
  if (!PUBLISHABLE_STATUSES.includes(digest.status)) {
    return { ok: false, reason: "wrong_status", message: `digest is "${digest.status}", not approved` };
  }

  // One atomic update both picks the articles and marks them taken, so the Tuesday job and a
  // "Publish now" click at the same moment can never both create a post.
  const staleBefore = new Date(now.getTime() - STALE_CLAIM_MS).toISOString();
  const { data: articles, error: claimError } = await client
    .from("website_article")
    .update({ publish_status: "publishing", claimed_at: now.toISOString() })
    .eq("digest_id", digestId)
    .or(`publish_status.in.(pending,failure),and(publish_status.eq.publishing,claimed_at.lt.${staleBefore})`)
    .select("*");
  if (claimError) return databaseFail(claimError);
  if (articles.length === 0) return { ok: true, data: [] };

  const outcomes: WebsiteOutcome[] = [];
  const record = async (article: WebsiteArticleRow, result: Step<SitePost>) => {
    const language = article.language as WebsiteLanguage;
    outcomes.push(
      result.ok
        ? { title: article.title, language, ok: true, url: result.value.url }
        : { title: article.title, language, ok: false, error: result.error },
    );
    const { error } = await client
      .from("website_article")
      .update(
        result.ok
          ? {
              publish_status: "success",
              post_id: result.value.id,
              post_url: result.value.url || null,
              error: null,
              published_at: new Date().toISOString(),
            }
          : { publish_status: "failure", error: result.error },
      )
      .eq("id", article.id);
    // The post may exist; the stale claim is retried later and finds it by slug.
    if (error) console.error(`could not record website article ${article.id}: ${error.message}`);
  };
  const failAll = async (error: string): Promise<PublicationResult<WebsiteOutcome[]>> => {
    for (const article of articles) await record(article, { ok: false, error });
    return { ok: true, data: outcomes };
  };

  if (!site) return failAll("the website is not configured");

  const categories = await site.categoryIds();
  if (!categories.ok) return failAll(categories.error);
  const existing = await site.findPosts(articles.map((article) => article.slug));
  if (!existing.ok) return failAll(existing.error);

  const { data: photos, error: photoError } = await client
    .from("website_photo")
    .select("cluster_id, chosen_path")
    .eq("digest_id", digestId);
  if (photoError) return failAll(`could not read the chosen photos: ${photoError.message}`);
  const pathByCluster = new Map(photos.map((photo) => [photo.cluster_id, photo.chosen_path]));
  const signedByPath = await signAssetUrls(client, [...new Set(pathByCluster.values())]);

  // Each photo once, however many articles use it.
  const uploads = new Map<string, Step<SitePhoto>>();
  const photoFor = async (clusterId: string): Promise<Step<SitePhoto | null>> => {
    const path = pathByCluster.get(clusterId);
    // No photo was ever prepared for this story: the article is still worth publishing.
    if (!path) return { ok: true, value: null };
    const known = uploads.get(path);
    if (known) return known;
    const signed = signedByPath.get(path);
    const upload: Step<SitePhoto> = signed
      ? await site.ensurePhoto(photoKey(path), signed)
      : { ok: false, error: "the chosen photo could not be read" };
    uploads.set(path, upload);
    return upload;
  };

  for (const article of articles) {
    const alreadyThere = existing.value.get(article.slug);
    if (alreadyThere) {
      await record(article, { ok: true, value: alreadyThere });
      continue;
    }

    const photo = await photoFor(article.cluster_id);
    if (!photo.ok) {
      await record(article, photo);
      continue;
    }

    const language = article.language as WebsiteLanguage;
    const html = buildPostHtml(
      {
        language,
        body: article.body,
        keyStatistics: article.key_statistics as unknown as KeyStatistic[],
        sourceName: article.source_name,
        sourceUrl: article.source_url,
      },
      photo.value,
    );
    await record(
      article,
      await site.createPost({
        language,
        slug: article.slug,
        title: article.title,
        excerpt: article.summary,
        html,
        categoryId: categories.value[language],
        photoId: photo.value?.id ?? null,
      }),
    );
  }

  return { ok: true, data: outcomes };
}

/** The news page for the social posts to link to, or null until a Polish article of the week is live. */
export async function newsPageUrl(client: ServiceClient, digestId: string): Promise<string | null> {
  const { data, error } = await client
    .from("website_article")
    .select("post_url")
    .eq("digest_id", digestId)
    .eq("language", "pl")
    .eq("publish_status", "success")
    .not("post_url", "is", null)
    .limit(1);
  if (error) {
    console.error(`could not check for website articles, posting without a link: ${error.message}`);
    return null;
  }
  const url = data.at(0)?.post_url;
  return url ? new URL(NEWS_PAGE_PATH, url).toString() : null;
}
