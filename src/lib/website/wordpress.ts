// SHARED, runtime-neutral (plain fetch, no env access): the client's WordPress site through its
// REST API, signed in with an Application Password.
//
// The site is bilingual through the free Polylang plugin. `?lang=` sets a new post's language, but
// the free version has no API to link a post to its translation, so the two versions stay unlinked.
import type { WebsiteLanguage } from "@/lib/website/rules";

export type Step<T> = { ok: true; value: T } | { ok: false; error: string };

export interface SitePost {
  id: string;
  url: string;
}

export interface SitePhoto {
  id: number;
  url: string;
}

export interface NewPost {
  language: WebsiteLanguage;
  slug: string;
  title: string;
  excerpt: string;
  html: string;
  categoryId: number;
  photoId: number | null;
}

export interface WebsiteClient {
  /** Already published posts among `slugs`, by slug. */
  findPosts(slugs: readonly string[]): Promise<Step<Map<string, SitePost>>>;
  /** The news category of each language. */
  categoryIds(): Promise<Step<Record<WebsiteLanguage, number>>>;
  /** Upload a photo, or reuse the copy an earlier week uploaded under the same key. */
  ensurePhoto(key: string, imageUrl: string): Promise<Step<SitePhoto>>;
  createPost(post: NewPost): Promise<Step<SitePost>>;
}

export interface WordpressCredentials {
  siteUrl: string;
  user: string;
  appPassword: string;
}

export interface WordpressEnv {
  WORDPRESS_URL?: string;
  WORDPRESS_USER?: string;
  WORDPRESS_APP_PASSWORD?: string;
}

/** The categories the client created for the news, one per language. */
export const NEWS_CATEGORY_SLUGS: Record<WebsiteLanguage, string> = {
  pl: "rynek-nieruchomosci-w-hiszpanii",
  en: "the-real-estate-market-in-spain",
};

/** The Polish page listing the news, which the (Polish) social posts link to. */
export const NEWS_PAGE_PATH = "/aktualnosci/";

const TIMEOUT_MS = 30_000;

/** Null unless all three values are set. Any page of the site works as WORDPRESS_URL. */
export function wordpressCredentialsFromEnv(env: WordpressEnv): WordpressCredentials | null {
  const url = env.WORDPRESS_URL?.trim();
  const user = env.WORDPRESS_USER?.trim();
  const appPassword = env.WORDPRESS_APP_PASSWORD?.trim();
  if (!url || !user || !appPassword) return null;
  if (!URL.canParse(url)) return null;
  const parsed = new URL(url);
  // The password travels with every request, so it is never sent unencrypted.
  if (parsed.protocol !== "https:") return null;
  return { siteUrl: parsed.origin, user, appPassword };
}

export function createWordpressClient(credentials: WordpressCredentials | null): WebsiteClient | null {
  // Wrapped, not passed bare: workerd rejects a `fetch` called with a different `this`.
  return credentials ? buildWordpressClient(credentials, (input, init) => fetch(input, init)) : null;
}

function basicAuth({ user, appPassword }: WordpressCredentials): string {
  const bytes = new TextEncoder().encode(`${user}:${appPassword}`);
  return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Split out so the requests can be tested against a fake fetch. */
export function buildWordpressClient(credentials: WordpressCredentials, fetchImpl: typeof fetch): WebsiteClient {
  const authorization = basicAuth(credentials);

  async function call<T>(path: string, init: RequestInit = {}): Promise<Step<T>> {
    const headers = new Headers(init.headers);
    headers.set("authorization", authorization);
    // The site's server caches answers by address, signed-in ones included. A remembered "no such
    // post" would make a retry publish the article twice, so every lookup uses a fresh address.
    const isLookup = init.method === undefined;
    const address = isLookup ? `${path}${path.includes("?") ? "&" : "?"}_=${crypto.randomUUID()}` : path;
    try {
      const response = await fetchImpl(`${credentials.siteUrl}/wp-json/wp/v2${address}`, {
        ...init,
        headers,
        // A redirect could carry the password elsewhere, or turn a POST into a GET.
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = await response.text();
      if (!response.ok)
        return { ok: false, error: `WordPress error ${String(response.status)}: ${text.slice(0, 300)}` };
      return { ok: true, value: JSON.parse(text) as T };
    } catch (error) {
      return { ok: false, error: `WordPress request failed: ${messageOf(error)}` };
    }
  }

  return {
    async findPosts(slugs) {
      if (slugs.length === 0) return { ok: true, value: new Map() };
      const query = new URLSearchParams({ slug: slugs.join(","), per_page: "100", _fields: "id,slug,link" });
      const found = await call<{ id: number; slug: string; link: string }[]>(`/posts?${query.toString()}`);
      if (!found.ok) return found;
      return {
        ok: true,
        value: new Map(found.value.map((post) => [post.slug, { id: String(post.id), url: post.link }])),
      };
    },

    async categoryIds() {
      const slugs = Object.values(NEWS_CATEGORY_SLUGS).join(",");
      const query = new URLSearchParams({ slug: slugs, per_page: "100", _fields: "id,slug" });
      const found = await call<{ id: number; slug: string }[]>(`/categories?${query.toString()}`);
      if (!found.ok) return found;
      const idOf = (language: WebsiteLanguage) =>
        found.value.find((category) => category.slug === NEWS_CATEGORY_SLUGS[language])?.id;
      const pl = idOf("pl");
      const en = idOf("en");
      if (pl === undefined || en === undefined) {
        const missing = NEWS_CATEGORY_SLUGS[pl === undefined ? "pl" : "en"];
        return { ok: false, error: `the website has no "${missing}" category` };
      }
      return { ok: true, value: { pl, en } };
    },

    async ensurePhoto(key, imageUrl) {
      const slug = `news-photo-${key}`;
      const query = new URLSearchParams({ slug, _fields: "id,source_url" });
      const existing = await call<{ id: number; source_url: string }[]>(`/media?${query.toString()}`);
      if (!existing.ok) return existing;
      const reused = existing.value.at(0);
      if (reused) return { ok: true, value: { id: reused.id, url: reused.source_url } };

      let bytes: ArrayBuffer;
      let contentType: string;
      try {
        const image = await fetchImpl(imageUrl, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!image.ok) return { ok: false, error: `could not read the photo: ${String(image.status)}` };
        contentType = image.headers.get("content-type") ?? "image/jpeg";
        bytes = await image.arrayBuffer();
      } catch (error) {
        return { ok: false, error: `could not read the photo: ${messageOf(error)}` };
      }

      const extension = contentType.includes("png") ? "png" : "jpg";
      const uploaded = await call<{ id: number; source_url: string }>(
        `/media?${new URLSearchParams({ slug }).toString()}`,
        {
          method: "POST",
          headers: {
            "content-type": contentType,
            "content-disposition": `attachment; filename="${slug}.${extension}"`,
          },
          body: bytes,
        },
      );
      if (!uploaded.ok) return uploaded;
      return { ok: true, value: { id: uploaded.value.id, url: uploaded.value.source_url } };
    },

    async createPost(post) {
      const created = await call<{ id: number; link: string }>(`/posts?lang=${post.language}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          status: "publish",
          slug: post.slug,
          title: post.title,
          excerpt: post.excerpt,
          content: post.html,
          categories: [post.categoryId],
          ...(post.photoId === null ? {} : { featured_media: post.photoId }),
        }),
      });
      if (!created.ok) return created;
      return { ok: true, value: { id: String(created.value.id), url: created.value.link } };
    },
  };
}

/** Stands in for the site while PUBLISHING_ENABLED is off: contacts nothing, records `test-` ids. */
export function testWebsiteClient(): WebsiteClient {
  return {
    findPosts: () => Promise.resolve({ ok: true, value: new Map() }),
    categoryIds: () => Promise.resolve({ ok: true, value: { pl: 0, en: 0 } }),
    ensurePhoto: () => Promise.resolve({ ok: true, value: { id: 0, url: "" } }),
    createPost: (post) => Promise.resolve({ ok: true, value: { id: `test-${post.slug}`, url: "" } }),
  };
}
