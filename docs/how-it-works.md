# How it works

[← Back to the README](../README.md)

**The steps:** [Collect](#1-collect) · [Rank](#2-rank) · [Pick](#3-pick) · [Write](#4-write) · [Design](#5-design) · [Approve](#6-approve) · [Publish](#7-publish)

**Around them:** [Learning](#it-learns-from-your-picks) · [Running unattended](#running-unattended) · [Two runtimes](#two-runtimes)

## 1. Collect

Every Sunday at 17:00, the worker reads the property sections of Spanish news sites: Expansión, El País, Idealista and Fotocasa.

- **A blocked source does not stop the week.** The others carry on.
- **A thin week gets help.** With fewer than 20 articles, a fallback source is added.
- **The list is code.** It is in `src/lib/collection/sources.ts`, with a note on when each feed was checked.

## 2. Rank

First, articles about the same story are grouped. Coverage by several outlets counts as a sign that it matters.

Then Claude scores each story in two steps:

1. **Is it about property?** Prices, rents, mortgages, construction, investment, housing law. If not, it is dropped.
2. **Where do its effects land?** Not where it was published.

| Tier      | Score     | Example                                                                 |
| --------- | --------- | ----------------------------------------------------------------------- |
| Catalonia | 75 to 100 | Catalan housing law, rents in Barcelona                                 |
| Spain     | 50 to 74  | Euribor, national house prices, a housing decree                        |
| Global    | 25 to 49  | An ECB decision that moves Spanish mortgages                            |
| Dropped   | 0 to 24   | A single development in Galicia, or anything that is not about property |

The scores do not overlap, so geography always decides first. The 15 best stories make the shortlist, and their titles and summaries are translated into Polish.

**Changing the rules.** A set of 16 real, hand-labelled stories is kept out of the instructions. Any change to the rules has to put all of them in the right tier:

```bash
RANKING_EVAL=1 npm test
```

## 3. Pick

An email says that the shortlist is ready. On the dashboard, each story shows:

- the Polish title and summary, with the Spanish original below
- its tier, score and number of sources
- one line on why it ranked where it did

You pick 2 to 4 stories and the platforms. The post is a carousel.

## 4. Write

For each pick, the worker reads the source article and Claude adapts it into Polish.

Then comes the check of the figures. Prices, percentages and other amounts in the copy have to be in the source, and the figures in the headline and lead have to survive. It compares values rather than spelling, so `1.234,56 €` and `1 234,56 €` match, while 1,234 turned into 1,243 does not.

A story that fails gets one more try. If it fails again it is left out, and the approval page lists it as "Not included". The post still goes ahead with at least two stories.

## 5. Design

The slides come from the operator's own template in Google Slides. For each story, the worker copies a slide, fills it, saves it as an image and deletes the copy.

- The carousel has a cover, then one photo slide for each story.
- Photos fit the subject (Barcelona, Spain, or finance and law) and rotate from week to week.
- The design can change at any time without a deploy. The [template spec](../context/foundation/slides-template-spec.md) says what a template needs.

## 6. Approve

The approval page shows the finished slides, the copy, the checked figures and the source of each story. You can edit the text, approve the post, or send it back for a rewrite.

If a week is still waiting on Monday at 9:00, a reminder comes by email. Nothing is posted without approval.

## 7. Publish

Approved posts go out on Tuesday at 17:00, or at once with "Publish now". Each platform is handled on its own: if one fails, the others still go out, and the dashboard shows how each went.

Until `PUBLISHING_ENABLED=true` is set, this step is only simulated, and a banner on the dashboard says so.

## It learns from your picks

Earlier picks and passes are shown to Claude as examples when it ranks a new week. They refine its judgment within the rules and never replace them. `RANKING_FEWSHOT_ENABLED=0` switches this off.

## Running unattended

- **A spending limit.** Each week has a hard ceiling for AI, 5 US dollars by default. A run that reaches it stops.
- **The right time, all year.** Jobs follow the clock in Warsaw, also when it changes for summer and winter.
- **Catching up.** A run missed while the machine was off happens once when it is back, however long that took.
- **No silent failures.** A step that fails marks the week "Needs attention", with the reason. A failed week can be retried, closed or deleted from the dashboard.
- **A heartbeat.** Each run can ping an outside monitor, which raises the alarm when the pings stop.
- **A locked door.** The dashboard opens with a PIN. Five wrong tries lock it for 15 minutes.

## Two runtimes

The dashboard runs on Cloudflare Workers, and the pipeline in plain Node. They share the database, not their code: an import across that line breaks a build, so ESLint refuses it. The full rules are in [CLAUDE.md](../CLAUDE.md).

| Where                                                                       | What                                          |
| --------------------------------------------------------------------------- | --------------------------------------------- |
| `src/pages/`, `src/components/`, `src/layouts/`                             | The dashboard                                 |
| `src/worker/`                                                               | The entry point of each pipeline step         |
| `src/lib/collection/`, `ranking/`, `generation/`, `visuals/`, `publishing/` | The steps themselves                          |
| `src/lib/llm/`                                                              | Every call to Claude, with its spending limit |
| `src/lib/scheduler/`, `email/`, `heartbeat/`                                | Timing, messages and monitoring               |
| `src/lib/digest/`                                                           | The state of a week, shared by both           |
| `supabase/migrations/`                                                      | Tables and access rules                       |
| `deploy/systemd/`                                                           | The timer, and how to install it              |
