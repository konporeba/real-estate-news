import { describe, expect, it, vi } from "vitest";

import { buildWordpressClient, wordpressCredentialsFromEnv } from "@/lib/website/wordpress";

const env = {
  WORDPRESS_URL: "https://site.es/aktualnosci/",
  WORDPRESS_USER: "u@x.es",
  WORDPRESS_APP_PASSWORD: "ab cd",
};

describe("wordpressCredentialsFromEnv", () => {
  it("accepts any page of the site", () => {
    expect(wordpressCredentialsFromEnv(env)?.siteUrl).toBe("https://site.es");
  });
  it("is null when incomplete, invalid or unencrypted", () => {
    expect(wordpressCredentialsFromEnv({ ...env, WORDPRESS_USER: "" })).toBeNull();
    expect(wordpressCredentialsFromEnv({ ...env, WORDPRESS_URL: "site.es" })).toBeNull();
    expect(wordpressCredentialsFromEnv({ ...env, WORDPRESS_URL: "http://site.es" })).toBeNull();
  });
});

function setup(...responses: Response[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = vi.fn((url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const next = responses.shift();
    return next ? Promise.resolve(next) : Promise.reject(new Error("offline"));
  });
  const client = buildWordpressClient(
    { siteUrl: "https://site.es", user: "u", appPassword: "p" },
    fetchImpl as unknown as typeof fetch,
  );
  return { client, calls };
}

describe("buildWordpressClient", () => {
  it("creates a published post in its language", async () => {
    const { client, calls } = setup(Response.json({ id: 5, link: "https://site.es/en/x/" }));
    const post = {
      language: "en" as const,
      slug: "x",
      title: "T",
      excerpt: "E",
      html: "<p>",
      categoryId: 349,
      photoId: 9,
    };
    expect(await client.createPost(post)).toEqual({ ok: true, value: { id: "5", url: "https://site.es/en/x/" } });
    expect(calls[0].url).toBe("https://site.es/wp-json/wp/v2/posts?lang=en");
    expect(JSON.parse(calls[0].init.body as string)).toMatchObject({
      status: "publish",
      slug: "x",
      categories: [349],
      featured_media: 9,
    });
    expect(new Headers(calls[0].init.headers).get("authorization")).toBe(`Basic ${btoa("u:p")}`);
  });

  it("reuses a photo that is already on the site", async () => {
    const { client, calls } = setup(Response.json([{ id: 3, source_url: "https://site.es/p.jpg" }]));
    expect(await client.ensurePhoto("abc", "https://signed/p")).toEqual({
      ok: true,
      value: { id: 3, url: "https://site.es/p.jpg" },
    });
    expect(calls).toHaveLength(1);
  });

  it("uploads a new photo and never sends the password to storage", async () => {
    const { client, calls } = setup(
      Response.json([]),
      new Response("bytes", { headers: { "content-type": "image/jpeg" } }),
      Response.json({ id: 4, source_url: "https://site.es/n.jpg" }),
    );
    expect((await client.ensurePhoto("abc", "https://signed/p")).ok).toBe(true);
    expect(calls[1].url).toBe("https://signed/p");
    expect(new Headers(calls[1].init.headers).has("authorization")).toBe(false);
  });

  // The live site answered a repeated lookup from its cache, hiding a post created in between.
  it("never repeats a lookup address, so a cached answer can't hide an existing post", async () => {
    const { client, calls } = setup(Response.json([]), Response.json([]));
    await client.findPosts(["a"]);
    await client.findPosts(["a"]);
    expect(calls[0].url).not.toBe(calls[1].url);
  });

  it("names a missing category", async () => {
    const { client } = setup(Response.json([{ id: 1, slug: "rynek-nieruchomosci-w-hiszpanii" }]));
    const result = await client.categoryIds();
    expect(!result.ok && result.error).toContain("the-real-estate-market-in-spain");
  });

  it("reports errors instead of throwing", async () => {
    const { client } = setup(new Response("nope", { status: 401 }));
    expect(await client.findPosts(["a"])).toMatchObject({ ok: false, error: expect.stringContaining("401") as string });
    expect(await client.findPosts(["a"])).toMatchObject({
      ok: false,
      error: expect.stringContaining("offline") as string,
    });
  });
});
