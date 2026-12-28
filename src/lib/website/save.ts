// The operator's edits to the website articles and their photo choice. Unlike the slide text
// (edit-copy.ts) nothing is redrawn, so the week keeps its status, and saving stays possible after
// approval until an article is actually on the website.
import type { ServiceClient } from "@/lib/supabase-service";
import type { WebsiteSaveRequest } from "@/lib/website/rules";
import type { DigestStatus, KeyStatistic } from "@/types";

export const EDITABLE_STATUSES: DigestStatus[] = ["ready_for_approval", "approved", "skipped", "published"];

export type SaveWebsiteResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "not_allowed" | "invalid_request" | "database_error"; message: string };

export async function saveWebsiteEdits(client: ServiceClient, request: WebsiteSaveRequest): Promise<SaveWebsiteResult> {
  const { digestId, articles, photos } = request;
  const [digest, offered] = await Promise.all([
    client.from("digest").select("status").eq("id", digestId).maybeSingle(),
    client.from("website_photo").select("cluster_id, options").eq("digest_id", digestId),
  ]);
  const readError = digest.error ?? offered.error;
  if (readError) return { ok: false, reason: "database_error", message: readError.message };
  if (!digest.data) return { ok: false, reason: "not_found", message: "That week no longer exists." };
  if (!EDITABLE_STATUSES.includes(digest.data.status)) {
    return { ok: false, reason: "not_allowed", message: "The articles can't be edited at this stage." };
  }

  const optionsByCluster = new Map((offered.data ?? []).map((row) => [row.cluster_id, row.options]));
  if (photos.some((photo) => !optionsByCluster.get(photo.clusterId)?.includes(photo.path))) {
    return { ok: false, reason: "invalid_request", message: "That photo isn't one of this story's options." };
  }

  for (const photo of photos) {
    const { error } = await client
      .from("website_photo")
      .update({ chosen_path: photo.path })
      .eq("digest_id", digestId)
      .eq("cluster_id", photo.clusterId);
    if (error) return { ok: false, reason: "database_error", message: error.message };
  }

  for (const article of articles) {
    const { data, error } = await client
      .from("website_article")
      .update({
        title: article.title,
        summary: article.summary,
        body: article.body,
        key_statistics: article.keyStatistics.map(({ label, value }: KeyStatistic) => ({ label, value })),
      })
      .eq("id", article.id)
      .eq("digest_id", digestId)
      .in("publish_status", ["pending", "failure"])
      .select("id");
    if (error) return { ok: false, reason: "database_error", message: error.message };
    if (data.length === 0) {
      return {
        ok: false,
        reason: "not_allowed",
        message: `"${article.title}" is already on the website. Change it in WordPress instead.`,
      };
    }
  }
  return { ok: true };
}
