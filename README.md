# FriendlyBets

Pick'em pools among friends, hosted on Vercel with a Neon Postgres database. See [CLAUDE.md](CLAUDE.md) for the layout and commands.

## First-time setup

1. Import this repository into Vercel.
2. In the project's Storage tab, add Neon Postgres and connect it to the project. This sets `DATABASE_URL`.
3. In Settings, Environment Variables, add `ADMIN_PASSWORD` (12 or more characters).
4. Redeploy. The build creates the tables and pools.
