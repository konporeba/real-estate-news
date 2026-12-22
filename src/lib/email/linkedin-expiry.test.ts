import { describe, expect, it } from "vitest";

import { buildLinkedinExpiryEmail } from "@/lib/email/linkedin-expiry";

describe("buildLinkedinExpiryEmail", () => {
  it("names the token, the date and the days left before expiry", () => {
    const email = buildLinkedinExpiryEmail({ token: "refresh_token", expiresOn: "2027-12-21", daysLeft: 14 });

    expect(email.subject).toBe("LinkedIn refresh token expires on 2027-12-21 — in 14 days");
    expect(email.content.subheading).toBe("The LinkedIn refresh token expires in 14 days.");
    expect(email.content.bodyText).toContain("token generator");
    expect(email.content.cta?.url).toContain("linkedin.com/developers/tools/oauth");
  });

  it("says posting has stopped once expired", () => {
    const email = buildLinkedinExpiryEmail({ token: "access_token", expiresOn: "2027-02-19", daysLeft: -1 });

    expect(email.subject).toBe("LinkedIn access token has expired");
    expect(email.content.heading).toBe("LinkedIn posting has stopped");
    expect(email.content.bodyText).toContain("expired on 2027-02-19 (1 day ago)");
  });

  it("handles the day itself", () => {
    const email = buildLinkedinExpiryEmail({ token: "access_token", expiresOn: "2027-02-19", daysLeft: 0 });

    expect(email.content.bodyText).toContain("expires today (2027-02-19)");
  });
});
