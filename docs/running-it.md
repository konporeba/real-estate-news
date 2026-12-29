# Running it

[← Back to the README](../README.md)

## Setting up

```bash
npm install
cp .env.example .env
```

`.env.example` explains every value and where to find it. Fill in only what you need:

| To do this                | Set                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------- |
| Open the dashboard        | `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PIN_HASH`, `PIN_PEPPER`, `SESSION_SECRET` |
| Rank, translate and write | `ANTHROPIC_API_KEY`                                                                                     |
| Make slides               | `GOOGLE_SA_EMAIL`, `GOOGLE_SA_PRIVATE_KEY_B64`, `SLIDES_DECK_CAROUSEL`                                  |
| Send emails               | `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `OPERATOR_EMAIL`                                                    |
| Post for real             | `PUBLISHING_ENABLED=true`, and the keys of each platform                                                |

The service role key bypasses all access rules, so keep it on the server. For local work on the dashboard, its secrets go in `.dev.vars`.

**Database:** apply the files in `supabase/migrations/` to your Supabase project, in order.

**PIN:** make the value for `PIN_HASH` with:

```bash
npm run hash-pin -- <pin> <pepper>
```

## A week by hand

Each step picks up where the last one stopped:

| Step                  | Command            |
| --------------------- | ------------------ |
| 1. Collect the news   | `npm run collect`  |
| 2. Rank and translate | `npm run rank`     |
| 3. Pick stories       | On the dashboard   |
| 4. Write the copy     | `npm run generate` |
| 5. Make the slides    | `npm run visuals`  |
| 6. Approve            | On the dashboard   |
| 7. Publish            | `npm run publish`  |

To name a week, add `-- --week=YYYY-MM-DD` to `collect`, or `-- --digest=<uuid>` to the others.

> [!IMPORTANT]
> Do not leave out the `--` in the middle. Without it, npm keeps the flag to itself and the step runs on a different week.

`npm run worker:watch` carries a week through the steps between your decisions, until you stop it.

## Running it every week

`npm run scheduled-run` checks what is due and does only that, so it can be called as often as you like. The [timer guide](../deploy/systemd/README.md) sets it up on a Linux machine such as a Raspberry Pi.

| Job                                | When (Warsaw time) |
| ---------------------------------- | ------------------ |
| Collect and rank                   | Sunday, 17:00      |
| Remind about waiting decisions     | Monday, 9:00       |
| Warn before a LinkedIn key expires | Monday, 9:00       |
| Publish                            | Tuesday, 17:00     |
| Carry on with weeks in progress    | Every run          |

The dashboard is deployed to Cloudflare with `npm run build` and `npx wrangler deploy`.

## Going live

Set `PUBLISHING_ENABLED=true` **both** on the Cloudflare Worker and on the machine that runs the pipeline. Delete the weeks "published" in test mode first.

## Other commands

| Command                          | What it does                                                    |
| -------------------------------- | --------------------------------------------------------------- |
| `npm run dev`                    | Starts the dashboard                                            |
| `npm test`                       | Runs the tests; those that need real services are skipped       |
| `npm run lint`, `npm run format` | Checks and tidies the code                                      |
| `npm run visuals:validate`       | Checks the slide templates                                      |
| `npm run visuals:preview`        | Fills the carousel with sample stories, to see a changed design |
| `npm run remind`                 | Sends the Monday reminder now                                   |
| `npm run linkedin:check-token`   | Checks when the LinkedIn key expires                            |

Tests with real services, and every option of each command, are described in [CLAUDE.md](../CLAUDE.md).
