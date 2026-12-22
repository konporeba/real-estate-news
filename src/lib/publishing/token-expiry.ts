// SHARED, pure: decides whether the LinkedIn credentials are close enough to expiring that someone
// must renew them. No env access, no clock — the caller passes both — so it is testable as is.
//
// Which date matters depends on how the token is obtained (see linkedin.ts): with refresh
// configured the 60-day access token renews itself on every publish, so only the refresh token's
// own expiry (365 days, never extended) needs a human; without refresh, the static access token's
// expiry does. LinkedIn's API does not report either date, so they come from env, copied from the
// LinkedIn developer portal when the tokens are generated.

/** Start warning this many days before the token expires. */
export const LINKEDIN_EXPIRY_WARNING_DAYS = 30;

export type LinkedinTokenKind = "access_token" | "refresh_token";

export interface LinkedinTokenExpiry {
  token: LinkedinTokenKind;
  /** YYYY-MM-DD, as configured. */
  expiresOn: string;
  /** Whole days from `today` to `expiresOn`; 0 on the day itself, negative once expired. */
  daysLeft: number;
}

export interface LinkedinExpiryInput {
  /** True when LinkedIn is configured at all (linkedinCredentialsFromEnv returned credentials). */
  configured: boolean;
  /** True when the client id/secret/refresh-token triple is set. */
  refreshConfigured: boolean;
  accessTokenExpiry?: string;
  refreshTokenExpiry?: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Days between two YYYY-MM-DD dates, computed on UTC midnights so DST cannot skew it. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY);
}

/** Today's calendar date (YYYY-MM-DD) in the operator's time zone. */
export function todayIn(timeZone: string, now: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * The token someone must renew, or null when nothing is due: LinkedIn not configured, the
 * relevant expiry date not set, or more than `warningDays` away.
 */
export function linkedinTokenNeedingRenewal(
  input: LinkedinExpiryInput,
  today: string,
  warningDays: number = LINKEDIN_EXPIRY_WARNING_DAYS,
): LinkedinTokenExpiry | null {
  if (!input.configured) return null;

  const token: LinkedinTokenKind = input.refreshConfigured ? "refresh_token" : "access_token";
  const expiresOn = input.refreshConfigured ? input.refreshTokenExpiry : input.accessTokenExpiry;
  if (!expiresOn) return null;

  const daysLeft = daysBetween(today, expiresOn);
  return daysLeft <= warningDays ? { token, expiresOn, daysLeft } : null;
}
