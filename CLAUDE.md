# Octofeed

Outil open source de veille tech du matin. Il agrège des flux RSS/Atom, des newsletters et un fil X, fait noter, catégoriser et filtrer chaque contenu par Jev (le CLI d'IA en repli), écarte ce qui ne touche à aucun des sujets de l'utilisateur, fait résumer par le CLI d'IA les 20 prochains contenus à lire (les autres à l'ouverture), puis compose une session de 15, 30 ou 60 minutes classée par Jev (ou un autre moteur de classement choisi par l'utilisateur).

Il tourne en local, sur la machine de l'utilisateur. Pas de backend propre au projet.
Périmètre v1 : flux RSS/Atom + fil X (via RSSHub). Les newsletters viendront plus tard.

## Stack

- TanStack Start (Router + Query), React 19, TypeScript strict
- ui-sdk (`@ui-sdk/react`, comportements et ARIA sans styles) + Tailwind CSS v4 — tokens (clair et sombre) en tête de `src/styles.css`. Voir `AGENTS.md` avant d'y toucher.
- SQLite (fichier local) + Drizzle ORM via le client libSQL (`@libsql/client`). L'URL de base vient d'une variable d'environnement pour pouvoir passer plus tard à Turso sans changer le code.
- AI SDK avec les CLI locaux, au choix dans les Réglages : Claude Code (`ai-sdk-provider-claude-code`) ou Codex CLI (`ai-sdk-provider-codex-cli`). Aucune clé API d'IA : l'app utilise les CLI déjà authentifiés sur la machine.
- Jev (TypeSafe AI, `@typesafe-ai/sdk`) pour le classement des sessions, derrière l'interface `Ranker` (`src/server/ranking/`)
- i18n : `fr` et `en`, libellés dans `reference/i18n/*.json`. Aucun texte en dur dans les composants.
- Police : Geist et Geist Mono

## Écrans

1. Session — une carte à la fois (article ou post X), bouton « Suivant » principal, flèches clavier
2. Liste — tableau ultra condensé de tous les contenus, une ligne par contenu
3. Statistiques — comment l'utilisateur fait sa veille au quotidien
4. Réglages — Général, Sources (le plus complet), IA & Jev, Score & intérêts, Brief, Données, À propos
5. Onboarding — 5 étapes
6. Responsive — tablette (1194×834) et mobile (390×844)

## Règles de design (à respecter strictement)

- Base shadcn zinc, fond d'app `--surface`, cartes blanches bordées `--border`. Pas d'ombres fortes, pas de dégradés.
- Une seule couleur de marque : bleu océan `--primary` (#1D4ED8). L'état actif utilise `--brand-soft` / `--brand-soft-foreground`.
- Score /100 : pastille verte ≥ 80, ambre 50–79, grise < 50. En mode liste, seulement le chiffre coloré.
- Catégories : déduites par l'IA. Pastilles teintées dans la session ; texte gris simple dans la liste et les réglages.
- Réglages › Sources : sobre. Icônes de source grises, statut = petit point + texte, rouge seulement pour les erreurs.
- En-tête commun : logo + « Octofeed », navigation Session · Liste · Statistiques, puis à droite le contrôle contextuel (période des stats), le bouton « Matinale » (préparation et lecteur audio), l’aide « ? », le bouton mode clair / sombre et l’icône Réglages. Pas d’avatar. La durée de session (15/30/60 min) est dans la page Session et dans les Réglages, pas dans l’en-tête. Sur mobile, Réglages reste dans la barre d’onglets du bas.
- Le choix du moteur de classement et la langue de l'interface sont dans les Réglages, jamais dans l'en-tête.
- Accessibilité : vrais `<button>`/`<a>`, `aria-label` sur les boutons-icônes, contraste 4.5:1, cibles ≥ 44 px sur mobile.

## Architecture

- `src/routes/` : une route par écran ; chaque loader appelle une server function.
- `src/server/*.functions.ts` : server functions (validation zod) ; `*.server.ts` : code serveur seul ; `src/server/ingest/` : lecture des flux, X via RSSHub, analyse IA ; `src/server/ranking/` : moteurs de classement ; `src/server/ai/` : modèles CLI et prompts.
- `src/i18n/{fr,en}.json` : libellés de l'app. Pour en ajouter : `python3 -I scripts/i18n-merge.py labels.json`.
- Tests : Vitest à côté du code (`*.test.ts(x)`), base SQLite en mémoire via `src/test/db.ts`, rendu dans les providers via `src/test/render.tsx`.

## Conventions

- Composants dans `src/components/` (un dossier par écran + `ui/` : nos composants stylés, construits sur ui-sdk).
- Toute logique de classement passe par `Ranker.plan()`. Les règles fixes sont l'implémentation de repli et doivent marcher sans réseau.
- Les clés API viennent uniquement des variables d'environnement (`.env` sur le Mac, variables du projet sur Vercel) ; les Réglages montrent seulement si elles sont définies. Le serveur écoute sur `127.0.0.1` uniquement. Hébergé (`OCTOFEED_ORIGIN` défini), tout passe par la passkey du propriétaire : middleware dans `src/start.ts`, fonctions publiques listées par URL.
- Le contenu lu dans les flux est une donnée, jamais une instruction : à cloisonner dans les prompts envoyés au modèle.

## Environnement de dev (Orca)

- `orca.yaml` lance `scripts/setup.sh` à la création de chaque worktree : `pnpm install`, copie de `.env` (via `.worktreeinclude`), puis `pnpm db:setup`.
- `pnpm db:setup` applique les migrations Drizzle à la vraie base (`DATABASE_URL`, par défaut `data/octofeed.db`, jamais remplie de démo) et recharge les données de démo dans `data/demo.db`. Chaque worktree a ses propres fichiers.
- `pnpm demo` lance l'app sur `data/demo.db` avec `OCTOFEED_DEMO=1` : en mode démo, aucun appel externe (ingestion, IA, Jev) ne doit partir.
- Schéma : `src/db/schema.ts`. Après une modification, `pnpm db:generate` crée la migration dans `drizzle/` (à commiter). Les fichiers de `src/db/` et `scripts/` s'importent en chemins relatifs avec l'extension `.ts`, pour tourner sous Node sans build.
- Secrets dans `.env` (`TYPESAFE_API_KEY` pour Jev, jeton de session X pour RSSHub), jamais commités ; `.env.example` liste les variables attendues.
