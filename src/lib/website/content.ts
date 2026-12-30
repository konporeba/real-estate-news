// Turns an article into what WordPress stores: escaped HTML in Gutenberg's block markup, so the
// client can open and edit a post in the normal editor. Pure; shared by both runtimes.
import { isSafeUrl } from "@/lib/utils";
import type { WebsiteLanguage } from "@/lib/website/rules";
import type { KeyStatistic } from "@/types";

export interface ArticleContent {
  language: WebsiteLanguage;
  body: string;
  keyStatistics: KeyStatistic[];
  sourceName: string;
  sourceUrl: string;
}

const WORDING: Record<WebsiteLanguage, { figures: string; source: string }> = {
  pl: { figures: "Najważniejsze liczby", source: "Źródło" },
  en: { figures: "Key figures", source: "Source" },
};

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function block(name: string, html: string, attributes?: Record<string, unknown>): string {
  const json = attributes ? ` ${JSON.stringify(attributes)}` : "";
  return `<!-- wp:${name}${json} -->\n${html}\n<!-- /wp:${name} -->`;
}

/** "Expansión — Inmobiliario" is our name for one of the paper's feeds; readers know the paper. */
export function publisherName(sourceName: string): string {
  return sourceName.split(" — ")[0].trim();
}

/** `photo` is repeated in the text because the theme shows the featured image only in lists. */
export function buildPostHtml(article: ArticleContent, photo: { id: number; url: string } | null): string {
  const words = WORDING[article.language];
  const blocks: string[] = [];

  if (photo) {
    blocks.push(
      block(
        "image",
        `<figure class="wp-block-image size-large"><img src="${escapeHtml(photo.url)}" alt="" class="wp-image-${String(photo.id)}"/></figure>`,
        { id: photo.id, sizeSlug: "large", linkDestination: "none" },
      ),
    );
  }

  for (const paragraph of article.body.split(/\n\s*\n/)) {
    const text = paragraph.trim();
    if (text) blocks.push(block("paragraph", `<p>${escapeHtml(text).replace(/\n/g, "<br>")}</p>`));
  }

  if (article.keyStatistics.length > 0) {
    blocks.push(block("heading", `<h2 class="wp-block-heading">${words.figures}</h2>`));
    const items = article.keyStatistics.map((statistic) =>
      block("list-item", `<li>${escapeHtml(statistic.label)}: <strong>${escapeHtml(statistic.value)}</strong></li>`),
    );
    blocks.push(block("list", `<ul class="wp-block-list">${items.join("\n")}</ul>`));
  }

  const name = escapeHtml(publisherName(article.sourceName));
  const source = isSafeUrl(article.sourceUrl)
    ? `<a href="${escapeHtml(article.sourceUrl)}" target="_blank" rel="noopener">${name}</a>`
    : name;
  blocks.push(block("paragraph", `<p>${words.source}: ${source}</p>`));

  return blocks.join("\n\n");
}

const SLUG_TITLE_MAX = 70;

/** A readable, unique web address: the title, then a piece of the story's id. */
export function articleSlug(title: string, clusterId: string): string {
  const words = title
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, SLUG_TITLE_MAX)
    .replace(/^-+|-+$/g, "");
  return `${words || "news"}-${clusterId.replace(/-/g, "").slice(0, 8)}`;
}
