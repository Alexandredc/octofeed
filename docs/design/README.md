# Octofeed — kit d'export pour Claude Code

Ce kit permet à Claude Code d'implémenter Octofeed à partir des maquettes validées.

## Contenu

| Dossier / fichier | Rôle |
|---|---|
| `CLAUDE.md` | Contexte projet, stack, règles de design et conventions. À placer à la racine du repo. |
| `PROMPT.md` | Le premier message à donner à Claude Code, avec le plan d'implémentation par étapes. |
| `design/tokens.css` | Variables shadcn/ui + Tailwind v4 (clair et sombre), couleurs de score, statuts, catégories. |
| `design/logo/` | Logo Dôme en SVG : symbole seul, icône d'app sombre et claire, favicon. |
| `specs/` | Une spec par écran : structure, composants shadcn, états, interactions, textes. |
| `reference/types.ts` | Modèle de domaine proposé (sources, contenus, score, session, rankers). |
| `reference/mock-data.ts` | Les contenus de démo des maquettes (FR + traductions EN). |
| `reference/i18n/` | Libellés d'interface en `fr.json` et `en.json`. |
| `mockups/` | Le code source des maquettes (`.dc.html`). Référence visuelle seulement : ce n'est pas du code à réutiliser. |

## Utilisation

1. Crée le repo et copie le kit dans `docs/design/` (ou à la racine).
2. Déplace `CLAUDE.md` à la racine du repo.
3. Ouvre Claude Code dans le repo et colle le contenu de `PROMPT.md`.
4. Garde la maquette en ligne ouverte à côté pour comparer : https://claude.ai/artifact/YYp4oDQFAcLUUMaUHEnw9d

## À trancher avant de coder

- **Jev** : le kit le traite comme un moteur de décision branché derrière l'interface `Ranker`, avec repli sur des règles fixes. Son API réelle reste à préciser dans `specs/07-ranking-jev.md`.
- **Logo X** : utiliser l'asset officiel du kit de marque X (emplacement prévu dans la carte X).
- **Licence open source** : à choisir (le texte « [À DÉFINIR] » apparaît dans Réglages › À propos).
