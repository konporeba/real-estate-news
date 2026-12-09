import { describe, expect, it, vi } from "vitest";

import { buildFacebookPublisher, createFacebookPublisher } from "@/lib/publishing/facebook";
import { createGraphClient } from "@/lib/publishing/graph-api";

const jsonResponse = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, ...init });

/** The Page lookup's answer: what Meta returns for GET /{page-id}?fields=access_token. */
const pageTokenResponse = () => jsonResponse({ id: "page-1", access_token: "page-token" });

/** One fetch mock behind every client, so the calls' order and tokens can be asserted together. */
function setup(fetchImpl: ReturnType<typeof vi.fn>) {
  const clientFor = (token: string) => createGraphClient(fetchImpl, token);
  return buildFacebookPublisher("page-1", clientFor("system-user-token"), clientFor);
}

function postBody(call: unknown[]): URLSearchParams {
  const [, init] = call as [string, RequestInit];
  return new URLSearchParams(init.body as string);
}

describe("createFacebookPublisher", () => {
  it("returns null when credentials are absent", () => {
    expect(createFacebookPublisher(null)).toBeNull();
  });
});

describe("buildFacebookPublisher", () => {
  it("publishes a single image: get the Page token, upload the photo unpublished, then post to the feed", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(pageTokenResponse())
      .mockResolvedValueOnce(jsonResponse({ id: "photo-1" }))
      .mockResolvedValueOnce(jsonResponse({ id: "post-1" }));
    const publisher = setup(fetchImpl);

    const result = await publisher.publish(["https://signed/a.png"], "caption text");

    expect(result).toEqual({ ok: true, postId: "post-1" });

    const [photoUrl] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect(photoUrl).toContain("page-1/photos");
    const photoBody = postBody(fetchImpl.mock.calls[1]);
    expect(photoBody.get("url")).toBe("https://signed/a.png");
    expect(photoBody.get("published")).toBe("false");

    const [feedUrl] = fetchImpl.mock.calls[2] as [string, RequestInit];
    expect(feedUrl).toContain("page-1/feed");
    const feedBody = postBody(fetchImpl.mock.calls[2]);
    expect(feedBody.get("message")).toBe("caption text");
    expect(JSON.parse(feedBody.get("attached_media") ?? "[]")).toEqual([{ media_fbid: "photo-1" }]);
  });

  it("looks up the Page token with the configured token, then uploads and posts AS the Page", async () => {
    // The regression this guards: Meta rejects unpublished photo uploads made with the shared
    // system-user token — "(#200) Unpublished posts must be posted to a page as the page itself".
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(pageTokenResponse())
      .mockResolvedValueOnce(jsonResponse({ id: "photo-1" }))
      .mockResolvedValueOnce(jsonResponse({ id: "post-1" }));
    const publisher = setup(fetchImpl);

    await publisher.publish(["https://signed/a.png"], "caption");

    const lookupUrl = new URL((fetchImpl.mock.calls[0] as [string])[0]);
    expect(lookupUrl.pathname).toMatch(/\/page-1$/);
    expect(lookupUrl.searchParams.get("fields")).toBe("access_token");
    expect(lookupUrl.searchParams.get("access_token")).toBe("system-user-token");

    expect(postBody(fetchImpl.mock.calls[1]).get("access_token")).toBe("page-token");
    expect(postBody(fetchImpl.mock.calls[2]).get("access_token")).toBe("page-token");
  });

  it("uploads every image before posting, referencing all of them in one feed post", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(pageTokenResponse())
      .mockResolvedValueOnce(jsonResponse({ id: "photo-1" }))
      .mockResolvedValueOnce(jsonResponse({ id: "photo-2" }))
      .mockResolvedValueOnce(jsonResponse({ id: "post-1" }));
    const publisher = setup(fetchImpl);

    const result = await publisher.publish(["https://signed/a.png", "https://signed/b.png"], "carousel caption");

    expect(result).toEqual({ ok: true, postId: "post-1" });
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    expect(JSON.parse(postBody(fetchImpl.mock.calls[3]).get("attached_media") ?? "[]")).toEqual([
      { media_fbid: "photo-1" },
      { media_fbid: "photo-2" },
    ]);
  });

  it("returns an error without throwing when given no images, before calling Meta at all", async () => {
    const fetchImpl = vi.fn();
    const publisher = setup(fetchImpl);

    const result = await publisher.publish([], "caption");

    expect(result).toEqual({ ok: false, error: "no images to publish" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("fails without uploading anything when the Page token lookup fails", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ error: { message: "Invalid OAuth access token", code: 190 } }, { status: 400 }),
      );
    const publisher = setup(fetchImpl);

    const result = await publisher.publish(["https://signed/a.png"], "caption");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("could not get the Page access token");
    expect(result.error).toContain("Invalid OAuth access token");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("fails without uploading anything when Meta returns no Page token", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(jsonResponse({ id: "page-1" }));
    const publisher = setup(fetchImpl);

    const result = await publisher.publish(["https://signed/a.png"], "caption");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("Meta returned none");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("fails without posting to the feed when a photo upload fails", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(pageTokenResponse())
      .mockResolvedValue(jsonResponse({ error: { message: "Invalid URL", code: 100 } }, { status: 400 }));
    const publisher = setup(fetchImpl);

    const result = await publisher.publish(["https://signed/bad.png"], "caption");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("Invalid URL");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
