// WORKER-SIDE. The LinkedIn token-expiry notice: tells the recipient which LinkedIn credential is
// about to expire (or has), and what to do about it. A pure function, like reminder.ts, so the
// wording is testable without a transport.
import { escapeHtml } from "@/lib/email/layout";
import type { EmailRequest } from "@/lib/email/send";
import type { LinkedinTokenExpiry } from "@/lib/publishing/token-expiry";

const TOKEN_GENERATOR_URL = "https://www.linkedin.com/developers/tools/oauth/token-generator";

function whenText(expiry: LinkedinTokenExpiry): string {
  if (expiry.daysLeft < 0) {
    const ago = -expiry.daysLeft;
    return `expired on ${expiry.expiresOn} (${String(ago)} day${ago === 1 ? "" : "s"} ago)`;
  }
  if (expiry.daysLeft === 0) return `expires today (${expiry.expiresOn})`;
  return `expires on ${expiry.expiresOn} — in ${String(expiry.daysLeft)} day${expiry.daysLeft === 1 ? "" : "s"}`;
}

export function buildLinkedinExpiryEmail(expiry: LinkedinTokenExpiry): EmailRequest {
  const expired = expiry.daysLeft < 0;
  const tokenName = expiry.token === "refresh_token" ? "refresh token" : "access token";
  const when = whenText(expiry);
  const consequence = expired
    ? "Posts to the LinkedIn Company Page are failing until it is renewed. Instagram and Facebook are not affected."
    : "When it expires, posts to the LinkedIn Company Page will fail. Instagram and Facebook are not affected.";

  const steps = [
    `Open the LinkedIn token generator (${TOKEN_GENERATOR_URL}) while signed in as an admin of the Company Page.`,
    "Choose the app that has the Community Management API, select the same scopes as before (including w_organization_social), and generate a new token.",
    "Copy the new access token and refresh token, with the expiry date of each.",
    "Send them securely to whoever maintains Real Estate News, who updates them on the Raspberry Pi and on Cloudflare (LINKEDIN_ACCESS_TOKEN, LINKEDIN_REFRESH_TOKEN, LINKEDIN_TOKEN_EXPIRY, LINKEDIN_REFRESH_TOKEN_EXPIRY).",
  ];

  const paragraph = (text: string) => `<p style="margin: 0 0 12px 0;">${escapeHtml(text)}</p>`;
  const bodyHtml = [
    paragraph(`The LinkedIn ${tokenName} used to post to the Company Page ${when}.`),
    paragraph(consequence),
    paragraph("To renew it:"),
    `<ol style="margin: 0 0 12px 20px; padding: 0;">${steps
      .map((step) => `<li style="margin: 0 0 6px 0;">${escapeHtml(step)}</li>`)
      .join("")}</ol>`,
    paragraph("This notice repeats every Monday until the new expiry date is set."),
  ].join("");

  const bodyText = [
    `The LinkedIn ${tokenName} used to post to the Company Page ${when}.`,
    consequence,
    "To renew it:",
    ...steps.map((step, index) => `${String(index + 1)}. ${step}`),
    "This notice repeats every Monday until the new expiry date is set.",
  ].join("\n\n");

  return {
    subject: expired ? `LinkedIn ${tokenName} has expired` : `LinkedIn ${tokenName} ${when}`,
    content: {
      heading: expired ? "LinkedIn posting has stopped" : "LinkedIn access needs renewing",
      subheading: expired
        ? `The LinkedIn ${tokenName} has expired.`
        : `The LinkedIn ${tokenName} expires in ${String(expiry.daysLeft)} day${expiry.daysLeft === 1 ? "" : "s"}.`,
      bodyHtml,
      bodyText,
      cta: { text: "Open the LinkedIn token generator", url: TOKEN_GENERATOR_URL },
    },
  };
}
