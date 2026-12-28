---
change_id: website-articles
title: Publish each story as a Polish and an English article on the client's WordPress site
status: implementing
created: 2026-12-28
updated: 2026-12-28
---

## Decisions

- One post per story and language, published right away with the Tuesday social posts (client).
- One news category per language: "Rynek nieruchomości w Hiszpanii" and "The Real Estate Market in Spain".
- Photos come from the carousel deck, not from the source articles; the client picks the main one.
- Social posts stay in Polish and link to /aktualnosci/; Instagram says "link w bio".

## Before going live

1. Apply `supabase/migrations/20261228190000_website_articles.sql` before deploying any code.
2. Set `WORDPRESS_URL`, `WORDPRESS_USER` and `WORDPRESS_APP_PASSWORD` on the Worker and the Pi.
3. Deploy the Worker; `git pull` on the Pi. Weeks generated earlier have no website articles.
4. Client: news pages list only the news category; Instagram bio links to /aktualnosci/.
5. Client's support: stop caching signed-in `/wp-json/` answers.
