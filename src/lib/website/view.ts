// Loads a week's website articles for the approval page. Returns null when they can't be read: the
// page then says so, and approving the social post still works.
import { ASSET_BUCKET, SIGNED_URL_TTL_SECONDS } from "@/lib/digest/assets";
import type { ServiceClient } from "@/lib/supabase-service";
import type { WebsiteLanguage, WebsitePublishStatus } from "@/lib/website/rules";
import type { ApprovalStory, KeyStatistic } from "@/types";

export async function loadWebsiteStories(client: ServiceClient, digestId: string, stories: ApprovalStory[]) {
  const [articles, photos] = await Promise.all([
    client.from("website_article").select("*").eq("digest_id", digestId),
    client.from("website_photo").select("cluster_id, options, chosen_path").eq("digest_id", digestId),
  ]);
  const error = articles.error ?? photos.error;
  if (error || !articles.data || !photos.data) {
    console.error(`failed to load website articles for digest ${digestId}: ${error?.message ?? "no data"}`);
    return null;
  }
  if (articles.data.length === 0) return [];

  const urlByPath = new Map<string, string>();
  const paths = [...new Set(photos.data.flatMap((photo) => photo.options))];
  if (paths.length > 0) {
    const signed = await client.storage.from(ASSET_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
    if (signed.error) console.error(`failed to sign website photos for digest ${digestId}: ${signed.error.message}`);
    for (const entry of signed.data ?? [])
      if (entry.path && entry.signedUrl) urlByPath.set(entry.path, entry.signedUrl);
  }

  const articleRows = articles.data;
  const photoByCluster = new Map(photos.data.map((photo) => [photo.cluster_id, photo]));
  return stories.flatMap((story) => {
    const rows = articleRows.filter((row) => row.cluster_id === story.clusterId);
    if (rows.length === 0) return [];
    const photo = photoByCluster.get(story.clusterId);
    return [
      {
        clusterId: story.clusterId,
        heading: story.polishTitle,
        articles: rows.map((row) => ({
          id: row.id,
          language: row.language as WebsiteLanguage,
          title: row.title,
          summary: row.summary,
          body: row.body,
          keyStatistics: row.key_statistics as unknown as KeyStatistic[],
          status: row.publish_status as WebsitePublishStatus,
          url: row.post_url,
          error: row.error,
        })),
        photos: (photo?.options ?? []).flatMap((path) => {
          const url = urlByPath.get(path);
          return url ? [{ path, url }] : [];
        }),
        chosenPhoto: photo?.chosen_path ?? null,
      },
    ];
  });
}
