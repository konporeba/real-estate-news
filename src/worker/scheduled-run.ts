// WORKER-SIDE ENTRYPOINT. `npm run scheduled-run` — invoked at any frequency (systemd
// timer, cron, or by hand); the due-check inside decides whether any work actually
// happens, so the invoker's own timing precision doesn't matter. Ties the scheduler core
// (src/lib/scheduler/) together with the real pipeline actions: today, the "collection"
// job runs collect.ts's main() and, only on success, rank.ts's main() next; the
// "approval-reminder" job (S-07/FR-021) emails the operator when a digest is stuck at
// either human gate; the "publish" job posts on Tuesday; and the every-tick "advance" job
// (advance.ts) carries weeks the operator set moving through the stages that follow.
//
// Runs in plain Node, never in the Astro/workerd runtime. Nothing here may import
// astro:env/server or src/lib/supabase-admin; eslint.config.js enforces both directions
// of that boundary.
import { pathToFileURL } from "node:url";

import { sendHeartbeat } from "@/lib/heartbeat/send";
import { SCHEDULED_JOBS, type ScheduledJobDefinition } from "@/lib/scheduler/registry";
import { isJobDue } from "@/lib/scheduler/schedule";
import { DEFAULT_STALE_AFTER_MS, getJobState, releaseJob, tryAcquireJob } from "@/lib/scheduler/store";
import { createServiceClient, type ServiceClient } from "@/lib/supabase-service";
import { runAdvance } from "@/worker/advance";
import { main as runCollect } from "@/worker/collect";
import { loadWorkerEnv } from "@/worker/env";
import { main as runPublish, PublishRefused } from "@/worker/publish";
import { main as runRank } from "@/worker/rank";
import { main as runLinkedinTokenCheck } from "@/worker/linkedin-token-check";
import { main as runRemind } from "@/worker/remind";
import type { ScheduledJobRow } from "@/types";

/** What a job's action reports back to the orchestrator. */
export interface JobOutcome {
  ok: boolean;
  error?: string;
}

export type JobAction = () => Promise<JobOutcome>;

async function runCollectionJob(): Promise<JobOutcome> {
  const collectExit = await runCollect();
  if (collectExit !== 0) return { ok: false, error: `collect exited ${collectExit}` };

  const rankExit = await runRank();
  if (rankExit !== 0) return { ok: false, error: `rank exited ${rankExit}` };

  return { ok: true };
}

/**
 * S-07/FR-021: email the operator when a digest is stuck at either human gate. Thin wrapper
 * around remind.ts's own main(), mirroring runCollectionJob's wrap of collect.ts/rank.ts --
 * the entrypoint owns the logic, this maps its exit code onto the JobOutcome contract.
 */
async function runApprovalReminderJob(): Promise<JobOutcome> {
  const exit = await runRemind();
  if (exit !== 0) return { ok: false, error: `remind exited ${exit}` };
  return { ok: true };
}

/** Monday: warn before a LinkedIn token expires (linkedin-token-check.ts), mapped the same way. */
async function runLinkedinTokenExpiryJob(): Promise<JobOutcome> {
  const exit = await runLinkedinTokenCheck();
  if (exit !== 0) return { ok: false, error: `linkedin-token-check exited ${exit}` };
  return { ok: true };
}

/**
 * S-08/FR-022: the automatic Tuesday publish. Thin wrapper around publish.ts's own main(),
 * mirroring runApprovalReminderJob's wrap of remind.ts -- with one difference: publish.ts's
 * main() THROWS PublishRefused when nothing is eligible (no --digest is ever passed here, so the
 * only possible refusal is "nothing approved/skipped has a platform pending"), rather than
 * returning 0 the way remind.ts's "nothing outstanding" does. Most weeks, once the week's digest
 * has published, there is nothing left pending until the next one -- that is expected, not a
 * failure, so it is treated the same as remind.ts's own not_configured / nothing-outstanding
 * convention: `ok: true`, not a `last_error` on the job.
 */
async function runPublishScheduledJob(): Promise<JobOutcome> {
  try {
    const exit = await runPublish();
    if (exit !== 0) return { ok: false, error: `publish exited ${exit}` };
    return { ok: true };
  } catch (error: unknown) {
    if (error instanceof PublishRefused) return { ok: true };
    throw error;
  }
}

/**
 * Every tick: carry weeks the operator set moving through the stages that follow (advance.ts).
 * Unlike the weekly jobs, the stages here are targeted at one digest each, so a failure is
 * recorded on that week (`failed`, with Retry on the dashboard) as well as on the job.
 */
async function runAdvanceJob(): Promise<JobOutcome> {
  const env = loadWorkerEnv();
  return runAdvance(createServiceClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY));
}

/**
 * Maps a job's registry name to the action that runs it for real. Exported so a drift guard can
 * assert every SCHEDULED_JOBS entry has a matching action, the same "make the SQL and TS agree"
 * precedent F-01's transition-guard test sets for the digest state machine.
 */
export const JOB_ACTIONS: Record<string, JobAction> = {
  collection: runCollectionJob,
  "approval-reminder": runApprovalReminderJob,
  "linkedin-token-expiry": runLinkedinTokenExpiryJob,
  publish: runPublishScheduledJob,
  advance: runAdvanceJob,
};

/** A freshly-claimed row always carries a `started_at`; narrows it without a non-null assertion. */
function requireStartedAt(row: ScheduledJobRow): string {
  if (row.started_at === null) {
    throw new Error(`claimed job "${row.name}" has no started_at — this should be unreachable`);
  }
  return row.started_at;
}

/**
 * Check every registered job for due-ness, claim and run whichever are due, and record
 * each outcome. Exported separately from `main()` so tests can drive it with fake actions
 * instead of the real (network- and LLM-spending) collect/rank chain.
 */
export async function runScheduledJobs(
  client: ServiceClient,
  jobs: readonly ScheduledJobDefinition[],
  actions: Record<string, JobAction>,
  now: Date,
  staleAfterMs: number = DEFAULT_STALE_AFTER_MS,
): Promise<boolean> {
  let allOk = true;

  for (const job of jobs) {
    const stateResult = await getJobState(client, job.name);
    if (!stateResult.ok) {
      console.error(`[scheduled-run] ${job.name}: failed to read job state: ${stateResult.message}`);
      allOk = false;
      continue;
    }

    const lastFiredAt = stateResult.data?.last_fired_at ? new Date(stateResult.data.last_fired_at) : null;
    if (!isJobDue(job.schedule, lastFiredAt, now)) {
      console.log(`[scheduled-run] ${job.name}: not due`);
      continue;
    }

    const claim = await tryAcquireJob(client, job.name, now, staleAfterMs);
    if (!claim.ok) {
      console.log(`[scheduled-run] ${job.name}: due, but ${claim.reason} — skipping this cycle`);
      continue;
    }

    console.log(`[scheduled-run] ${job.name}: due, claimed — running`);
    // A thrown error (collect.ts/rank.ts's main() throws CollectRefused/RankRefused or a
    // plain Error via unwrap() — normally caught by their own CLI entrypoint guard) must
    // still release the claim and record the failure. Left uncaught, it would skip
    // releaseJob entirely, leaving the job stuck as "running" with no last_error until
    // the stale-lock timeout silently reclaims it and the original cause is lost. A real
    // try/catch (not `.catch()` chaining) is required to also cover a JobAction that
    // throws synchronously rather than returning a rejected promise — `.catch()` only
    // attaches to a promise that was actually returned.
    let outcome: JobOutcome;
    try {
      outcome = await actions[job.name]();
    } catch (error: unknown) {
      outcome = { ok: false, error: String(error) };
    }

    const released = await releaseJob(client, job.name, requireStartedAt(claim.data), {
      completedAt: new Date(),
      error: outcome.ok ? null : (outcome.error ?? "job action failed"),
    });
    if (!released.ok) {
      console.error(`[scheduled-run] ${job.name}: failed to release claim: ${released.message}`);
    }

    if (outcome.ok) {
      console.log(`[scheduled-run] ${job.name}: succeeded`);
    } else {
      console.error(`[scheduled-run] ${job.name}: failed: ${outcome.error ?? "unknown error"}`);
      allOk = false;
    }
  }

  return allOk;
}

/**
 * S-10/FR-028: ping the external dead-man's-switch once per tick, after job execution, regardless
 * of whether any job was due. Never throws and never returns a value the caller branches on — a
 * heartbeat delivery problem must not change scheduled-run's own exit code, which reflects only
 * the real job outcomes; the monitor's own grace-period alert is what catches a heartbeat that
 * stops arriving.
 */
export async function reportHeartbeat(
  fetchImpl: typeof fetch,
  pingUrl: string | undefined,
  ok: boolean,
): Promise<void> {
  const result = await sendHeartbeat(fetchImpl, pingUrl, { ok });
  if (result.ok) {
    console.log("[scheduled-run] heartbeat: sent");
    return;
  }
  if (result.reason === "not_configured") {
    console.log("[scheduled-run] heartbeat: not sent (HEARTBEAT_PING_URL not configured)");
    return;
  }
  console.error(`[scheduled-run] heartbeat: ${result.reason}: ${result.message}`);
}

export async function main(now: Date = new Date()): Promise<number> {
  const env = loadWorkerEnv();
  const client = createServiceClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  const ok = await runScheduledJobs(client, SCHEDULED_JOBS, JOB_ACTIONS, now);
  await reportHeartbeat(fetch, env.HEARTBEAT_PING_URL, ok);
  return ok ? 0 : 1;
}

// Only run when executed directly, so the tests can import the helpers above.
// pathToFileURL rather than string concatenation: Windows paths (X:\...) do not form a
// valid file:// URL by prefixing, and this project is developed on Windows.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      console.error(error);
      process.exit(1);
    });
}
