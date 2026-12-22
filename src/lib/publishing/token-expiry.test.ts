import { describe, expect, it } from "vitest";

import { daysBetween, linkedinTokenNeedingRenewal, todayIn } from "@/lib/publishing/token-expiry";

const refreshSetup = {
  configured: true,
  refreshConfigured: true,
  accessTokenExpiry: "2027-02-19",
  refreshTokenExpiry: "2027-12-21",
};

describe("daysBetween", () => {
  it("counts whole days, across a DST change", () => {
    expect(daysBetween("2027-03-01", "2027-04-01")).toBe(31);
    expect(daysBetween("2027-12-21", "2027-12-21")).toBe(0);
    expect(daysBetween("2027-12-22", "2027-12-21")).toBe(-1);
  });
});

describe("todayIn", () => {
  it("uses the given zone's calendar date", () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Warsaw.
    expect(todayIn("Europe/Warsaw", new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});

describe("linkedinTokenNeedingRenewal", () => {
  it("watches the refresh token when refresh is configured, ignoring the self-renewing access token", () => {
    expect(linkedinTokenNeedingRenewal(refreshSetup, "2027-02-10")).toBeNull();
    expect(linkedinTokenNeedingRenewal(refreshSetup, "2027-11-21")).toEqual({
      token: "refresh_token",
      expiresOn: "2027-12-21",
      daysLeft: 30,
    });
  });

  it("watches the access token when there is no refresh", () => {
    expect(linkedinTokenNeedingRenewal({ ...refreshSetup, refreshConfigured: false }, "2027-02-12")).toEqual({
      token: "access_token",
      expiresOn: "2027-02-19",
      daysLeft: 7,
    });
  });

  it("does not warn more than 30 days ahead", () => {
    expect(linkedinTokenNeedingRenewal(refreshSetup, "2027-11-20")).toBeNull();
  });

  it("keeps warning after expiry", () => {
    expect(linkedinTokenNeedingRenewal(refreshSetup, "2027-12-25")?.daysLeft).toBe(-4);
  });

  it("is silent when LinkedIn is not configured or the date is not set", () => {
    expect(linkedinTokenNeedingRenewal({ ...refreshSetup, configured: false }, "2027-12-20")).toBeNull();
    expect(linkedinTokenNeedingRenewal({ configured: true, refreshConfigured: true }, "2027-12-20")).toBeNull();
  });
});
