import { describe, expect, it, vi } from "vitest";

import { expiryRecipients, main } from "@/worker/linkedin-token-check";
import type { WorkerEnv } from "@/worker/env";

const baseEnv = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "key",
  ANTHROPIC_API_KEY: "key",
  LINKEDIN_ORGANIZATION_ID: "1",
  LINKEDIN_CLIENT_ID: "c",
  LINKEDIN_CLIENT_SECRET: "s",
  LINKEDIN_REFRESH_TOKEN: "r",
  LINKEDIN_REFRESH_TOKEN_EXPIRY: "2027-12-21",
} as WorkerEnv;

describe("expiryRecipients", () => {
  it("splits the notify list and falls back to the operator", () => {
    expect(expiryRecipients({ LINKEDIN_EXPIRY_NOTIFY_EMAIL: "a@x.pl, b@x.pl", OPERATOR_EMAIL: "o@x.pl" })).toEqual([
      "a@x.pl",
      "b@x.pl",
    ]);
    expect(expiryRecipients({ OPERATOR_EMAIL: "o@x.pl" })).toEqual(["o@x.pl"]);
    expect(expiryRecipients({})).toEqual([]);
  });
});

describe("main", () => {
  it("sends nothing and exits 0 when no token is near expiry", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(await main(new Date("2027-06-01T08:00:00Z"), baseEnv)).toBe(0);
    expect(log.mock.calls.flat().join(" ")).toContain("no notice sent");
    log.mockRestore();
  });

  it("exits 0 without sending when a token is near expiry but email is not configured", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(await main(new Date("2027-12-10T08:00:00Z"), baseEnv)).toBe(0);
    expect(log.mock.calls.flat().join(" ")).toContain("email is not configured");
    log.mockRestore();
  });
});
