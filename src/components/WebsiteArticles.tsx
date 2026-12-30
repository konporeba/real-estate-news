// The website articles on the approval page: per story, the main photo and the Polish and English
// text. Everything stays editable until the article is on the website; saving redraws nothing.
import { useState } from "react";

import {
  isEditable,
  useWebsiteArticles,
  type WebsiteArticleView,
  type WebsiteStoryView,
} from "@/components/hooks/useWebsiteArticles";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/ui/button-styles";
import { cn } from "@/lib/utils";
import { LANGUAGE_LABELS, WEBSITE_LANGUAGES, type ArticleEdit, type WebsiteLanguage } from "@/lib/website/rules";

interface WebsiteArticlesProps {
  digestId: string;
  stories: WebsiteStoryView[];
  /** The week is approved, so failed articles can be sent to the website again. */
  canPublish: boolean;
}

const FIELD =
  "border-input bg-card w-full rounded-xl border px-4 py-3 text-base focus:outline-2 focus:outline-offset-2";

export function WebsiteArticles({ digestId, stories, canPublish }: WebsiteArticlesProps) {
  const editor = useWebsiteArticles(digestId, stories);
  const busy = editor.request.status === "busy";
  const articles = editor.drafts.flatMap((story) => story.articles);
  const anyEditable = articles.some(isEditable);
  const anyFailed = articles.some((article) => article.status === "failure");

  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col gap-4">
        {editor.drafts.map((story, index) => (
          <li key={story.clusterId} className="bg-card flex flex-col gap-5 rounded-[20px] border p-6 sm:p-7">
            <div>
              <p className="text-muted-foreground text-[13px] font-semibold tracking-[0.08em] uppercase">
                Article {index + 1} of {editor.drafts.length}
              </p>
              <h3 className="mt-1 text-lg font-bold">{story.heading}</h3>
            </div>
            <PhotoPicker
              story={story}
              disabled={busy || !story.articles.some(isEditable)}
              onChoose={(path) => {
                editor.choosePhoto(story.clusterId, path);
              }}
            />
            <StoryLanguages story={story} problems={editor.problems} disabled={busy} onChange={editor.updateArticle} />
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <p
          role={editor.request.status === "error" ? "alert" : "status"}
          className={cn(
            "text-sm",
            editor.request.status === "error" ? "text-destructive font-semibold" : "text-muted-foreground",
          )}
        >
          {editor.request.status === "error"
            ? editor.request.message
            : editor.problems.size > 0
              ? "Some articles need changes before you can save."
              : editor.changed
                ? "You have unsaved changes."
                : editor.request.status === "saved"
                  ? "Saved."
                  : ""}
        </p>
        {canPublish && anyFailed && (
          <button
            type="button"
            className={SECONDARY_BUTTON}
            disabled={busy || editor.changed}
            onClick={() => {
              void editor.retryPublish();
            }}
          >
            Try publishing the failed articles again
          </button>
        )}
        {anyEditable && (
          <button
            type="button"
            className={PRIMARY_BUTTON}
            disabled={busy || !editor.changed || editor.problems.size > 0}
            onClick={() => {
              void editor.save();
            }}
          >
            {busy ? "Working…" : "Save website articles"}
          </button>
        )}
      </div>
    </div>
  );
}

function PhotoPicker({
  story,
  disabled,
  onChoose,
}: {
  story: WebsiteStoryView;
  disabled: boolean;
  onChoose: (path: string) => void;
}) {
  if (story.photos.length === 0) {
    return <p className="text-muted-foreground text-sm">No photo is available. The article will have no picture.</p>;
  }
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm font-semibold">Main photo</legend>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {story.photos.map((photo, index) => (
          <label
            key={photo.path}
            className="has-checked:border-primary has-focus-visible:outline-primary cursor-pointer overflow-hidden rounded-xl border-3 border-transparent has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
          >
            <input
              type="radio"
              name={`photo-${story.clusterId}`}
              className="sr-only"
              checked={story.chosenPhoto === photo.path}
              onChange={() => {
                onChoose(photo.path);
              }}
            />
            <img src={photo.url} alt={`Photo ${index + 1}`} loading="lazy" className="aspect-4/3 w-full object-cover" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function StoryLanguages({
  story,
  problems,
  disabled,
  onChange,
}: {
  story: WebsiteStoryView;
  problems: Map<string, string>;
  disabled: boolean;
  onChange: (id: string, change: Partial<ArticleEdit>) => void;
}) {
  const [language, setLanguage] = useState<WebsiteLanguage>("pl");
  const article = story.articles.find((candidate) => candidate.language === language);

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Language" className="flex flex-wrap gap-2">
        {WEBSITE_LANGUAGES.map((option) => {
          const version = story.articles.find((candidate) => candidate.language === option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={option === language}
              className={cn(
                "min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold",
                option === language ? "bg-primary text-primary-foreground border-primary" : "border-input bg-card",
              )}
              onClick={() => {
                setLanguage(option);
              }}
            >
              {LANGUAGE_LABELS[option]}
              {(!version || version.status === "failure" || problems.has(version.id)) && " (needs attention)"}
            </button>
          );
        })}
      </div>
      {article ? (
        <ArticleFields
          key={article.id}
          article={article}
          problem={problems.get(article.id)}
          disabled={disabled}
          onChange={(change) => {
            onChange(article.id, change);
          }}
        />
      ) : (
        <p className="text-muted-foreground text-[15px]">
          The {LANGUAGE_LABELS[language]} article couldn’t be written safely, so it won’t be published. The social post
          isn’t affected.
        </p>
      )}
    </div>
  );
}

function ArticleFields({
  article,
  problem,
  disabled,
  onChange,
}: {
  article: WebsiteArticleView;
  problem: string | undefined;
  disabled: boolean;
  onChange: (change: Partial<ArticleEdit>) => void;
}) {
  const locked = disabled || !isEditable(article);
  const updateStatistic = (index: number, change: { label?: string; value?: string }) => {
    onChange({
      keyStatistics: article.keyStatistics.map((statistic, i) =>
        i === index ? { ...statistic, ...change } : statistic,
      ),
    });
  };

  return (
    <div lang={article.language} className="flex flex-col gap-4">
      {article.status === "success" && (
        <p className="text-sm">
          {article.url ? (
            <a href={article.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
              View on the website
            </a>
          ) : (
            "Test: nothing was published."
          )}
        </p>
      )}
      {article.status === "publishing" && <p className="text-muted-foreground text-sm">Being published…</p>}
      {article.status === "failure" && (
        <p role="alert" className="text-destructive text-sm font-semibold">
          Not published: {article.error ?? "no reason was recorded"}
        </p>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Title</span>
        <input
          type="text"
          className={FIELD}
          value={article.title}
          disabled={locked}
          onChange={(event) => {
            onChange({ title: event.target.value });
          }}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Summary, shown in the list of news</span>
        <textarea
          rows={3}
          className={cn(FIELD, "leading-relaxed")}
          value={article.summary}
          disabled={locked}
          onChange={(event) => {
            onChange({ summary: event.target.value });
          }}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Article. Leave an empty line between paragraphs</span>
        <textarea
          rows={14}
          className={cn(FIELD, "leading-relaxed")}
          value={article.body}
          disabled={locked}
          onChange={(event) => {
            onChange({ body: event.target.value });
          }}
        />
      </label>

      {article.keyStatistics.length > 0 && (
        <fieldset disabled={locked}>
          <legend className="text-sm font-semibold">Key figures</legend>
          <ul className="mt-2 flex flex-col gap-2">
            {article.keyStatistics.map((statistic, index) => (
              <li key={index} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  aria-label={`Figure ${index + 1}: label`}
                  className={cn(FIELD, "min-w-0 flex-[3_1_200px]")}
                  value={statistic.label}
                  onChange={(event) => {
                    updateStatistic(index, { label: event.target.value });
                  }}
                />
                <input
                  type="text"
                  aria-label={`Figure ${index + 1}: value`}
                  className={cn(FIELD, "min-w-0 flex-[1_1_110px]")}
                  value={statistic.value}
                  onChange={(event) => {
                    updateStatistic(index, { value: event.target.value });
                  }}
                />
                <button
                  type="button"
                  aria-label={`Remove figure ${index + 1}`}
                  className={SECONDARY_BUTTON}
                  onClick={() => {
                    onChange({ keyStatistics: article.keyStatistics.filter((_, i) => i !== index) });
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      {problem && (
        <p role="alert" className="text-destructive text-sm font-semibold">
          {problem}
        </p>
      )}
    </div>
  );
}
