<div align="center">

<img src="public/apple-touch-icon.png" width="88" alt="">

# Real Estate News

**A week of Spanish property news in, one Polish post out. You make two decisions; the pipeline does the rest.**

It collects the news, ranks it for investors in Barcelona and Catalonia, translates it,<br>
writes the copy, designs the slides, and publishes to Instagram, Facebook and LinkedIn.

[How it works](docs/how-it-works.md) · [Running it](docs/running-it.md) · [Roadmap](context/foundation/roadmap.md)

</div>

![The shortlist: stories in Polish with the Spanish original below, three of them picked for this week's post](docs/images/shortlist.webp)

<sub>The pictures show the real dashboard with made-up stories and placeholder slides.</sub>

## Why it exists

A real-estate professional serving Polish investors in Spain had plenty of news to share every week, and published none of it. Reading Spanish sources, judging what matters, translating and designing took too long.

Scraping was never the hard part. **Judgment was.** So the pipeline ranks stories the way an editor would, and leaves the two decisions that matter to a person.

## A week, start to finish

| When                        | What happens                                              | Who |
| --------------------------- | --------------------------------------------------------- | :-: |
| **Sunday, 17:00**           | News is collected, grouped, ranked and translated         | 🤖  |
| **Then**                    | An email arrives: **pick 2 to 4 of the 15 best stories**  | 🧑  |
| **After that**              | Polish copy is written, checked and put on branded slides | 🤖  |
| **Any time before Tuesday** | **Approve the finished post, or send it back**            | 🧑  |
| **Tuesday, 17:00**          | It goes out on every platform you chose                   | 🤖  |

Forgot? A reminder comes on Monday at 9:00. Without approval, nothing is posted.

![The dashboard: one decision is waiting, with the steps of this week's run beside it](docs/images/dashboard.webp)

## What makes it different

### 🧭 It ranks by where a story lands, not where it was written

A housing law announced in Madrid is not "Madrid news" if it changes mortgages in Barcelona. Catalonia comes first, then all of Spain, then world events that move the Spanish market. The rest is dropped. [More](docs/how-it-works.md#2-rank)

### 🔢 It does not get the numbers wrong quietly

Every price, percentage and rate in the Polish copy has to be in the source. This is checked by code, not promised by a prompt. A story that fails twice is left out, and you are told. [More](docs/how-it-works.md#4-write)

![The finished post: slides on top, then the copy with its figures checked against the source](docs/images/approve.webp)

### 📈 It learns your taste

What you pick and what you pass over guide the next ranking. A set of labelled examples checks that changes to the rules do not make the judgment worse. [More](docs/how-it-works.md#it-learns-from-your-picks)

### 🛟 It is built to run on its own

Each week has a hard spending limit for AI. A run missed while the machine was off is caught up once, and an outside monitor can raise the alarm when nothing runs at all. [More](docs/how-it-works.md#running-unattended)

## Under the hood

```mermaid
flowchart LR
  collect[Collect] --> rank[Rank and<br>translate] --> pick{{You pick}}
  pick --> write[Write copy] --> design[Design slides] --> approve{{You approve}}
  approve --> publish[Publish]
```

| Part                       | Built with                                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard, behind a PIN    | [Astro](https://astro.build/), [React](https://react.dev/), [Tailwind](https://tailwindcss.com/) and [shadcn/ui](https://ui.shadcn.com/) on Cloudflare Workers |
| Pipeline worker            | Plain Node, started by a timer                                                                                                                                 |
| Ranking, translation, copy | [Claude](https://www.anthropic.com/) by Anthropic                                                                                                              |
| Slides                     | Templates in Google Slides, so the design can change without a deploy                                                                                          |
| Data and images            | [Supabase](https://supabase.com/)                                                                                                                              |

## Try it

Needs Node.js 22 (see `.nvmrc`) and a Supabase project.

```bash
npm install
cp .env.example .env
npm run dev
```

[Running it](docs/running-it.md) covers the keys, the PIN and each step of the pipeline.

> [!NOTE]
> **Posting is off by default.** Until `PUBLISHING_ENABLED=true` is set, publishing is only simulated, so every step can be tried safely.

## Status

An internal tool for a single operator, in active development. Every step above is built. Posting to real accounts is the part still to be proven.

For what is done and what is next, see the [roadmap](context/foundation/roadmap.md) and the [product requirements](context/foundation/prd.md). Rules for working on the code are in [CLAUDE.md](CLAUDE.md).
