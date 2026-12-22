// WORKER-SIDE. Translates each shortlisted cluster's representative article (title + lede) to
// Polish through F-03's invoke(), in one batched call. Mirrors score-clusters.ts's echo-real-id
// batch pattern, not cluster.ts's localized-index trick — the id set here is at most
// SHORTLIST_SIZE, so a real UUID per item costs nothing meaningful.
import { z } from "zod";

import type { LlmTransport } from "@/lib/llm/client";
import { invoke } from "@/lib/llm/invoke";
import type { ServiceClient } from "@/lib/supabase-service";
import type { LlmResult } from "@/types";

// Haiku 4.5, not DEFAULT_MODEL (Sonnet 5): a bounded (<=SHORTLIST_SIZE), mechanical
// faithful-translation task with an explicit completeness check on the output (below) —
// a good fit for the cheaper model, unlike clustering/scoring where correctness stakes
// and reliability at whole-pool scale argue for keeping Sonnet.
const TRANSLATION_MODEL = "claude-haiku-4-5";

/** Output-token budget per article in the batch, plus a fixed floor — a translation is short. */
const MAX_TOKENS_PER_ARTICLE = 300;
const MAX_TOKENS_FLOOR = 400;

/** One shortlisted cluster's representative article, as translation sees it. */
export interface TranslatableArticle {
  id: string;
  title: string;
  lede: string | null;
}

export interface Translation {
  polishTitle: string;
  polishSummary: string | null;
}

const translatedItemSchema = z.object({
  articleId: z.string(),
  polishTitle: z.string(),
  polishSummary: z.string().nullable(),
});
const translationBatchSchema = z.object({ translations: z.array(translatedItemSchema) });

const TRANSLATION_SYSTEM = `You translate Spanish and Catalan real-estate news into Polish for a Polish-speaking audience.

For each article you are given a title and, optionally, a short lede. Translate the title faithfully into natural, editorial Polish — not a word-for-word gloss. If a lede is given, translate it faithfully too: do not shorten, expand, or add information beyond what the original says. If no lede is given, return null for the summary rather than inventing one.

Echo each article's id exactly as given.`;

function buildTranslationPrompt(articles: TranslatableArticle[]): string {
  const blocks = articles.map((a) => `[articleId: ${a.id}]\n${a.title}${a.lede ? `\n${a.lede}` : ""}`);
  return `Translate each of the following ${articles.length} articles to Polish. Return one translation object per article, echoing its articleId exactly.\n\n${blocks.join("\n\n")}`;
}

/**
 * Passes over the shortlist: the first translates everything, each further one only the articles
 * the previous passes left out. A batch that drops articles is an occasional model slip (a rerun
 * of the same input usually comes back complete), so one bad answer must not fail the whole week.
 */
const MAX_TRANSLATION_PASSES = 3;

/**
 * The id as the prompt gave it, forgiving the slips a model makes when echoing one: surrounding
 * whitespace, quotes or brackets, or the whole `[articleId: …]` label copied back.
 */
function normalizeArticleId(raw: string): string {
  return raw
    .trim()
    .replace(/^\[?\s*articleId\s*:\s*/i, "")
    .replace(/^["'[\s]+|["'\]\s]+$/g, "");
}

/**
 * Translate the shortlist's representative articles to Polish in batched invoke() calls — at
 * most SHORTLIST_SIZE items, so this doesn't need scoreClusters' chunking/concurrency, which
 * exists for pools of hundreds of clusters. Articles a response leaves out are asked for again
 * (up to MAX_TRANSLATION_PASSES calls in all); any still missing after that is malformed_output:
 * a silently dropped translation would leave the dashboard falling back to the original-language
 * text for that story with no diagnostic.
 */
export async function translateShortlist(
  llm: LlmTransport | null,
  db: ServiceClient,
  digestId: string,
  articles: TranslatableArticle[],
  options: { ceilingUsd: number },
): Promise<LlmResult<Map<string, Translation>>> {
  const translations = new Map<string, Translation>();
  let missing = articles;

  for (let pass = 1; pass <= MAX_TRANSLATION_PASSES && missing.length > 0; pass++) {
    const result = await invoke(
      llm,
      db,
      digestId,
      {
        model: TRANSLATION_MODEL,
        system: TRANSLATION_SYSTEM,
        messages: [{ role: "user", content: buildTranslationPrompt(missing) }],
        maxTokens: missing.length * MAX_TOKENS_PER_ARTICLE + MAX_TOKENS_FLOOR,
        schema: translationBatchSchema,
      },
      options,
    );
    if (!result.ok) return result;

    const requested = new Set(missing.map((a) => a.id));
    for (const item of result.data.parsed.translations) {
      const id = normalizeArticleId(item.articleId);
      if (requested.has(id)) translations.set(id, { polishTitle: item.polishTitle, polishSummary: item.polishSummary });
    }
    missing = missing.filter((a) => !translations.has(a.id));
  }

  if (missing.length > 0) {
    return {
      ok: false,
      reason: "malformed_output",
      message: `translation omitted ${String(missing.length)} article(s) after ${String(MAX_TRANSLATION_PASSES)} attempts: ${missing.map((a) => a.id).join(", ")}`,
    };
  }

  return { ok: true, data: translations };
}
