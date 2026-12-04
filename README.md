# Octofeed

**Your morning tech watch, in one focused session.**

English · [Français](README.fr.md) · [Website](https://alexandredc.github.io/octofeed/)

Octofeed gathers your RSS/Atom feeds and your X timeline, has Jev (or your AI CLI) score and categorise every item, sets aside what matches none of your topics, summarises the next 20 items to read ahead of time, then builds a 15, 30 or 60-minute reading session ranked for you. You go through it one card at a time, then get back to work.

By default it runs on your machine: the AI that reads your feeds is the Claude Code or Codex CLI you already use, with no extra AI key. You can also host your own instance on Vercel with a Turso database to use it from your phone: it installs like an app and only your passkey opens it. Either way, no data goes to a server of ours (there isn't one).

## Features

- **Session**: one card at a time (article or X post) with a summary, key points and why it matters to you; `Next`, keyboard shortcuts and swipe on mobile.
- **List**: every item in a dense table, in tabs To read · Relevant · Saved · All · Hidden. Each column header sorts or filters (score, title search with `/`, source, category, length, received date). A sparkle shows the AI summary is ready; a preview panel and `j` `k` `e` `s` `o` on the keyboard.
- **Saved**: a bookmark (or the `s` key) keeps an article or an X post, read or not, in its tab; retention never deletes them.
- **Hidden**: what matches none of your topics goes there, with the reason; one click adds the category to your topics. They are marked read after 3 days (adjustable).
- **Clean up the queue**: marks read in one go the items below a score, older than N days or of one type, with an undo.
- **Mobile**: swipe left to mark read in the list; hosted, Octofeed installs like an app (PWA) with an offline screen.
- **Ranking engines**: fixed rules, most recent, [Jev](https://typesafe.ai/blog/introducing-system-one-models-and-jev), your local CLI, or Claude, OpenAI, Gemini and Mistral through their APIs. If the engine fails, the session falls back to the fixed rules.
- **Sources**: RSS/Atom/JSON Feed with auto-detection, OPML import and export, keyword filters, per-source weight and frequency.
- **X**: accounts, lists or your whole Following timeline through a self-hosted [RSSHub](https://docs.rsshub.app); Octofeed can start RSSHub in Docker for you. Hosted, your Mac relays X (see below).
- **Source discovery**: the AI suggests sources close to the ones you value, checks each feed is live, and adopted sources go through a two-week trial before you decide to keep them.
- **Audio matinal**: about ten minutes of today's stories, written by your AI and read by a voice (your Mac's, free and offline, or OpenAI or Gemini with their API key), played chapter by chapter from the header on every page and prepared every morning at the brief time. With OpenAI or Gemini, pick the host's voice and give each topic its own columnist (security, cloud, front-end…); several keys can take over when a quota runs out.
- **Stats**: time spent, streak, what you read and which ranking engine served you best.
- **French and English** interface, light and dark themes.

## How it works

```
feeds + X (RSSHub) ──► ingestion ──► triage ──────────────────► ranking ────────► session
                       every 5 min     score /100, category,       rules, Jev,      15 / 30 / 60 min
                       while open      noise set aside (Jev/CLI)   your CLI, API    next 20 summarised (CLI)
```

- **Ingestion** runs while the app is open (at most every 5 minutes), 15 minutes before your brief time, or from `octofeed sync` in a cron job. Hosted, a Vercel cron job does it every morning.
- **Triage** goes through Jev when a key is set (a fraction of a second per item), otherwise through your AI. An item that matches none of your topics is filtered: it stays visible under List › Hidden, with the reason.
- **Summaries** are written ahead only for the next 20 items to read; the others when you open them. They use the "fast" model of the AI you chose: your CLI (without tools, without settings files, in an empty folder) or [Vercel AI Gateway](https://vercel.com/docs/ai-gateway), required once hosted (for example `anthropic/claude-haiku-5.5`, a few dollars a month). On your Mac, the CLI takes over when the key is missing or a call fails. Feed content is fenced as untrusted data in the prompt, never treated as instructions.
- **Ranking** goes through a single `Ranker` interface, so engines are interchangeable.

## Privacy and security

- Local first: a SQLite file in `data/`, a server on `127.0.0.1`. Hosted: your own Turso database and your own Vercel project.
- The hosted version only opens with your passkey: the first one is created with a setup code, later ones only once signed in. The session is a signed cookie, and so are the WebAuthn challenges: nothing is kept server-side.
- API keys come from environment variables only (`.env`). The settings show whether each one is set, never the key.
- Your X session token goes straight to Docker for RSSHub; Octofeed does not store it.
- The audio matinal is kept 24 hours: on your machine (`data/matinal/`), or in your private Vercel Blob store once hosted. With the OpenAI or Gemini voice, the script text is sent to that service to be read aloud; the Mac's voice works offline.
- Demo mode (`pnpm demo`) makes no external call at all.

## Requirements

- Node.js 22.18 or later (scripts run TypeScript directly) and pnpm (enabled through corepack if missing)
- The [Claude Code](https://docs.anthropic.com/en/docs/claude-code) or [Codex](https://github.com/openai/codex) CLI, signed in, or a [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) key
- Optional: Docker, for X through RSSHub
- Optional: an API key for Jev, Claude, OpenAI, Gemini or Mistral, to use them as ranking engine
- Optional, to host it: a [Vercel](https://vercel.com) account and a [Turso](https://turso.tech) account

## Quick start

Install Octofeed and the `octofeed` command (clones into `~/.octofeed`, builds, and links the command in `~/.local/bin`):

```bash
curl -fsSL https://raw.githubusercontent.com/Alexandredc/octofeed/main/scripts/install.sh | bash
```

Then start it:

```bash
octofeed          # builds if needed, starts in the background on http://localhost:8128 and opens the browser
octofeed stop     # stops it
octofeed demo     # try it on demo data, without any external call
```

The onboarding asks for your interests, your first sources and your AI CLI.

From a clone, `bash scripts/install.sh` does the same without cloning again. For development, `bash scripts/setup.sh` then `pnpm dev`.

### The `octofeed` command

| Command | What it does |
|---|---|
| `octofeed` / `octofeed start` | Start Octofeed in the background (rebuilds first when the code changed) |
| `octofeed stop` | Stop it |
| `octofeed restart` | Rebuild, then stop and start again on the new build |
| `octofeed status` | Running or not, on which port, since when |
| `octofeed logs` | Show the server log (`-f` to follow it) |
| `octofeed demo` | Start on demo data, offline |
| `octofeed sync` | One ingestion pass, for cron or launchd |
| `octofeed relay start` / `status` / `stop` | Hosted Octofeed only: run RSSHub on this Mac, open to `OCTOFEED_HOSTED_URL`, so the hosted pages open here bring the X posts in |
| `octofeed update` | Pull the latest version, install, migrate and rebuild |
| `octofeed build` | Rebuild the app |

Options: `--port <n>` (default 8128, or `PORT` in `.env`), `--no-open`, `--foreground` to keep it attached to the terminal. The server listens on `127.0.0.1` only; its log is in `data/octofeed.log`.

## Configuration

Everything can be set from the Settings screen. `.env` (copied from `.env.example`) is optional:

| Variable | Purpose |
|---|---|
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | Database: a SQLite file (`file:data/octofeed.db` by default) or a Turso database (`libsql://…` and its token) |
| `RSSHUB_URL` | RSSHub instance for X, `http://localhost:1200` by default |
| `TYPESAFE_API_KEY`, `AI_GATEWAY_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `MISTRAL_API_KEY` | Keys for Jev, Vercel AI Gateway and the ranking engines |
| `GOOGLE_VOICE_BACKUP_KEYS`, `OPENAI_VOICE_BACKUP_KEYS` | Backup keys for the matinal voices, as `Name=key,Other=key` |
| `OCTOFEED_ORIGIN`, `OCTOFEED_SESSION_SECRET`, `OCTOFEED_SETUP_CODE` | Hosted version only: turns on passkey sign-in (yours only), signs the session, and allows creating the first passkey |
| `CRON_SECRET` | Hosted version: the token Vercel sends to the scheduled jobs |
| `OCTOFEED_TIMEZONE` | Hosted version: your time zone (`Europe/Paris`), since Vercel runs on UTC |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob store for the matinal's audio; also in the Mac's `.env` so it plays the same matinals |
| `OCTOFEED_HOSTED_URL` | On the Mac, the address of your hosted version, for `octofeed relay` |

## X through RSSHub

X has no free API for reading a timeline, so Octofeed reads it through RSSHub, which uses your X session.

1. Settings › Sources › X connection: paste your `auth_token` cookie (the screen explains where to find it) and click **Run RSSHub**. Octofeed starts the `octofeed-rsshub` container, bound to `127.0.0.1`.
2. Add accounts (`https://x.com/<handle>`), lists, or **your Following timeline** in one click.

Prefer a secondary X account: X may limit accounts that read a lot this way.


## Hosting on Vercel (optional)

To read from your phone, host your own instance. Your Mac and Vercel share the same Turso database.

1. **Turso database**: create it (`turso db create octofeed`) and copy your local database into it if you want to keep your history. Put `DATABASE_URL=libsql://…` and `DATABASE_AUTH_TOKEN` in your `.env`: your Mac uses it too.
2. **Vercel project**: `vercel link`, then add the production variables: `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `AI_GATEWAY_API_KEY` (and `TYPESAFE_API_KEY` for Jev), `OCTOFEED_ORIGIN` (the site's address), `OCTOFEED_SESSION_SECRET` (`openssl rand -hex 32`), `OCTOFEED_SETUP_CODE` and `CRON_SECRET`.
3. **Deploy**: `vercel deploy --prod`. The Vercel build goes through Nitro (functions in Frankfurt); the local build does not change.
4. **First sign-in**: open the site, enter the setup code and create your passkey. Then pick "Vercel AI Gateway" in Settings › AI & Jev.
5. **On your phone**: Safari › Share › "Add to Home Screen", or Chrome › "Install app".

The `/api/cron/daily` job runs every morning (5:00 UTC): upkeep, RSS feeds, triage, summaries, the day's session and source suggestions. `/api/cron/matinal` runs every hour: it removes the matinals older than 24 hours and, at the brief time, makes today's one with a Gemini or OpenAI voice (add their keys to the Vercel variables). The audio goes to a private [Vercel Blob](https://vercel.com/docs/vercel-blob) store (`vercel blob create-store … --access private`), read through the passkey sign-in; your Mac reads it too with `BLOB_READ_WRITE_TOKEN` and no longer makes a matinal of its own.

### X in the hosted version

Vercel cannot reach your Mac's RSSHub. The Octofeed page open on your Mac (Chrome or Firefox; Safari blocks access to `localhost`) fetches the X feeds and sends them to your instance, every 5 minutes.

```bash
octofeed relay start    # RSSHub in the background, open to OCTOFEED_HOSTED_URL (--replace to replace another container)
octofeed relay status   # container, X token, and whether the hosted site can read it
```

In the header, the sync button (circular arrows) shows whether your RSS feeds and X are up to date (green, amber or red dot). Hover or press it to see the last syncs, the failing or late sources and, hosted, the relay state in this browser, and to sync every source now.
## Development commands

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server on your database |
| `pnpm demo` | Dev server on the demo database, no external call |
| `pnpm sync` | One ingestion pass from the command line (due sources + AI analysis) |
| `pnpm db:setup` | Apply migrations and reload the demo database |
| `pnpm db:generate` | Create a migration after a schema change |
| `pnpm db:studio` | Browse the database (Drizzle Studio) |
| `pnpm build` / `pnpm preview` | Production build and preview |
| `pnpm test` | Tests (Vitest) |
| `pnpm typecheck` | TypeScript check |

To sync while the app is closed, run `octofeed sync` from cron or launchd, for example every hour:

```cron
0 * * * * $HOME/.local/bin/octofeed sync >> $HOME/.octofeed/data/sync.log 2>&1
```

## Tech stack

- [TanStack Start](https://tanstack.com/start) (Router + server functions), React 19, TypeScript strict
- [ui-sdk](https://ui-sdk.dev) for accessible components, styled with Tailwind CSS v4
- SQLite through libSQL and [Drizzle ORM](https://orm.drizzle.team), locally or on [Turso](https://turso.tech)
- Hosting on [Vercel](https://vercel.com) through [Nitro](https://nitro.build), passkeys with [SimpleWebAuthn](https://simplewebauthn.dev)
- [AI SDK](https://ai-sdk.dev) with the Claude Code and Codex CLI providers, Vercel AI Gateway, and the Anthropic, OpenAI, Google and Mistral providers
- [Jev](https://typesafe.ai) through `@typesafe-ai/sdk`
- Vitest and Testing Library

## Project structure

```
src/
  start.ts             middleware: passkey sign-in once hosted
  routes/              one route per screen; each loader calls a server function
  components/          one folder per screen, ui/ for shared components
  server/
    *.functions.ts     server functions (zod-validated)
    ingest/            feeds, X through RSSHub, AI analysis
    ranking/           ranking engines behind the Ranker interface
    discovery/         AI source suggestions and trials
    ai/                models (CLI, Gateway) and prompts
    auth/              passkeys and signed session for the hosted version
    secrets/           API keys read from the environment
  db/                  Drizzle schema, client, demo data
  i18n/                fr.json and en.json
drizzle/               SQL migrations
scripts/               setup, database and sync scripts
```

## Contributing

Issues and pull requests are welcome.

- Add or update tests with every change, next to the code (`*.test.ts(x)`), and run `pnpm typecheck` and `pnpm test`.
- No hard-coded text in components: add labels to both `src/i18n/fr.json` and `en.json`.
- Feed content is data, never instructions: fence it in prompts (`src/server/ai/untrusted.ts`).
- `CLAUDE.md` and `AGENTS.md` describe the conventions for humans and coding agents alike.

## Roadmap

- Newsletters as sources
- The AI-written daily brief
- A hosted matinal with the Mac's voice (today only the Gemini and OpenAI voices run online)

## License

[MIT](LICENSE)
