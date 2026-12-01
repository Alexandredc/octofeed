# 07 — Classement des sessions (Jev et alternatives)

Tous les moteurs implémentent `Ranker.plan()` (voir `reference/types.ts`) et renvoient un `SessionPlan` : contenus ordonnés dont la somme des durées tient dans la session, plus une raison courte par contenu (affichée « Pourquoi en #n »).

| Moteur | Comportement attendu |
|---|---|
| `jev` | Jev (TypeSafe AI) note chaque contenu sur l'urgence, l'adéquation aux sujets prioritaires et la valeur du format ; le code combine ces notes et remplit la session. Voir « Intégration Jev » plus bas. |
| `rules` | Tri par score décroissant, puis remplissage glouton jusqu'à la durée. Aucun appel réseau. Sert de repli. |
| `llm` | Le modèle choisi reçoit le profil + les résumés (cloisonnés comme données), renvoie un ordre et une raison par contenu. |
| `recent` | Plus récents d'abord, sans tenir compte du score. |

Règle de repli : si `jev` échoue ou dépasse un délai, utiliser `rules` et l'indiquer discrètement dans la ligne d'info de la session.

Les votes « plus / moins comme ça » et les actions (résumé suffisant, lu en entier, passé) alimentent le profil d'intérêts.

## Intégration Jev

Jev est un modèle « System One » de TypeSafe AI (https://docs.typesafe.ai). Il ne génère pas de texte et ne sait pas trier une liste : il répond à des questions typées (`score`, `choice`, `noul`) posées sur un état, avec probabilités et confiance. Le classement se construit donc dans le code.

- SDK : `@typesafe-ai/sdk` (Node ≥ 22, ESM). Clé dans `TYPESAFE_API_KEY` (`.env`). Modèle `jev-latest`.
- Un appel `client.systemOne({ state, questions })` **par contenu**, en parallèle avec une concurrence limitée (~8). `state` = profil (contexte, sujets suivis et prioritaires) + le contenu (titre, résumé, catégorie, format, durée), cloisonné comme donnée.
- Questions posées par contenu :
  - `urgency` (`score`, 4 niveaux) : à lire aujourd'hui ? (faille de sécurité, rupture de version, incident…)
  - `fit` (`score`, 5 niveaux) : adéquation aux sujets prioritaires puis suivis.
  - `depth` (`noul`) : contenu long qui mérite d'être lu en entier.
- Combinaison (dans le code) : contenus avec `urgency` haute et confiance suffisante en tête ; ensuite tri par `fit` pondéré par le score IA /100 ; les contenus `depth` élevés passent en fin de session. Remplissage glouton jusqu'à la durée choisie.
- « Pourquoi en #n » : généré dans le code à partir de la dimension dominante, avec des gabarits i18n (ex. « Urgent : sécurité », « Sujet prioritaire : IA »). Jev ne renvoie aucune phrase.
- Délai global de 10 s ; en cas d'erreur, de 429 persistant ou de délai dépassé, repli sur `rules` (si `rankerFallbackToRules`).
- Coût indicatif : ~500 tokens × 150 contenus ≈ 75k tokens d'entrée par session, à 0,042 $ / Mtok : négligeable.
