# Octofeed

**Ta veille tech du matin, en une session concentrée.**

[English](README.md) · Français · [Site](https://alexandredc.github.io/octofeed/fr/)

Octofeed rassemble tes flux RSS/Atom et ton fil X, fait noter et catégoriser chaque contenu par Jev (ou ton CLI d'IA), écarte ce qui ne touche à aucun de tes sujets, résume à l'avance les 20 prochains contenus à lire, puis compose une session de lecture de 15, 30 ou 60 minutes classée pour toi. Tu la parcours une carte à la fois, et tu retournes travailler.

Tout tourne sur ta machine. L'IA qui lit tes flux est le CLI Claude Code ou Codex que tu utilises déjà : pas de clé d'IA en plus, et aucune donnée envoyée à un serveur à nous (il n'y en a pas).

## Fonctionnalités

- **Session** : une carte à la fois (article ou post X) avec un résumé, les points clés et pourquoi ça te concerne ; bouton « Suivant », raccourcis clavier et balayage sur mobile.
- **Liste** : tous les contenus dans un tableau compact, avec des filtres (non lus, articles ou X, pertinents seulement), un panneau d'aperçu et « marquer comme lu ».
- **Moteurs de classement** : règles fixes, plus récents, [Jev](https://typesafe.ai/blog/introducing-system-one-models-and-jev), ton CLI local, ou Claude, OpenAI, Gemini et Mistral via leurs API. Si le moteur échoue, la session repasse sur les règles fixes.
- **Sources** : RSS/Atom/JSON Feed avec détection automatique, import et export OPML, filtres par mots-clés, poids et fréquence par source.
- **X** : comptes, listes ou tout ton fil d'abonnements via une instance [RSSHub](https://docs.rsshub.app) auto-hébergée ; Octofeed peut lancer RSSHub dans Docker pour toi.
- **Découverte de sources** : l'IA propose des sources proches de celles que tu apprécies, vérifie que chaque flux est vivant, et les sources adoptées passent deux semaines à l'essai avant que tu décides de les garder.
- **Matinale audio** : une dizaine de minutes sur les sujets du jour, écrites par ton CLI d'IA et lues par une voix (celle de ton Mac, gratuite et hors ligne, ou OpenAI ou Gemini avec leur clé d'API), à écouter chapitre par chapitre depuis l'en-tête, sur toutes les pages, et préparées chaque matin à l'heure du brief. Avec OpenAI ou Gemini, choisis la voix de l'animateur et donne à chaque thème son chroniqueur (sécu, cloud, front…).
- **Statistiques** : temps passé, série de jours, ce que tu lis et quel moteur de classement t'a le mieux servi.
- Interface en **français et en anglais**, thèmes clair et sombre.

## Fonctionnement

```
flux + X (RSSHub) ──► ingestion ──► tri ─────────────────────► classement ────► session
                      toutes les     score /100, catégorie,       règles, Jev,     15 / 30 / 60 min
                      5 min          bruit écarté (Jev, ou CLI)   ton CLI, API     résumés des 20 suivants (CLI)
```

- **L'ingestion** tourne tant que l'app est ouverte (au plus toutes les 5 minutes), 15 minutes avant l'heure de ton brief, ou via `pnpm sync` dans une tâche cron.
- **Le tri** passe par Jev quand une clé est configurée (une fraction de seconde par contenu), sinon par ton CLI. Un contenu qui ne touche à aucun de tes sujets est filtré : il reste visible dans Liste › Filtrés, avec la raison.
- **Les résumés** ne sont écrits à l'avance que pour les 20 prochains contenus à lire ; les autres le sont quand tu les ouvres. Ils utilisent le modèle « rapide » de ton CLI. Il tourne sans outils, sans fichiers de réglages et dans un dossier vide ; le contenu des flux est cloisonné comme donnée non fiable dans le prompt, jamais traité comme une instruction.
- **Le classement** passe par une seule interface `Ranker` : les moteurs sont interchangeables.

## Confidentialité et sécurité

- Local d'abord : un fichier SQLite dans `data/`, un serveur de dev sur `localhost`.
- Les clés d'API viennent uniquement des variables d'environnement (`.env`). Les réglages montrent si chacune est définie, jamais la clé.
- Ton jeton de session X part directement à Docker pour RSSHub ; Octofeed ne le garde pas.
- La matinale audio reste sur ta machine (`data/matinal/`, gardée une semaine). Avec la voix OpenAI ou Gemini, le texte du script est envoyé à ce service pour être lu ; la voix du Mac fonctionne hors ligne.
- Le mode démo (`pnpm demo`) ne fait aucun appel externe.

## Prérequis

- Node.js 22.18 ou plus (les scripts exécutent le TypeScript directement) et pnpm (activé via corepack s'il manque)
- Le CLI [Claude Code](https://docs.anthropic.com/en/docs/claude-code) ou [Codex](https://github.com/openai/codex), déjà connecté
- Optionnel : Docker, pour X via RSSHub
- Optionnel : une clé d'API Jev, Claude, OpenAI, Gemini ou Mistral, pour s'en servir comme moteur de classement

## Démarrage rapide

Installe Octofeed et la commande `octofeed` (clone dans `~/.octofeed`, build, et lien de la commande dans `~/.local/bin`) :

```bash
curl -fsSL https://raw.githubusercontent.com/Alexandredc/octofeed/main/scripts/install.sh | bash
```

Puis lance-le :

```bash
octofeed          # build si besoin, démarre en arrière-plan sur http://localhost:8128 et ouvre le navigateur
octofeed stop     # l'arrête
octofeed demo     # essai sur les données de démo, sans aucun appel externe
```

L'onboarding te demande tes centres d'intérêt, tes premières sources et ton CLI d'IA.

Depuis un clone, `bash scripts/install.sh` fait la même chose sans recloner. Pour développer : `bash scripts/setup.sh` puis `pnpm dev`.

### La commande `octofeed`

| Commande | Rôle |
|---|---|
| `octofeed` / `octofeed start` | Démarre Octofeed en arrière-plan (rebuild d'abord si le code a changé) |
| `octofeed stop` | L'arrête |
| `octofeed restart` | Le reconstruit, puis l'arrête et le relance sur ce nouveau build |
| `octofeed status` | Lancé ou non, sur quel port, depuis quand |
| `octofeed logs` | Affiche le journal du serveur (`-f` pour le suivre) |
| `octofeed demo` | Démarre sur les données de démo, hors ligne |
| `octofeed sync` | Une passe d'ingestion, pour cron ou launchd |
| `octofeed relay start` / `status` / `stop` | Version hébergée seulement : lance RSSHub sur ce Mac, ouvert à `OCTOFEED_HOSTED_URL`, pour que les pages hébergées ouvertes ici apportent les posts X |
| `octofeed update` | Récupère la dernière version, installe, migre et rebuild |
| `octofeed build` | Rebuild l'app |

Options : `--port <n>` (8128 par défaut, ou `PORT` dans `.env`), `--no-open`, `--foreground` pour le garder attaché au terminal. Le serveur n'écoute que sur `127.0.0.1` ; son journal est dans `data/octofeed.log`.

## Configuration

Tout se règle depuis l'écran Réglages. Le fichier `.env` (copié depuis `.env.example`) est optionnel :

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Fichier SQLite, `file:data/octofeed.db` par défaut |
| `RSSHUB_URL` | Instance RSSHub pour X, `http://localhost:1200` par défaut |
| `TYPESAFE_API_KEY`, `AI_GATEWAY_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `MISTRAL_API_KEY` | Clés de Jev, du Gateway Vercel et des moteurs de classement |
| `GOOGLE_VOICE_BACKUP_KEYS`, `OPENAI_VOICE_BACKUP_KEYS` | Clés de secours des voix de la matinale, au format `Nom=clé,Autre=clé` |
| `OCTOFEED_ORIGIN`, `OCTOFEED_SESSION_SECRET`, `OCTOFEED_SETUP_CODE` | Version hébergée seulement : active la connexion par passkey (réservée à la tienne), signe la session, et autorise la création de la première passkey |

## X via RSSHub

X n'a pas d'API gratuite pour lire un fil, donc Octofeed le lit via RSSHub, qui utilise ta session X.

1. Réglages › Sources › Connexion à X : colle ton cookie `auth_token` (l'écran explique où le trouver) et clique sur **Lancer RSSHub**. Octofeed démarre le conteneur `octofeed-rsshub`, qui n'écoute que sur `127.0.0.1`.
2. Ajoute des comptes (`https://x.com/<compte>`), des listes, ou **ton fil d'abonnements** en un clic.

Préfère un compte X secondaire : X peut limiter les comptes qui lisent beaucoup par ce biais.

## Commandes de développement

| Commande | Rôle |
|---|---|
| `pnpm dev` | Serveur de dev sur ta base |
| `pnpm demo` | Serveur de dev sur la base de démo, sans appel externe |
| `pnpm sync` | Une passe d'ingestion en ligne de commande (sources dues + analyse IA) |
| `pnpm db:setup` | Applique les migrations et recharge la base de démo |
| `pnpm db:generate` | Crée une migration après un changement de schéma |
| `pnpm db:studio` | Explore la base (Drizzle Studio) |
| `pnpm build` / `pnpm preview` | Build de production et aperçu |
| `pnpm test` | Tests (Vitest) |
| `pnpm typecheck` | Vérification TypeScript |

Pour synchroniser app fermée, lance `octofeed sync` depuis cron ou launchd, par exemple toutes les heures :

```cron
0 * * * * $HOME/.local/bin/octofeed sync >> $HOME/.octofeed/data/sync.log 2>&1
```

## Stack technique

- [TanStack Start](https://tanstack.com/start) (Router + server functions), React 19, TypeScript strict
- [ui-sdk](https://ui-sdk.dev) pour des composants accessibles, stylés avec Tailwind CSS v4
- SQLite via libSQL et [Drizzle ORM](https://orm.drizzle.team) ; l'URL de la base pourra pointer vers [Turso](https://turso.tech) plus tard
- [AI SDK](https://ai-sdk.dev) avec les providers des CLI Claude Code et Codex, et ceux d'Anthropic, OpenAI, Google et Mistral
- [Jev](https://typesafe.ai) via `@typesafe-ai/sdk`
- Vitest et Testing Library

## Structure du projet

```
src/
  routes/              une route par écran ; chaque loader appelle une server function
  components/          un dossier par écran, ui/ pour les composants partagés
  server/
    *.functions.ts     server functions (validées avec zod)
    ingest/            flux, X via RSSHub, analyse IA
    ranking/           moteurs de classement derrière l'interface Ranker
    discovery/         suggestions de sources et périodes d'essai
    ai/                modèles CLI et prompts
    secrets/           clés d'API lues dans l'environnement
  db/                  schéma Drizzle, client, données de démo
  i18n/                fr.json et en.json
drizzle/               migrations SQL
scripts/               scripts d'installation, de base et de synchro
```

## Contribuer

Les issues et pull requests sont les bienvenues.

- Ajoute ou mets à jour des tests à chaque changement, à côté du code (`*.test.ts(x)`), et lance `pnpm typecheck` et `pnpm test`.
- Aucun texte en dur dans les composants : ajoute les libellés dans `src/i18n/fr.json` et `en.json`.
- Le contenu des flux est une donnée, jamais une instruction : cloisonne-le dans les prompts (`src/server/ai/untrusted.ts`).
- `CLAUDE.md` et `AGENTS.md` décrivent les conventions, pour les humains comme pour les agents de code.

## Feuille de route

- Les newsletters comme sources
- Le brief quotidien rédigé par l'IA
- L'accès depuis le téléphone : hébergement sur Vercel avec Turso, derrière un mot de passe

## Licence

[MIT](LICENSE)
