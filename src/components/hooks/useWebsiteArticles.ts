// State for the WebsiteArticles island: draft texts and photo choices, saving them, and retrying
// articles that didn't reach the website.
import { useCallback, useEffect, useMemo, useState } from "react";

import { articleProblem, type ArticleEdit, type WebsiteLanguage, type WebsitePublishStatus } from "@/lib/website/rules";

export interface WebsiteArticleView extends ArticleEdit {
  language: WebsiteLanguage;
  status: WebsitePublishStatus;
  url: string | null;
  error: string | null;
}

export interface WebsiteStoryView {
  clusterId: string;
  /** The story's Polish headline, so the operator recognises it. */
  heading: string;
  articles: WebsiteArticleView[];
  photos: { path: string; url: string }[];
  chosenPhoto: string | null;
}

type RequestState = { status: "idle" | "busy" | "saved" } | { status: "error"; message: string };

/** Text can change until the article is on the website, or on its way there. */
export function isEditable(article: WebsiteArticleView): boolean {
  return article.status === "pending" || article.status === "failure";
}

async function post(url: string, body: unknown): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const answer = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
    return response.ok && answer.ok ? null : (answer.message ?? "Something went wrong. Please try again.");
  } catch {
    return "Could not reach the server. Check your connection and try again.";
  }
}

export function useWebsiteArticles(digestId: string, original: WebsiteStoryView[]) {
  const [saved, setSaved] = useState(original);
  const [drafts, setDrafts] = useState(original);
  const [request, setRequest] = useState<RequestState>({ status: "idle" });

  const changed = drafts !== saved && JSON.stringify(drafts) !== JSON.stringify(saved);

  const problems = useMemo(() => {
    const found = new Map<string, string>();
    for (const article of drafts.flatMap((story) => story.articles).filter(isEditable)) {
      const problem = articleProblem(article);
      if (problem) found.set(article.id, problem);
    }
    return found;
  }, [drafts]);

  // Approving reloads the page, which would silently drop unsaved text.
  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [changed]);

  const updateArticle = useCallback((id: string, change: Partial<ArticleEdit>) => {
    setRequest({ status: "idle" });
    setDrafts((stories) =>
      stories.map((story) => ({
        ...story,
        articles: story.articles.map((article) => (article.id === id ? { ...article, ...change } : article)),
      })),
    );
  }, []);

  const choosePhoto = useCallback((clusterId: string, path: string) => {
    setRequest({ status: "idle" });
    setDrafts((stories) =>
      stories.map((story) => (story.clusterId === clusterId ? { ...story, chosenPhoto: path } : story)),
    );
  }, []);

  const save = useCallback(async () => {
    setRequest({ status: "busy" });
    const message = await post("/api/website/save", {
      digestId,
      articles: drafts
        .flatMap((story) => story.articles)
        .filter(isEditable)
        .map(({ id, title, summary, body, keyStatistics }) => ({ id, title, summary, body, keyStatistics })),
      photos: drafts.flatMap((story) =>
        story.chosenPhoto ? [{ clusterId: story.clusterId, path: story.chosenPhoto }] : [],
      ),
    });
    if (message) {
      setRequest({ status: "error", message });
      return;
    }
    setSaved(drafts);
    setRequest({ status: "saved" });
  }, [digestId, drafts]);

  const retryPublish = useCallback(async () => {
    setRequest({ status: "busy" });
    const message = await post("/api/website/publish", { digestId });
    if (message) setRequest({ status: "error", message });
    else window.location.reload();
  }, [digestId]);

  return { drafts, changed, problems, request, updateArticle, choosePhoto, save, retryPublish };
}
