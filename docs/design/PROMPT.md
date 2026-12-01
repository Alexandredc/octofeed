Tu vas implémenter Octofeed à partir du kit de design dans `docs/design/`. Lis d'abord `CLAUDE.md`, puis `docs/design/README.md`, puis les specs dans l'ordre.

Procède par étapes et arrête-toi à la fin de chacune pour que je valide (lance l'app, fais une capture, liste ce qui reste).

1. **Socle** : projet TanStack Start + TypeScript strict, Tailwind v4, shadcn/ui. Intègre `tokens.css`, la police Geist, le logo (`design/logo/`, favicon compris), l'i18n fr/en avec les fichiers `reference/i18n/`. Crée l'en-tête commun et les 4 routes vides (`/session`, `/list`, `/stats`, `/settings`) + `/onboarding`.
2. **Données de démo** : schéma Drizzle sur SQLite (libSQL) à partir de `reference/types.ts`, seed avec `reference/mock-data.ts`. Ajoute un mode démo (`pnpm demo`) sans appel externe.
3. **Session** (`specs/01-session.md`) : une carte à la fois, carte article et carte X, barre de progression segmentée, actions, raccourcis clavier, choix 15/30/60 min. Implémente `RulesRanker` (règles fixes) d'abord.
4. **Liste** (`specs/02-list.md`).
5. **Réglages** (`specs/04-settings.md`), en commençant par Sources.
6. **Onboarding** (`specs/05-onboarding.md`).
7. **Statistiques** (`specs/03-stats.md`) à partir des actions enregistrées.
8. **Ingestion et IA** : récupération RSS/Atom/JSON Feed, RSSHub pour X, résumé + catégorie + score par l'IA (fournisseurs AI SDK), brief du jour.
9. **Jev** (`specs/07-ranking-jev.md`) : `JevRanker` derrière l'interface `Ranker`, avec repli automatique sur les règles.
10. **Responsive** (`specs/06-responsive.md`) et passe d'accessibilité.

Compare chaque écran à la maquette en ligne (lien dans le README) et au fichier `.dc.html` correspondant dans `docs/design/mockups/`. Si une spec contredit la maquette, demande-moi.
