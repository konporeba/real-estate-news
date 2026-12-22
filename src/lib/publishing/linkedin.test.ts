import { describe, expect, it, vi } from "vitest";

import {
  buildLinkedinPublisher,
  createLinkedinPublisher,
  DEFAULT_LINKEDIN_API_VERSION,
  escapeLinkedinCommentary,
  LINKEDIN_MAX_CAPTION_LENGTH,
  linkedinCommentary,
  linkedinCredentialsFromEnv,
} from "@/lib/publishing/linkedin";

const jsonResponse = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, ...init });

const credentials = { accessToken: "token-1", organizationUrn: "urn:li:organization:123" };
const refresh = { clientId: "client-1", clientSecret: "secret-1", refreshToken: "refresh-1" };

/** The three calls registering one image: initializeUpload, source download, PUT upload. */
const imageCalls = (n: number) => [
  jsonResponse({ value: { uploadUrl: `https://upload/${String(n)}`, image: `urn:li:image:${String(n)}` } }),
  new Response(new Uint8Array([n]), { status: 200 }),
  new Response(null, { status: 201 }),
];
const postCreated = (id: string) => new Response(null, { status: 201, headers: { "x-restli-id": id } });

function fakeFetch(...responses: Response[]) {
  const fn = vi.fn();
  for (const response of responses) fn.mockResolvedValueOnce(response);
  return fn;
}

const headersOf = (init: RequestInit) => init.headers as Record<string, string>;

describe("createLinkedinPublisher", () => {
  it("returns null when credentials are absent", () => {
    expect(createLinkedinPublisher(null)).toBeNull();
  });
});

describe("linkedinCredentialsFromEnv", () => {
  it("needs an organization id", () => {
    expect(linkedinCredentialsFromEnv({ LINKEDIN_ACCESS_TOKEN: "t" })).toBeNull();
  });

  it("needs a static token or the full refresh triple", () => {
    expect(linkedinCredentialsFromEnv({ LINKEDIN_ORGANIZATION_ID: "1" })).toBeNull();
    expect(
      linkedinCredentialsFromEnv({
        LINKEDIN_ORGANIZATION_ID: "1",
        LINKEDIN_CLIENT_ID: "c",
        LINKEDIN_REFRESH_TOKEN: "r",
      }),
    ).toBeNull();
  });

  it("turns a numeric id into an organization URN and keeps a full URN as is", () => {
    expect(
      linkedinCredentialsFromEnv({ LINKEDIN_ORGANIZATION_ID: "101070829", LINKEDIN_ACCESS_TOKEN: "t" })
        ?.organizationUrn,
    ).toBe("urn:li:organization:101070829");
    expect(
      linkedinCredentialsFromEnv({ LINKEDIN_ORGANIZATION_ID: "urn:li:organization:5", LINKEDIN_ACCESS_TOKEN: "t" })
        ?.organizationUrn,
    ).toBe("urn:li:organization:5");
  });

  it("builds refresh credentials without a static token", () => {
    expect(
      linkedinCredentialsFromEnv({
        LINKEDIN_ORGANIZATION_ID: "1",
        LINKEDIN_CLIENT_ID: "c",
        LINKEDIN_CLIENT_SECRET: "s",
        LINKEDIN_REFRESH_TOKEN: "r",
      }),
    ).toEqual({
      organizationUrn: "urn:li:organization:1",
      accessToken: undefined,
      refresh: { clientId: "c", clientSecret: "s", refreshToken: "r" },
      apiVersion: undefined,
    });
  });
});

describe("buildLinkedinPublisher", () => {
  it("posts a single image as a media post, returning the id header", async () => {
    const fetchImpl = fakeFetch(...imageCalls(1), postCreated("post-1"));
    const publisher = buildLinkedinPublisher(credentials, fetchImpl);

    const result = await publisher.publish(["https://signed/a.png"], "caption text");

    expect(result).toEqual({ ok: true, postId: "post-1" });
    expect(fetchImpl).toHaveBeenCalledTimes(4);

    const [initUrl, initInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(initUrl).toContain("images?action=initializeUpload");
    expect(headersOf(initInit)["linkedin-version"]).toBe(DEFAULT_LINKEDIN_API_VERSION);
    expect(headersOf(initInit).authorization).toBe("Bearer token-1");
    expect(JSON.parse(initInit.body as string)).toEqual({
      initializeUploadRequest: { owner: credentials.organizationUrn },
    });

    const [uploadUrl, uploadInit] = fetchImpl.mock.calls[2] as [string, RequestInit];
    expect(uploadUrl).toBe("https://upload/1");
    expect(uploadInit.method).toBe("PUT");
    expect(headersOf(uploadInit)).toEqual({ authorization: "Bearer token-1" });

    const [postUrl, postInit] = fetchImpl.mock.calls[3] as [string, RequestInit];
    expect(postUrl).toContain("/posts");
    const body = JSON.parse(postInit.body as string) as { author: string; content: unknown };
    expect(body.author).toBe(credentials.organizationUrn);
    expect(body.content).toEqual({ media: { id: "urn:li:image:1" } });
  });

  it("registers every image before creating one multi-image post referencing all of them", async () => {
    const fetchImpl = fakeFetch(...imageCalls(1), ...imageCalls(2), postCreated("post-2"));
    const publisher = buildLinkedinPublisher(credentials, fetchImpl);

    const result = await publisher.publish(["https://signed/a.png", "https://signed/b.png"], "carousel caption");

    expect(result).toEqual({ ok: true, postId: "post-2" });
    const [, postInit] = fetchImpl.mock.calls[6] as [string, RequestInit];
    const body = JSON.parse(postInit.body as string) as { content: unknown };
    expect(body.content).toEqual({ multiImage: { images: [{ id: "urn:li:image:1" }, { id: "urn:li:image:2" }] } });
  });

  it("uses the configured API version", async () => {
    const fetchImpl = fakeFetch(...imageCalls(1), postCreated("post-1"));
    const publisher = buildLinkedinPublisher({ ...credentials, apiVersion: "202701" }, fetchImpl);

    await publisher.publish(["https://signed/a.png"], "caption");

    const [, initInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(headersOf(initInit)["linkedin-version"]).toBe("202701");
  });

  it("escapes the caption it posts", async () => {
    const fetchImpl = fakeFetch(...imageCalls(1), postCreated("post-1"));
    const publisher = buildLinkedinPublisher(credentials, fetchImpl);

    await publisher.publish(["https://signed/a.png"], "Ceny (Q3) #Barcelona");

    const [, postInit] = fetchImpl.mock.calls[3] as [string, RequestInit];
    expect((JSON.parse(postInit.body as string) as { commentary: string }).commentary).toBe(
      "Ceny \\(Q3\\) {hashtag|\\#|Barcelona}",
    );
  });

  it("refreshes the access token first and uses the fresh one for every call", async () => {
    const fetchImpl = fakeFetch(
      jsonResponse({ access_token: "fresh-token", expires_in: 5184000 }),
      ...imageCalls(1),
      postCreated("post-1"),
    );
    const publisher = buildLinkedinPublisher({ ...credentials, refresh }, fetchImpl);

    const result = await publisher.publish(["https://signed/a.png"], "caption");

    expect(result).toEqual({ ok: true, postId: "post-1" });
    const [tokenUrl, tokenInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(tokenUrl).toBe("https://www.linkedin.com/oauth/v2/accessToken");
    expect(Object.fromEntries(new URLSearchParams(tokenInit.body as string))).toEqual({
      grant_type: "refresh_token",
      refresh_token: "refresh-1",
      client_id: "client-1",
      client_secret: "secret-1",
    });
    for (const index of [1, 3, 4]) {
      const [, init] = fetchImpl.mock.calls[index] as [string, RequestInit];
      expect(headersOf(init).authorization).toBe("Bearer fresh-token");
    }
  });

  it("falls back to the static token when the refresh fails", async () => {
    const fetchImpl = fakeFetch(
      new Response('{"error":"invalid_grant"}', { status: 400, statusText: "Bad Request" }),
      ...imageCalls(1),
      postCreated("post-1"),
    );
    const publisher = buildLinkedinPublisher({ ...credentials, refresh }, fetchImpl);

    const result = await publisher.publish(["https://signed/a.png"], "caption");

    expect(result).toEqual({ ok: true, postId: "post-1" });
    const [, initInit] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect(headersOf(initInit).authorization).toBe("Bearer token-1");
  });

  it("fails with the refresh error when there is no static token to fall back to", async () => {
    const fetchImpl = fakeFetch(new Response('{"error":"invalid_grant"}', { status: 400, statusText: "Bad Request" }));
    const publisher = buildLinkedinPublisher({ organizationUrn: credentials.organizationUrn, refresh }, fetchImpl);

    const result = await publisher.publish(["https://signed/a.png"], "caption");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("token refresh failed");
    expect(result.error).toContain("invalid_grant");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("returns an error without throwing when given no images", async () => {
    const publisher = buildLinkedinPublisher(credentials, vi.fn());

    const result = await publisher.publish([], "caption");

    expect(result).toEqual({ ok: false, error: "no images to publish" });
  });

  it("fails without registering further images when initializeUpload fails", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("forbidden", { status: 403, statusText: "Forbidden" }));
    const publisher = buildLinkedinPublisher(credentials, fetchImpl);

    const result = await publisher.publish(["https://signed/a.png", "https://signed/b.png"], "caption");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("403");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("fails when the post response carries no x-restli-id header", async () => {
    const fetchImpl = fakeFetch(...imageCalls(1), new Response(null, { status: 201 }));
    const publisher = buildLinkedinPublisher(credentials, fetchImpl);

    const result = await publisher.publish(["https://signed/a.png"], "caption");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("x-restli-id");
  });
});

describe("escapeLinkedinCommentary", () => {
  it("backslash-escapes every reserved character", () => {
    expect(escapeLinkedinCommentary("a\\b|c{d}e@f[g]h(i)j<k>l*m_n~o")).toBe(
      "a\\\\b\\|c\\{d\\}e\\@f\\[g\\]h\\(i\\)j\\<k\\>l\\*m\\_n\\~o",
    );
  });

  it("turns hashtags, Polish letters included, into hashtag templates", () => {
    expect(escapeLinkedinCommentary("#nieruchomości i #Hiszpania!")).toBe(
      "{hashtag|\\#|nieruchomości} i {hashtag|\\#|Hiszpania}!",
    );
  });

  it("escapes a # that does not start a hashtag", () => {
    expect(escapeLinkedinCommentary("nr#5 and # alone")).toBe("nr\\#5 and \\# alone");
  });
});

describe("linkedinCommentary", () => {
  it("keeps the escaped caption within LinkedIn's limit", () => {
    const commentary = linkedinCommentary("(x) ".repeat(1000));

    expect(commentary.length).toBeLessThanOrEqual(LINKEDIN_MAX_CAPTION_LENGTH);
    expect(commentary.endsWith("…")).toBe(true);
  });

  it("leaves a short caption whole", () => {
    expect(linkedinCommentary("Krótki opis")).toBe("Krótki opis");
  });
});
