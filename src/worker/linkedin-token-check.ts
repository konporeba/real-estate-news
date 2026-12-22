// WORKER-SIDE ENTRYPOINT. `npm run linkedin:check-token` — run the LinkedIn token-expiry check
// once, on demand. src/worker/scheduled-run.ts's "linkedin-token-expiry" job calls this main()
// every Monday, the same way its "approval-reminder" job calls remind.ts's.
//
// Emails LINKEDIN_EXPIRY_NOTIFY_EMAIL (comma-separated; defaults to OPERATOR_EMAIL) when the
// LinkedIn credential that needs a human to renew it expires within 30 days or already has — see
// src/lib/publishing/token-expiry.ts for which date that is. Sends nothing and exits 0 otherwise.
//
// Runs in plain Node, never in the Astro/workerd runtime.
import { pathToFileURL } from "node:url";

import { createEmailClient } from "@/lib/email/client";
import { buildLinkedinExpiryEmail } from "@/lib/email/linkedin-expiry";
import { sendEmail } from "@/lib/email/send";
import { linkedinCredentialsFromEnv } from "@/lib/publishing/linkedin";
import { linkedinTokenNeedingRenewal, todayIn } from "@/lib/publishing/token-expiry";
import { loadWorkerEnv, type WorkerEnv } from "@/worker/env";

/** The scheduler's zone, so "today" matches the Monday the job fires on. */
const TIME_ZONE = "Europe/Warsaw";

export function expiryRecipients(env: Pick<WorkerEnv, "LINKEDIN_EXPIRY_NOTIFY_EMAIL" | "OPERATOR_EMAIL">): string[] {
  const list = env.LINKEDIN_EXPIRY_NOTIFY_EMAIL ?? env.OPERATOR_EMAIL ?? "";
  return list
    .split(",")
    .map((address) => address.trim())
    .filter((address) => address !== "");
}

export async function main(now: Date = new Date(), env: WorkerEnv = loadWorkerEnv()): Promise<number> {
  const credentials = linkedinCredentialsFromEnv(env);
  const expiry = linkedinTokenNeedingRenewal(
    {
      configured: credentials !== null,
      refreshConfigured: credentials?.refresh !== undefined,
      accessTokenExpiry: env.LINKEDIN_TOKEN_EXPIRY,
      refreshTokenExpiry: env.LINKEDIN_REFRESH_TOKEN_EXPIRY,
    },
    todayIn(TIME_ZONE, now),
  );

  if (!expiry) {
    console.log("LinkedIn token: not expiring within 30 days (or no expiry date set) -- no notice sent");
    return 0;
  }
  console.log(`LinkedIn ${expiry.token} expires ${expiry.expiresOn} (${String(expiry.daysLeft)} days left)`);

  const transport = createEmailClient(
    env.GMAIL_USER && env.GMAIL_APP_PASSWORD ? { user: env.GMAIL_USER, appPassword: env.GMAIL_APP_PASSWORD } : null,
  );
  const recipients = expiryRecipients(env);
  if (!transport || recipients.length === 0) {
    console.log("notice not sent: email is not configured (GMAIL_USER/GMAIL_APP_PASSWORD and a recipient)");
    return 0;
  }

  const request = buildLinkedinExpiryEmail(expiry);
  let failed = false;
  for (const to of recipients) {
    const result = await sendEmail(transport, to, request);
    if (result.ok) {
      console.log(`notice sent to ${to}`);
    } else {
      console.error(`notice to ${to} failed: ${result.reason}: ${result.message}`);
      failed = true;
    }
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      console.error(error);
      process.exit(1);
    });
}
