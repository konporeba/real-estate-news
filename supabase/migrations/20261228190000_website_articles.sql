-- Website articles: each story as a Polish and an English post on the client's WordPress site.
--
--   * website_article -- one text per story and language, plus where it stands on the website
--   * website_photo   -- the photos offered for a story, and the one the operator chose
--
-- Deliberately separate from `publication`: that table is one row per social platform per week,
-- and its first success moves the digest to `published`. A website post is per story and must never
-- drive, or block, the social publish.

create table website_article (
  id              uuid primary key default gen_random_uuid(),
  digest_id       uuid not null references digest (id) on delete cascade,
  cluster_id      uuid not null references cluster (id) on delete cascade,
  language        text not null check (language in ('pl', 'en')),
  title           text not null,
  summary         text not null,
  -- Plain text; paragraphs are separated by a blank line.
  body            text not null,
  key_statistics  jsonb not null default '[]'::jsonb,
  source_name     text not null,
  source_url      text not null,
  -- Fixed when the text is generated and never changed by an edit: a retry finds an already
  -- created post by this slug instead of creating a second one.
  slug            text not null,
  publish_status  text not null default 'pending'
                  check (publish_status in ('pending', 'publishing', 'success', 'failure')),
  -- When a run took this row (`publishing`); an old value means that run died.
  claimed_at      timestamptz,
  post_id         text,
  post_url        text,
  error           text,
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  unique (digest_id, cluster_id, language)
);

create index website_article_cluster_id_idx on website_article (cluster_id);

create table website_photo (
  id           uuid primary key default gen_random_uuid(),
  digest_id    uuid not null references digest (id) on delete cascade,
  cluster_id   uuid not null references cluster (id) on delete cascade,
  -- Object paths in the private digest-assets bucket, in the order they are offered.
  options      text[] not null,
  chosen_path  text not null,
  created_at   timestamptz not null default now(),
  unique (digest_id, cluster_id),
  check (chosen_path = any (options))
);

create index website_photo_cluster_id_idx on website_photo (cluster_id);

-- Deny-by-default, like every other pipeline table: only the service role reaches these.
alter table website_article enable row level security;
alter table website_photo enable row level security;
