import { describe, expect, it, vi } from "vitest";

import { createGraphClient } from "@/lib/publishing/graph-api";

const jsonResponse = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, ...init });

describe("createGraphClient", () => {
  it("posts params as a form body with the access token attached", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ id: "123" }));
    const client = createGraphClient(fetchImpl, "test-token");

    const result = await client.post("me/media", { caption: "hello" });

    expect(result).toEqual({ ok: true, data: { id: "123" } });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("me/media");
    const body = new URLSearchParams(init.body as string);
    expect(body.get("caption")).toBe("hello");
    expect(body.get("access_token")).toBe("test-token");
  });

  it("attaches the access token as a query param on GET", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ status_code: "FINISHED" }));
    const client = createGraphClient(fetchImpl, "test-token");

    await client.get("container-1", { fields: "status_code" });

    const [url] = fetchImpl.mock.calls[0] as [string];
    const parsed = new URL(url);
    expect(parsed.searchParams.get("fields")).toBe("status_code");
    expect(parsed.searchParams.get("access_token")).toBe("test-token");
  });

  it("surfaces the Graph API's own error message and code on failure", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse({ error: { message: "Invalid OAuth token", code: 190 } }, { status: 401 }));
    const client = createGraphClient(fetchImpl, "bad-token");

    const result = await client.post("me/media", {});

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("Invalid OAuth token");
    expect(result.error).toContain("190");
  });

  it("falls back to the HTTP status when the body carries no Graph error shape", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response("gateway timeout", { status: 504, statusText: "Gateway Timeout" }));
    const client = createGraphClient(fetchImpl, "token");

    const result = await client.post("me/media", {});

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("504");
  });

  it("reports a network failure without throwing", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("ECONNRESET"));
    const client = createGraphClient(fetchImpl, "token");

    const result = await client.post("me/media", {});

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("ECONNRESET");
  });
});

describe("transient failures", () => {
  const failing = (body: unknown, status: number) => vi.fn().mockResolvedValue(jsonResponse(body, { status }));

  it.each([
    ["code -2 Timeout", { error: { message: "Timeout", code: -2 } }, 500, true],
    ["is_transient", { error: { message: "Please retry", code: 100, is_transient: true } }, 400, true],
    ["a bare 503", {}, 503, true],
    ["an invalid token", { error: { message: "Invalid OAuth token", code: 190 } }, 401, false],
    ["a rate limit", { error: { message: "Too many calls", code: 4 } }, 400, false],
  ])("marks %s", async (_label, body, status, transient) => {
    const result = await createGraphClient(failing(body, status), "token").get("x");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.transient).toBe(transient);
  });

  it("marks a network error as transient", async () => {
    const result = await createGraphClient(vi.fn().mockRejectedValue(new Error("ECONNRESET")), "token").get("x");

    expect(result).toEqual({ ok: false, error: "ECONNRESET", transient: true });
  });
});
