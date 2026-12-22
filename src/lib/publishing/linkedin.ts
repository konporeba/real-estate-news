// SHARED, runtime-neutral (plain fetch, no env access): posts the rendered images to the operator's
// LinkedIn Company Page through the versioned REST API of the Community Management API product.
// The worker (src/worker/publish.ts) and the app (src/lib/publishing-admin.ts) both build it, each
// from its own environment, via linkedinCredentialsFromEnv() below.
//
// LinkedIn's Images API requires registering each image (initialize upload, then PUT the image
// bytes to the returned upload URL) before it can be referenced in a post — unlike Meta's APIs,
// LinkedIn does not fetch an image URL on our behalf, so this module downloads each signed asset
// URL itself and re-uploads the bytes.
//
// Access tokens live 60 days. When LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET and
// LINKEDIN_REFRESH_TOKEN are set, every publish exchanges the refresh token for a fresh access
// token first, so nothing has to be rotated by hand until the refresh token itself expires (365
// days after it was issued; refreshing does not extend it). Nothing is persisted: the refresh
// token can be exchanged repeatedly. A static LINKEDIN_ACCESS_TOKEN is the fallback when refresh is
// not configured, or when the refresh call fails.
import { truncateForPlatform } from "@/lib/publishing/caption";
import type { Publisher, PublishAttempt } from "@/lib/publishing/types";

export interface LinkedinRefreshCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export interface LinkedinCredentials {
  organizationUrn: string;
  /** Static token; optional when `refresh` is set, where it serves as the fallback. */
  accessToken?: string;
  refresh?: LinkedinRefreshCredentials;
  /** `LinkedIn-Version` header (YYYYMM). Defaults to DEFAULT_LINKEDIN_API_VERSION. */
  apiVersion?: string;
}

const LINKEDIN_API = "https://api.linkedin.com/rest";
const LINKEDIN_TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";

/**
 * LinkedIn supports each monthly API version for about a year, then answers 426 for it. Override
 * with LINKEDIN_API_VERSION when LinkedIn reports this one as sunset, no deploy needed.
 */
export const DEFAULT_LINKEDIN_API_VERSION = "202610";

/** LinkedIn's organization-post commentary limit, counted after escaping. */
export const LINKEDIN_MAX_CAPTION_LENGTH = 3000;

/** The env keys both runtimes read. Empty strings count as unset. */
export interface LinkedinEnv {
  LINKEDIN_ORGANIZATION_ID?: string;
  LINKEDIN_ACCESS_TOKEN?: string;
  LINKEDIN_CLIENT_ID?: string;
  LINKEDIN_CLIENT_SECRET?: string;
  LINKEDIN_REFRESH_TOKEN?: string;
  LINKEDIN_API_VERSION?: string;
}

/**
 * Credentials from env, or null when LinkedIn is not set up: an organization id plus at least one
 * way to get an access token (a static token, or the full client id/secret/refresh-token triple).
 * LINKEDIN_ORGANIZATION_ID takes the numeric id ("101070829") or the full URN.
 */
export function linkedinCredentialsFromEnv(env: LinkedinEnv): LinkedinCredentials | null {
  const organizationId = nonEmpty(env.LINKEDIN_ORGANIZATION_ID);
  if (!organizationId) return null;

  const accessToken = nonEmpty(env.LINKEDIN_ACCESS_TOKEN);
  const clientId = nonEmpty(env.LINKEDIN_CLIENT_ID);
  const clientSecret = nonEmpty(env.LINKEDIN_CLIENT_SECRET);
  const refreshToken = nonEmpty(env.LINKEDIN_REFRESH_TOKEN);
  const refresh = clientId && clientSecret && refreshToken ? { clientId, clientSecret, refreshToken } : undefined;
  if (!accessToken && !refresh) return null;

  return {
    organizationUrn: organizationId.startsWith("urn:") ? organizationId : `urn:li:organization:${organizationId}`,
    accessToken,
    refresh,
    apiVersion: nonEmpty(env.LINKEDIN_API_VERSION),
  };
}

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === "" ? undefined : trimmed;
}

/**
 * Build a LinkedIn publisher. Returns null when credentials are absent — the createEmailClient /
 * createSlidesClient precedent — so the caller surfaces `not_configured` instead of a crash.
 */
export function createLinkedinPublisher(credentials: LinkedinCredentials | null): Publisher | null {
  if (!credentials) return null;
  return buildLinkedinPublisher(credentials, fetch);
}

async function errorFromResponse(response: Response): Promise<string> {
  const body = await response.text().catch(() => "");
  return `LinkedIn API error: ${String(response.status)} ${response.statusText}: ${body.slice(0, 500)}`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Characters LinkedIn's "little text" commentary format treats as markup. Unescaped, they make
// LinkedIn silently truncate the post (e.g. at the first "(") or fail it.
const RESERVED = /[\\|{}@[\]()<>#*_~]/g;
const HASHTAG = /(?<![\p{L}\p{N}_])#([\p{L}\p{N}_]+)/gu;

const escapeReserved = (text: string) => text.replace(RESERVED, (char) => `\\${char}`);

/**
 * Escape reserved characters so the caption renders verbatim, keeping hashtags clickable:
 * "#Barcelona" becomes LinkedIn's hashtag template `{hashtag|\#|Barcelona}`.
 */
export function escapeLinkedinCommentary(text: string): string {
  let result = "";
  let last = 0;
  for (const match of text.matchAll(HASHTAG)) {
    result += escapeReserved(text.slice(last, match.index));
    result += `{hashtag|\\#|${escapeReserved(match[1])}}`;
    last = match.index + match[0].length;
  }
  return result + escapeReserved(text.slice(last));
}

/** Truncate before escaping (never mid-escape), shrinking until the escaped text fits the limit. */
export function linkedinCommentary(rawCaption: string): string {
  let budget = LINKEDIN_MAX_CAPTION_LENGTH;
  for (;;) {
    const escaped = escapeLinkedinCommentary(truncateForPlatform(rawCaption, budget));
    if (escaped.length <= LINKEDIN_MAX_CAPTION_LENGTH || budget <= 1) return escaped;
    budget -= escaped.length - LINKEDIN_MAX_CAPTION_LENGTH;
  }
}

type Step<T> = { ok: true; value: T } | { ok: false; error: string };

/** Split out so the token/upload/post sequencing can be unit-tested against a fake fetch. */
export function buildLinkedinPublisher(credentials: LinkedinCredentials, fetchImpl: typeof fetch): Publisher {
  const { organizationUrn, refresh } = credentials;
  const apiVersion = credentials.apiVersion ?? DEFAULT_LINKEDIN_API_VERSION;

  async function refreshAccessToken(creds: LinkedinRefreshCredentials): Promise<Step<string>> {
    let response: Response;
    try {
      response = await fetchImpl(LINKEDIN_TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: creds.refreshToken,
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
        }).toString(),
      });
    } catch (error) {
      return { ok: false, error: `LinkedIn token refresh failed: ${messageOf(error)}` };
    }
    // LinkedIn's error body names the problem (e.g. an expired refresh token) and echoes no secret.
    if (!response.ok)
      return { ok: false, error: `LinkedIn token refresh failed: ${await errorFromResponse(response)}` };
    try {
      const json = (await response.json()) as { access_token?: string };
      if (!json.access_token) return { ok: false, error: "LinkedIn token refresh returned no access_token" };
      return { ok: true, value: json.access_token };
    } catch (error) {
      return { ok: false, error: `LinkedIn token refresh response was not JSON: ${messageOf(error)}` };
    }
  }

  /** A fresh token when refresh is configured; the static token if refresh is absent or fails. */
  async function resolveAccessToken(): Promise<Step<string>> {
    if (!refresh) {
      return credentials.accessToken
        ? { ok: true, value: credentials.accessToken }
        : { ok: false, error: "no LinkedIn access token configured" };
    }
    const refreshed = await refreshAccessToken(refresh);
    if (refreshed.ok || !credentials.accessToken) return refreshed;
    // The static token may still be valid; if not, the API call's own 401 is what surfaces.
    return { ok: true, value: credentials.accessToken };
  }

  function apiHeaders(accessToken: string): HeadersInit {
    return {
      authorization: `Bearer ${accessToken}`,
      "linkedin-version": apiVersion,
      "x-restli-protocol-version": "2.0.0",
      "content-type": "application/json",
    };
  }

  async function registerImage(accessToken: string, imageUrl: string): Promise<Step<string>> {
    let initResponse: Response;
    try {
      initResponse = await fetchImpl(`${LINKEDIN_API}/images?action=initializeUpload`, {
        method: "POST",
        headers: apiHeaders(accessToken),
        body: JSON.stringify({ initializeUploadRequest: { owner: organizationUrn } }),
      });
    } catch (error) {
      return { ok: false, error: messageOf(error) };
    }
    if (!initResponse.ok) return { ok: false, error: await errorFromResponse(initResponse) };

    let uploadUrl: string;
    let imageUrn: string;
    try {
      const json = (await initResponse.json()) as { value?: { uploadUrl?: string; image?: string } };
      if (!json.value?.uploadUrl || !json.value.image) {
        return { ok: false, error: "initializeUpload response carried no uploadUrl/image" };
      }
      uploadUrl = json.value.uploadUrl;
      imageUrn = json.value.image;
    } catch (error) {
      return { ok: false, error: `initializeUpload response was not JSON: ${String(error)}` };
    }

    let imageBytes: Response;
    try {
      imageBytes = await fetchImpl(imageUrl);
    } catch (error) {
      return { ok: false, error: `failed to fetch source image: ${messageOf(error)}` };
    }
    if (!imageBytes.ok) {
      return {
        ok: false,
        error: `failed to fetch source image: ${String(imageBytes.status)} ${imageBytes.statusText}`,
      };
    }

    // LinkedIn's documented upload sends the bearer token (and only that) to the upload URL.
    let putResponse: Response;
    try {
      putResponse = await fetchImpl(uploadUrl, {
        method: "PUT",
        headers: { authorization: `Bearer ${accessToken}` },
        body: await imageBytes.arrayBuffer(),
      });
    } catch (error) {
      return { ok: false, error: `image upload failed: ${messageOf(error)}` };
    }
    if (!putResponse.ok) {
      return { ok: false, error: `image upload failed: ${String(putResponse.status)} ${putResponse.statusText}` };
    }

    return { ok: true, value: imageUrn };
  }

  return {
    async publish(images, rawCaption): Promise<PublishAttempt> {
      if (images.length === 0) return { ok: false, error: "no images to publish" };

      const token = await resolveAccessToken();
      if (!token.ok) return token;
      const accessToken = token.value;

      const urns: string[] = [];
      for (const image of images) {
        const registered = await registerImage(accessToken, image);
        if (!registered.ok) return registered;
        urns.push(registered.value);
      }

      // A multiImage post must hold 2–20 images, so a single image goes as a plain media post.
      const content =
        urns.length === 1 ? { media: { id: urns[0] } } : { multiImage: { images: urns.map((id) => ({ id })) } };

      let postResponse: Response;
      try {
        postResponse = await fetchImpl(`${LINKEDIN_API}/posts`, {
          method: "POST",
          headers: apiHeaders(accessToken),
          body: JSON.stringify({
            author: organizationUrn,
            commentary: linkedinCommentary(rawCaption),
            visibility: "PUBLIC",
            distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
            content,
            lifecycleState: "PUBLISHED",
            isReshareDisabledByAuthor: false,
          }),
        });
      } catch (error) {
        return { ok: false, error: messageOf(error) };
      }
      if (!postResponse.ok) return { ok: false, error: await errorFromResponse(postResponse) };

      const postId = postResponse.headers.get("x-restli-id");
      if (!postId) return { ok: false, error: "post created but response carried no x-restli-id header" };
      return { ok: true, postId };
    },
  };
}
