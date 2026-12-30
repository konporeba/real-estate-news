import { describe, expect, it, vi } from "vitest";

import type { ServiceClient } from "@/lib/supabase-service";
import { runWebsitePublish } from "@/lib/website/publish";
import type { WebsiteClient } from "@/lib/website/wordpress";

const article = (id: string, language: "pl" | "en", cluster = "c1") => ({
  id,
  cluster_id: cluster,
  language,
  title: `Title ${id}`,
  summary: "S",
  body: "B",
  key_statistics: [],
  source_name: "El País",
  source_url: "https://elpais.com/a",
  slug: `slug-${id}`,
});

function setup(claimed: ReturnType<typeof article>[], status = "approved") {
  const recorded: Record<string, unknown>[] = [];
  const db = {
    from: (table: string) => {
      if (table === "digest")
        return {
          select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { status }, error: null }) }) }),
        };
      if (table === "website_photo")
        return {
          select: () => ({
            eq: () =>
              Promise.resolve({ data: [{ cluster_id: "c1", chosen_path: "website-photos/h1.jpg" }], error: null }),
          }),
        };
      return {
        update: (values: Record<string, unknown>) => ({
          eq: (_column: string, value: string) => {
            if (values.publish_status === "publishing")
              return { or: () => ({ select: () => Promise.resolve({ data: claimed, error: null }) }) };
            recorded.push({ id: value, ...values });
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
    storage: {
      from: () => ({
        createSignedUrls: (paths: string[]) =>
          Promise.resolve({ data: paths.map((path) => ({ path, signedUrl: `https://signed/${path}` })), error: null }),
      }),
    },
  } as unknown as ServiceClient;

  const site = {
    findPosts: vi.fn<WebsiteClient["findPosts"]>().mockResolvedValue({ ok: true, value: new Map() }),
    categoryIds: vi.fn<WebsiteClient["categoryIds"]>().mockResolvedValue({ ok: true, value: { pl: 347, en: 349 } }),
    ensurePhoto: vi
      .fn<WebsiteClient["ensurePhoto"]>()
      .mockResolvedValue({ ok: true, value: { id: 9, url: "https://site/p" } }),
    createPost: vi.fn<WebsiteClient["createPost"]>((post) =>
      Promise.resolve({ ok: true, value: { id: "1", url: `https://site/${post.slug}` } }),
    ),
  };
  return { db, site, recorded };
}

describe("runWebsitePublish", () => {
  it("publishes each language in its own category and uploads a shared photo once", async () => {
    const { db, site, recorded } = setup([article("a", "pl"), article("b", "en")]);
    const result = await runWebsitePublish(db, "d", site);
    expect(result.ok && result.data.map((o) => o.ok)).toEqual([true, true]);
    expect(site.createPost.mock.calls.map(([post]) => [post.language, post.categoryId, post.photoId])).toEqual([
      ["pl", 347, 9],
      ["en", 349, 9],
    ]);
    expect(site.ensurePhoto).toHaveBeenCalledExactlyOnceWith("h1", "https://signed/website-photos/h1.jpg");
    expect(recorded.map((row) => row.publish_status)).toEqual(["success", "success"]);
  });

  it("adopts a post an interrupted run already created instead of creating another", async () => {
    const { db, site, recorded } = setup([article("a", "pl")]);
    site.findPosts.mockResolvedValue({ ok: true, value: new Map([["slug-a", { id: "77", url: "https://site/a" }]]) });
    await runWebsitePublish(db, "d", site);
    expect(site.createPost).not.toHaveBeenCalled();
    expect(recorded[0]).toMatchObject({ publish_status: "success", post_id: "77" });
  });

  it("creates nothing when it cannot tell what is already published", async () => {
    const { db, site, recorded } = setup([article("a", "pl")]);
    site.findPosts.mockResolvedValue({ ok: false, error: "down" });
    await runWebsitePublish(db, "d", site);
    expect(site.createPost).not.toHaveBeenCalled();
    expect(recorded[0]).toMatchObject({ publish_status: "failure", error: "down" });
  });

  it("keeps going when one article fails", async () => {
    const { db, site } = setup([article("a", "pl"), article("b", "en")]);
    site.createPost.mockResolvedValueOnce({ ok: false, error: "500" });
    const result = await runWebsitePublish(db, "d", site);
    expect(result.ok && result.data.map((o) => o.ok)).toEqual([false, true]);
  });

  it("publishes without a photo when none was prepared", async () => {
    const { db, site } = setup([article("a", "pl", "c2")]);
    await runWebsitePublish(db, "d", site);
    expect(site.createPost.mock.calls[0][0].photoId).toBeNull();
  });

  it("refuses a week that was not approved, and records when the site is not configured", async () => {
    const refused = setup([article("a", "pl")], "ready_for_approval");
    expect(await runWebsitePublish(refused.db, "d", refused.site)).toMatchObject({ ok: false, reason: "wrong_status" });
    const unset = setup([article("a", "pl")]);
    await runWebsitePublish(unset.db, "d", null);
    expect(unset.recorded[0]).toMatchObject({ publish_status: "failure" });
  });
});
