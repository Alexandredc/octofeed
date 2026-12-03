# Octofeed

**Ta veille tech du matin, en une session concentrée.**

[English](README.md) · Français · [Site](https://alexandredc.github.io/octofeed/fr/)

Octofeed rassemble tes flux RSS/Atom et ton fil X, fait noter et catégoriser chaque contenu par Jev (ou ton CLI d'IA), écarte ce qui ne touche à aucun de tes sujets, résume à l'avance les 20 prochains contenus à lire, puis compose une session de lecture de 15, 30 ou 60 minutes classée pour toi. Tu la parcours une carte à la fois, et tu retournes travailler.

Par défaut, tout tourne sur ta machine : l'IA qui lit tes flux est le CLI Claude Code ou Codex que tu utilises déjà, sans clé d'IA en plus. Tu peux aussi héberger ta propre instance sur Vercel avec une base Turso pour t'en servir depuis ton téléphone : elle s'installe comme une app et seule ta passkey l'ouvre. Dans les deux cas, aucune donnée ne part vers un serveur à nous (il n'y en a pas).

## Fonctionnalités

- **Session** : une carte à la fois (article ou post X) avec un résumé, les points clés et pourquoi ça te concerne ; bouton « Suivant », raccourcis clavier et balayage sur mobile.
- **Liste** : tous les contenus dans un tableau compact, en onglets À lire · Pertinents · Sauvegardés · Tous · Masqués. Chaque en-tête de colonne trie ou filtre (score, recherche dans les titres avec `/`, source, catégorie, durée, date de réception). Une étincelle indique que le résumé IA est prêt ; un panneau d'aperçu et `j` `k` `e` `s` `o` au clavier.
- **Sauvegardés** : un marque-page (ou la touche `s`) garde un article ou un post X, lu ou non, dans son onglet ; la rétention ne les supprime jamais.
- **Masqués** : ce qui ne touche à aucun de tes sujets y va, avec la raison ; un clic ajoute la catégorie à tes sujets. Ils sont marqués comme lus au bout de 3 jours (réglable).
- **Nettoyer la file** : marque comme lus d'un coup les contenus sous un score, plus vieux que N jours ou d'un type, avec une annulation.
- **Mobile** : un balayage vers la gauche marque comme lu dans la liste ; en version hébergée, Octofeed s'installe comme une app (PWA) avec un écran hors ligne.
- **Moteurs de classement** : règles fixes, plus récents, [Jev](https://typesafe.ai/blog/introducing-system-one-models-and-jev), ton CLI local, ou Claude, OpenAI, Gemini et Mistral via leurs API. Si le moteur échoue, la session repasse sur les règles fixes.
- **Sources** : RSS/Atom/JSON Feed avec détection automatique, import et export OPML, filtres par mots-clés, poids et fréquence par source.
- **X** : comptes, listes ou tout ton fil d'abonnements via une instance [RSSHub](https://docs.rsshub.app) auto-hébergée ; Octofeed peut lancer RSSHub dans Docker pour toi. En version hébergée, ton Mac relaie X (voir plus bas).
- **Découverte de sources** : l'IA propose des sources proches de celles que tu apprécies, vérifie que chaque flux est vivant, et les sources adoptées passent deux semaines à l'essai avant que tu décides de les garder.
- **Matinale audio** : une dizaine de minutes sur les sujets du jour, écrites par ton IA et lues par une voix (celle de ton Mac, gratuite et hors ligne, ou OpenAI ou Gemini avec leur clé d'API), à écouter chapitre par chapitre depuis l'en-tête, sur toutes les pages, et préparées chaque matin à l'heure du brief. Avec OpenAI ou Gemini, choisis la voix de l'animateur et donne à chaque thème son chroniqueur (sécu, cloud, front…) ; plusieurs clés peuvent prendre le relais quand un quota est atteint.
- **Statistiques** : temps passé, série de jours, ce que tu lis et quel moteur de classement t'a le mieux servi.
- Interface en **français et en anglais**, thèmes clair et sombre.

## Fonctionnement

```
flux + X (RSSHub) ──► ingestion ──► tri ─────────────────────► classement ────► session
                      toutes les     score /100, catégorie,       règles, Jev,     15 / 30 / 60 min
                      5 min          bruit écarté (Jev, ou CLI)   ton CLI, API     résumés des 20 suivants (CLI)
```

- **L'ingestion** tourne tant que l'app est ouverte (au plus toutes les 5 minutes), 15 minutes avant l'heure de ton brief, ou via `octofeed sync` dans une tâche cron. Hébergée, une tâche planifiée Vercel s'en charge chaque matin.
- **Le tri** passe par Jev quand une clé est configurée (une fraction de seconde par contenu), sinon par ton IA. Un contenu qui ne touche à aucun de tes sujets est filtré : il reste visible dans Liste › Masqués, avec la raison.
- **Les résumés** ne sont écrits à l'avance que pour les 20 prochains contenus à lire ; les autres le sont quand tu les ouvres. Ils utilisent le modèle « rapide » de l'IA choisie : ton CLI (sans outils, sans fichiers de réglages, dans un dossier vide) ou [Vercel AI Gateway](https://vercel.com/docs/ai-gateway), indispensable une fois hébergé (par exemple `anthropic/claude-haiku-5.5`, quelques dollars par mois). Sur ton Mac, le CLI prend le relais si la clé manque ou si un appel échoue. Le contenu des flux est cloisonné comme donnée non fiable dans le prompt, jamais traité comme une instruction.
- **Le classement** passe par une seule interface `Ranker` : les moteurs sont interchangeables.

## Confidentialité et sécurité

- Local d'abord : un fichier SQLite dans `data/`, un serveur sur `127.0.0.1`. Hébergé : ta propre base Turso et ton propre projet Vercel.
- La version hébergée n'ouvre qu'avec ta passkey : la première se crée avec un code d'installation, les suivantes seulement une fois connecté. La session est un cookie signé ; les défis WebAuthn aussi, rien n'est gardé côté serveur.
- Les clés d'API viennent uniquement des variables d'environnement (`.env`). Les réglages montrent si chacune est définie, jamais la clé.
- Ton jeton de session X part directement à Docker pour RSSHub ; Octofeed ne le garde pas.
- La matinale audio est gardée 24 heures : sur ta machine (`data/matinal/`), ou dans ton store Vercel Blob privé une fois hébergé. Avec la voix OpenAI ou Gemini, le texte du script est envoyé à ce service pour être lu ; la voix du Mac fonctionne hors ligne.
- Le mode démo (`pnpm demo`) ne fait aucun appel externe.

## Prérequis

- Node.js 22.18 ou plus (les scripts exécutent le TypeScript directement) et pnpm (activé via corepack s'il manque)
- Le CLI [Claude Code](https://docs.anthropic.com/en/docs/claude-code) ou [Codex](https://github.com/openai/codex) déjà connecté, ou une clé [Vercel AI Gateway](https://vercel.com/docs/ai-gateway)
- Optionnel : Docker, pour X via RSSHub
- Optionnel : une clé d'API Jev, Claude, OpenAI, Gemini ou Mistral, pour s'en servir comme moteur de classement
- Optionnel, pour l'hébergement : un compte [Vercel](https://vercel.com) et un compte [Turso](https://turso.tech)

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
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | Base : fichier SQLite (`file:data/octofeed.db` par défaut) ou base Turso (`libsql://…` et son jeton) |
| `RSSHUB_URL` | Instance RSSHub pour X, `http://localhost:1200` par défaut |
| `TYPESAFE_API_KEY`, `AI_GATEWAY_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `MISTRAL_API_KEY` | Clés de Jev, du Gateway Vercel et des moteurs de classement |
| `GOOGLE_VOICE_BACKUP_KEYS`, `OPENAI_VOICE_BACKUP_KEYS` | Clés de secours des voix de la matinale, au format `Nom=clé,Autre=clé` |
| `OCTOFEED_ORIGIN`, `OCTOFEED_SESSION_SECRET`, `OCTOFEED_SETUP_CODE` | Version hébergée seulement : active la connexion par passkey (réservée à la tienne), signe la session, et autorise la création de la première passkey |
| `CRON_SECRET` | Version hébergée : le jeton que Vercel envoie aux tâches planifiées |
| `OCTOFEED_TIMEZONE` | Version hébergée : ton fuseau (`Europe/Paris`), Vercel tournant en UTC |
| `BLOB_READ_WRITE_TOKEN` | Store Vercel Blob de l'audio de la matinale ; aussi dans le `.env` du Mac pour qu'il lise les mêmes matinales |
| `OCTOFEED_HOSTED_URL` | Sur le Mac, l'adresse de ta version hébergée, pour `octofeed relay` |

## X via RSSHub

X n'a pas d'API gratuite pour lire un fil, donc Octofeed le lit via RSSHub, qui utilise ta session X.

1. Réglages › Sources › Connexion à X : colle ton cookie `auth_token` (l'écran explique où le trouver) et clique sur **Lancer RSSHub**. Octofeed démarre le conteneur `octofeed-rsshub`, qui n'écoute que sur `127.0.0.1`.
2. Ajoute des comptes (`https://x.com/<compte>`), des listes, ou **ton fil d'abonnements** en un clic.

Préfère un compte X secondaire : X peut limiter les comptes qui lisent beaucoup par ce biais.

## Héberger sur Vercel (optionnel)

Pour lire depuis ton téléphone, héberge ta propre instance. Ton Mac et Vercel partagent la même base Turso.

1. **Base Turso** : crée-la (`turso db create octofeed`) et copie-y ta base locale si tu veux garder ton historique. Mets `DATABASE_URL=libsql://…` et `DATABASE_AUTH_TOKEN` dans ton `.env` : ton Mac l'utilise aussi.
2. **Projet Vercel** : `vercel link`, puis ajoute les variables de production : `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `AI_GATEWAY_API_KEY` (et `TYPESAFE_API_KEY` pour Jev), `OCTOFEED_ORIGIN` (l'adresse du site), `OCTOFEED_SESSION_SECRET` (`openssl rand -hex 32`), `OCTOFEED_SETUP_CODE` et `CRON_SECRET`.
3. **Déploiement** : `vercel deploy --prod`. Le build Vercel passe par Nitro (fonctions à Francfort) ; le build local ne change pas.
4. **Première connexion** : ouvre le site, saisis le code d'installation et crée ta passkey. Choisis ensuite « Vercel AI Gateway » dans Réglages › IA & Jev.
5. **Sur ton téléphone** : Safari › Partager › « Sur l'écran d'accueil », ou Chrome › « Installer l'application ».

La tâche planifiée `/api/cron/daily` tourne chaque matin (5 h UTC) : nettoyage, flux RSS, tri, résumés, session du jour et suggestions de sources. `/api/cron/matinal` passe toutes les heures : il supprime les matinales de plus de 24 heures et, à l'heure du brief, prépare celle du jour avec une voix Gemini ou OpenAI (ajoute leurs clés aux variables Vercel). L'audio va dans un store [Vercel Blob](https://vercel.com/docs/vercel-blob) privé (`vercel blob create-store … --access private`), lu à travers la connexion par passkey ; ton Mac le lit aussi avec `BLOB_READ_WRITE_TOKEN` et ne prépare plus de matinale de son côté.

### X dans la version hébergée

Vercel ne peut pas joindre le RSSHub de ton Mac. C'est la page Octofeed ouverte sur ton Mac (Chrome ou Firefox ; Safari bloque l'accès à `localhost`) qui récupère les flux X et les envoie à ton instance, toutes les 5 minutes.

```bash
octofeed relay start    # RSSHub en arrière-plan, ouvert à OCTOFEED_HOSTED_URL (--replace pour remplacer un autre conteneur)
octofeed relay status   # conteneur, jeton X, et si le site hébergé peut le lire
```

Dans l'en-tête de la version hébergée, le bouton 𝕏 montre si X est à jour (point vert, ambre ou rouge) et l'état du relais dans ce navigateur.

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
- SQLite via libSQL et [Drizzle ORM](https://orm.drizzle.team), en local ou sur [Turso](https://turso.tech)
- Hébergement sur [Vercel](https://vercel.com) via [Nitro](https://nitro.build), passkeys avec [SimpleWebAuthn](https://simplewebauthn.dev)
- [AI SDK](https://ai-sdk.dev) avec les providers des CLI Claude Code et Codex, Vercel AI Gateway, et ceux d'Anthropic, OpenAI, Google et Mistral
- [Jev](https://typesafe.ai) via `@typesafe-ai/sdk`
- Vitest et Testing Library

## Structure du projet

```
src/
  start.ts             middleware : connexion par passkey une fois hébergé
  routes/              une route par écran ; chaque loader appelle une server function
  components/          un dossier par écran, ui/ pour les composants partagés
  server/
    *.functions.ts     server functions (validées avec zod)
    ingest/            flux, X via RSSHub, analyse IA
    ranking/           moteurs de classement derrière l'interface Ranker
    discovery/         suggestions de sources et périodes d'essai
    ai/                modèles (CLI, Gateway) et prompts
    auth/              passkeys et session signée de la version hébergée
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
- Une matinale hébergée avec la voix du Mac (aujourd'hui, seules les voix Gemini et OpenAI tournent en ligne)

## Licence

[MIT](LICENSE)
