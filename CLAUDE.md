# FriendlyBets

Pick'em pools among friends: a home page plus one HTML page per pool, a small API on Vercel, and a Neon Postgres database.

## Layout

- `public/` — everything visitors can load. `index.html` is the home page (open and upcoming pools, past winners, and everyone's total winnings); each pool has its own page. `theme.css` is the look of every page and `site.js` builds the top bar and event pictures. `golf.js` is the whole golf page; each golf pool's HTML file only sets its names, dates, hints and players. `pool-api.js` is shared by the pool pages, and `pool-email.js` draws the "Email players" form on an Admin tab. `nfl-bracket.js` holds the NFL bracket rules and is used by both the page and the server.
- `api/` — Vercel Functions, one per file: `pool.js` (one pool: read, submit, admin actions), `pools.js` (home page summary), `admin.js` (sign-in), `email.js` (admin emails to a pool's players)
- `lib/` — server code shared by the functions and scripts
- `db/` — `schema.sql` and `pools.js` (pools created on first deployment)
- `scripts/` — database setup, Google Sheets backup and import, local dev server
- `legacy/` — the Google Apps Script backends used in 2026, kept for reference

There is no framework and no bundler.

## Commands

- `npm run dev` — local site at http://localhost:3000 with a throwaway in-memory database (admin password `local-admin-password`)
- `npm test` — API tests, also in memory
- `npm run db:backup` then `npm run db:import` — copy the 2026 Google Sheets into the database at `DATABASE_URL`

The Vercel build runs `npm run build`, which creates missing tables and pools and never overwrites existing rows. If Preview deployments use the same `DATABASE_URL` as Production, they write to the live pools.

## Look

One theme for the whole site, in `public/theme.css`: soft blue, slate text and white, with pastel event accents, set in Archivo. Nothing is heavier than weight 500 except the site name. Use its variables and classes (`box`, `fields`, `btn`, `row`, `figures`, `notice`) instead of new colours or inline styles. Keep only layout that a single page needs, such as a bracket, in that page.

An event changes two things: its `--accent` colour in `theme.css` and its picture (golf, soccer or football) in `site.js`. To add an event, add one line to each, using the start of its pool slug as the id, and put that id in the page's `<body data-event>`.

The site icon is `public/icon.svg`. The PNG files and `favicon.ico` are drawn from it, so redraw them if it changes: `apple-touch-icon.png` has square corners because iPhones round them, and `icon-maskable-512.png` also has a smaller mark because Android crops it. Every page needs the same icon lines in its `<head>`.

## Settings

See `.env.example`. `DATABASE_URL` and `ADMIN_PASSWORD` are required; the Gmail settings are optional and turn on emails to players (`lib/email.js`) and, for each submission, a notice to the organiser and a confirmation to the player (`lib/notify.js`). Set them for Production only, because Preview can share the live database. Never put passwords in `public/`: the repo is public.

## Rules to keep

- Admin actions are checked on the server with a signed cookie (`lib/admin.js`). Hiding a button is not protection.
- Email addresses are only sent to a signed-in admin.
- Confirmations go to whatever address was typed in the form, so keep the limits in `lib/notify.js`.
- The site only emails people who entered a pool, one separate message each, so nobody sees another person's address. Tests and `npm run dev` never send real email.
- An entry can only be changed with the email it was created with. Submissions never change paid status.
- `backups/` holds participants' emails and must never be committed.
- Golf and World Cup scoring exists twice: `calcScore()` in `golf.js` and `world-cup.html`, and `lib/standings.js` for the home page. Change both together.
- "All winners" on the home page (`allWinners` in `lib/standings.js`) treats entries as one person when the name or the email matches, because people type their names differently in each pool. The email is used on the server only.
- Pool status comes from `opens_at`, `locks_at`, `ends_at` and `locked` (`poolStatus` in `lib/pools.js`). Finished pools never accept picks.
- Escape everything typed by a participant with `esc()` before putting it in HTML.
- A person is their email address (`lib/people.js`). The Users page keeps first name, last name and nickname in `people`, and a changed address is written to all of that person's entries. It never changes `entries.name`, because players need the same name and email to change their picks.

## NFL Scoring

One bracket per person, picked before the first game. Correct winners earn 1, 2, 4 and 8 points by round (max 30). Points follow the team, not the matchup, because the NFL re-pairs teams after the wild card round. Tiebreaker: closest total of Super Bowl points, then the prize is split. 80% / 20% to paid entries only.

Each season: enter the 14 teams and the opening and closing times on the page's Admin tab.

`nfl-playoffs.html?practice` is a separate pool, `nfl-practice`, with placeholder teams, for trying the page out (`?practice&admin` for its Admin tab). Pools with `practice` set are left out of the home page, the Users page and the email form. Any new query across all pools must leave them out too.

## Golf Scoring

| Pick | Points |
|------|--------|
| Exact winner | 5 |
| Picked winner finishes 2nd–12th | 1 |
| Exact winning score (vs par) | 3 |
| Exact lowest round score | 2 |
| Exact finishing position (2nd–12th) | 2 |
| Player in top 12, wrong position | 1 |
| **Max possible** | **32** (the page still says 27) |

**Tiebreaker:** closest predicted winning margin (strokes ahead of 2nd place). No points awarded.

## Entry Fee & Prizes

- $10 entry — send to jayemn@gmail.com
- 1st: 70% · 2nd: 20% · 3rd: 10%

## Admin

Add `?admin` to a pool page and sign in. One sign-in covers every pool for 12 hours. Admins can lock the pool, edit the player roster or bracket, enter results, mark entries paid, and remove entries.

`users.html` (with `api/users.js`) is the one admin page for everyone's names and email, across all pools. It is linked from the Users tab beside Admin and from the home page.
