// The website articles' shared vocabulary and edit rules. Pure and client-safe: the editor island,
// the save route, the generation stage and the publisher all read the same definitions.
import { z } from "zod";

export const WEBSITE_LANGUAGES = ["pl", "en"] as const;
export type WebsiteLanguage = (typeof WEBSITE_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<WebsiteLanguage, string> = { pl: "Polish", en: "English" };

export type WebsitePublishStatus = "pending" | "publishing" | "success" | "failure";

const TITLE_MAX = 200;
const SUMMARY_MAX = 600;
const BODY_MAX = 15_000;

const statisticSchema = z.object({
  label: z.string().trim().min(1).max(200),
  value: z.string().trim().min(1).max(100),
});

const articleEditSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(TITLE_MAX),
  summary: z.string().trim().min(1).max(SUMMARY_MAX),
  body: z.string().trim().min(1).max(BODY_MAX),
  keyStatistics: z.array(statisticSchema).max(10),
});

export type ArticleEdit = z.infer<typeof articleEditSchema>;

export const websiteSaveRequestSchema = z.object({
  digestId: z.uuid(),
  articles: z.array(articleEditSchema).max(8),
  photos: z.array(z.object({ clusterId: z.uuid(), path: z.string().min(1).max(300) })).max(4),
});

export type WebsiteSaveRequest = z.infer<typeof websiteSaveRequestSchema>;

/** Why an edited article can't be saved, in words for the operator, or null when it's fine. */
export function articleProblem(article: ArticleEdit): string | null {
  if (!article.title.trim()) return "The title can't be empty.";
  if (article.title.trim().length > TITLE_MAX) return "The title is too long.";
  if (!article.summary.trim()) return "The summary can't be empty.";
  if (article.summary.trim().length > SUMMARY_MAX) return "The summary is too long.";
  if (!article.body.trim()) return "The article can't be empty.";
  if (article.body.trim().length > BODY_MAX) return "The article is too long.";
  return articleEditSchema.shape.keyStatistics.safeParse(article.keyStatistics).success
    ? null
    : "Each key figure needs a label and a value.";
}
