// Demo content from the design mockups (docs/design/reference/mock-data.ts), in French and English.
// Generated once from the kit, then maintained here.
import type { DemoItem } from './demo-types.ts'

export const DEMO_ITEMS: DemoItem[] = [
  {
    "id": "a1",
    "kind": "article",
    "source": "Simon Willison",
    "category": "ia",
    "readingMinutes": 7,
    "ageHours": 2,
    "breakdown": {
      "relevance": 38,
      "novelty": 22,
      "signal": 18,
      "density": 14
    },
    "fr": {
      "title": "Agents de code : les patterns de sandboxing qui tiennent en production",
      "tldr": "Tour d’horizon des approches d’isolation (conteneurs éphémères, permissions par outil, allowlists réseau) et de leurs limites concrètes.",
      "whyForYou": "Colle à tes sujets suivis (agents, Claude Code, sécurité d’exécution) et le contenu est dense.",
      "keyPoints": [
        "Un conteneur jetable par tâche limite l’effet d’une commande dangereuse.",
        "Lecture, écriture, réseau et shell sont des droits séparés, accordés au moment où ils servent.",
        "Allowlist réseau plutôt que blocklist : tout ce qui n’est pas autorisé échoue vite.",
        "Le contenu lu par l’agent est une donnée, jamais une instruction."
      ]
    },
    "en": {
      "title": "Coding agents: sandboxing patterns that hold up in production",
      "tldr": "A tour of isolation approaches (ephemeral containers, per-tool permissions, network allowlists) and their real limits.",
      "whyForYou": "Matches your tracked topics (agents, Claude Code, execution security) and it is dense.",
      "keyPoints": [
        "One throwaway container per task limits the blast radius of a bad command.",
        "Read, write, network and shell are separate rights, granted when needed.",
        "Network allowlist rather than blocklist: anything not allowed fails fast.",
        "What the agent reads is data, never an instruction."
      ]
    }
  },
  {
    "id": "a2",
    "kind": "x",
    "source": "@platform_eng",
    "category": "cloud",
    "readingMinutes": 3,
    "ageHours": 5,
    "breakdown": {
      "relevance": 37,
      "novelty": 21,
      "signal": 16,
      "density": 12
    },
    "fr": {
      "title": "Thread : migrer des workers longs vers Cloud Run jobs, retours après six mois",
      "tldr": "Découpage en étapes idempotentes, reprise sur erreur, et comparaison des coûts avec des instances toujours allumées.",
      "whyForYou": "GCP et orchestration de workflows : très proche de ton stack.",
      "keyPoints": [
        "Chaque étape doit pouvoir être rejouée sans effet de bord.",
        "L’état vit dans la base, pas dans le worker.",
        "Le coût baisse surtout quand la charge est irrégulière."
      ]
    },
    "en": {
      "title": "Thread: moving long-running workers to Cloud Run jobs, six months in",
      "tldr": "Idempotent steps, retry on failure, and a cost comparison with always-on instances.",
      "whyForYou": "GCP and workflow orchestration: very close to your stack.",
      "keyPoints": [
        "Every step must be safe to replay.",
        "State lives in the database, not the worker.",
        "Savings come mostly from irregular load."
      ]
    },
    "thread": {
      "fr": {
        "post": "On a migré nos workers longs vers des jobs Cloud Run il y a six mois. Ce qu’on referait, ce qu’on éviterait : un thread.",
        "conversationSummary": "L’auteur et deux SRE s’accordent sur l’idempotence ; désaccord sur le coût réel quand les jobs sont très fréquents.",
        "replies": [
          {
            "handle": "@platform_eng",
            "text": "Règle n°1 : chaque étape doit pouvoir être rejouée. On stocke l’état dans Postgres, jamais dans le worker.",
            "role": "author"
          },
          {
            "handle": "@sre_lena",
            "text": "Même conclusion chez nous. Par contre, attention au démarrage à froid si les jobs tournent toutes les minutes.",
            "role": "reply"
          },
          {
            "handle": "@platform_eng",
            "text": "Vrai : sous un certain rythme, une instance minimale coûte moins cher. On l’a mesuré job par job.",
            "role": "author"
          }
        ]
      },
      "en": {
        "post": "We moved our long-running workers to Cloud Run jobs six months ago. What we would do again, what we would avoid: a thread.",
        "conversationSummary": "The author and two SREs agree on idempotency; they disagree on the real cost when jobs run very often.",
        "replies": [
          {
            "handle": "@platform_eng",
            "text": "Rule #1: every step must be replayable. We keep state in Postgres, never in the worker.",
            "role": "author"
          },
          {
            "handle": "@sre_lena",
            "text": "Same conclusion here. But watch out for cold starts if jobs run every minute.",
            "role": "reply"
          },
          {
            "handle": "@platform_eng",
            "text": "True: below a certain rate, a minimum instance is cheaper. We measured it job by job.",
            "role": "author"
          }
        ]
      }
    }
  },
  {
    "id": "a3",
    "kind": "article",
    "source": "Postgres Weekly",
    "category": "data",
    "readingMinutes": 9,
    "ageHours": 9,
    "breakdown": {
      "relevance": 36,
      "novelty": 24,
      "signal": 12,
      "density": 12
    },
    "fr": {
      "title": "Postgres 18 : ce que l’I/O asynchrone change pour les lectures lourdes",
      "tldr": "Explication du nouveau sous-système d’I/O, des paramètres à régler et des cas où le gain reste faible.",
      "whyForYou": "Postgres en production chez toi, et sujet encore peu couvert dans tes lectures.",
      "keyPoints": [
        "Gain net sur les scans séquentiels et les vacuums.",
        "Peu d’effet sur les petites requêtes servies par index.",
        "Quelques paramètres à revoir après la mise à jour."
      ]
    },
    "en": {
      "title": "Postgres 18: what async I/O changes for heavy reads",
      "tldr": "How the new I/O subsystem works, which settings to tune, and when the gain stays small.",
      "whyForYou": "Postgres in production for you, and a topic you have read little about.",
      "keyPoints": [
        "Clear gains on sequential scans and vacuum.",
        "Little effect on small indexed queries.",
        "A few settings to review after upgrading."
      ]
    }
  },
  {
    "id": "a4",
    "kind": "article",
    "source": "Hacker News",
    "category": "tooling",
    "readingMinutes": 5,
    "ageHours": 6,
    "breakdown": {
      "relevance": 30,
      "novelty": 20,
      "signal": 16,
      "density": 10
    },
    "fr": {
      "title": "Show HN : un moteur de workflows durables minimaliste en TypeScript",
      "tldr": "Alternative légère aux moteurs de durable execution ; discussion nourrie sur les retries et la gestion de l’état.",
      "whyForYou": "Comparable à Inngest, et les commentaires HN apportent des retours terrain.",
      "keyPoints": [
        "Journal d’événements comme unique source de vérité.",
        "Retries avec backoff définis par étape.",
        "Les commentaires pointent les limites en cas de forte concurrence."
      ]
    },
    "en": {
      "title": "Show HN: a minimal durable workflow engine in TypeScript",
      "tldr": "A lightweight alternative to durable execution engines; rich discussion on retries and state.",
      "whyForYou": "Comparable to Inngest, and the HN comments bring field experience.",
      "keyPoints": [
        "An event log as the single source of truth.",
        "Per-step retries with backoff.",
        "Comments point out limits under heavy concurrency."
      ]
    }
  },
  {
    "id": "a5",
    "kind": "x",
    "source": "@frontend_notes",
    "category": "front",
    "readingMinutes": 2,
    "ageHours": 3,
    "breakdown": {
      "relevance": 18,
      "novelty": 22,
      "signal": 13,
      "density": 8
    },
    "fr": {
      "title": "Les View Transitions entre pages sont utilisables partout : démo et pièges",
      "tldr": "Courte démo avec les cas qui cassent (scroll, focus, contenus lourds).",
      "whyForYou": "Intéressant, mais hors de tes priorités du moment.",
      "keyPoints": [
        "Fonctionne sans framework.",
        "Attention au focus clavier après transition.",
        "Désactiver pour les utilisateurs qui réduisent les animations."
      ]
    },
    "en": {
      "title": "Cross-document View Transitions work everywhere now: demo and pitfalls",
      "tldr": "A short demo with the cases that break (scroll, focus, heavy content).",
      "whyForYou": "Interesting, but outside your current priorities.",
      "keyPoints": [
        "Works without a framework.",
        "Watch keyboard focus after a transition.",
        "Disable for users who reduce motion."
      ]
    },
    "thread": {
      "fr": {
        "post": "Les View Transitions entre pages marchent maintenant partout. Petite démo, et les trois pièges qu’on a rencontrés.",
        "conversationSummary": "Retours positifs ; un point d’attention sur le focus clavier après la transition.",
        "replies": [
          {
            "handle": "@frontend_notes",
            "text": "Piège n°1 : le focus n’est pas replacé automatiquement.",
            "role": "author"
          },
          {
            "handle": "@a11y_paul",
            "text": "Pensez aussi à couper les animations pour qui les réduit dans son système.",
            "role": "reply"
          }
        ]
      },
      "en": {
        "post": "Cross-document View Transitions now work everywhere. A small demo, and the three pitfalls we hit.",
        "conversationSummary": "Positive feedback; one caution about keyboard focus after the transition.",
        "replies": [
          {
            "handle": "@frontend_notes",
            "text": "Pitfall #1: focus is not restored automatically.",
            "role": "author"
          },
          {
            "handle": "@a11y_paul",
            "text": "Also remember to turn animations off for people who reduce motion.",
            "role": "reply"
          }
        ]
      }
    }
  },
  {
    "id": "a6",
    "kind": "article",
    "source": "The Pragmatic Engineer",
    "category": "orga",
    "readingMinutes": 12,
    "ageHours": 11,
    "breakdown": {
      "relevance": 34,
      "novelty": 18,
      "signal": 10,
      "density": 9
    },
    "fr": {
      "title": "Comment les équipes revoient leurs entretiens techniques à l’ère des assistants IA",
      "tldr": "Plusieurs formats testés : pair programming avec IA autorisée, revue de code, discussion d’architecture.",
      "whyForYou": "Lié à ton chantier sur les entretiens techniques, mais long.",
      "keyPoints": [
        "L’IA autorisée déplace l’évaluation vers le jugement.",
        "La revue de code d’une PR générée devient un exercice courant.",
        "Les exercices d’algorithmie classiques reculent."
      ]
    },
    "en": {
      "title": "How teams are rethinking technical interviews in the age of AI assistants",
      "tldr": "Several formats tried: pairing with AI allowed, code review, architecture discussion.",
      "whyForYou": "Related to your interview redesign work, but long.",
      "keyPoints": [
        "Allowing AI shifts the evaluation towards judgement.",
        "Reviewing an AI-generated PR is becoming a common exercise.",
        "Classic algorithm puzzles are fading."
      ]
    }
  },
  {
    "id": "a7",
    "kind": "article",
    "source": "Google Cloud Blog",
    "category": "cloud",
    "readingMinutes": 6,
    "ageHours": 14,
    "breakdown": {
      "relevance": 30,
      "novelty": 10,
      "signal": 8,
      "density": 10
    },
    "fr": {
      "title": "Memorystore : nouveautés sur la haute disponibilité et la mise à l’échelle",
      "tldr": "Annonce produit avec les nouvelles options de configuration.",
      "whyForYou": "Produit que tu utilises, mais annonce marketing peu technique.",
      "keyPoints": [
        "Nouvelles options de réplication.",
        "Mise à l’échelle avec moins d’interruption.",
        "Peu de détails sur les limites."
      ]
    },
    "en": {
      "title": "Memorystore: what is new for high availability and scaling",
      "tldr": "A product announcement with the new configuration options.",
      "whyForYou": "A product you use, but a light marketing post.",
      "keyPoints": [
        "New replication options.",
        "Scaling with less downtime.",
        "Few details on limits."
      ]
    }
  },
  {
    "id": "a8",
    "kind": "x",
    "source": "@secu_daily",
    "category": "secu",
    "readingMinutes": 2,
    "ageHours": 1,
    "breakdown": {
      "relevance": 32,
      "novelty": 22,
      "signal": 15,
      "density": 5
    },
    "fr": {
      "title": "Nouvelle vague de paquets npm compromis : vérifiez vos lockfiles",
      "tldr": "Liste des paquets touchés et commande pour auditer un projet rapidement.",
      "whyForYou": "Impact potentiel direct sur tes dépendances : à traiter vite.",
      "keyPoints": [
        "Vérifier les lockfiles des projets actifs.",
        "Bloquer les scripts d’installation par défaut.",
        "Surveiller les publications récentes des dépendances critiques."
      ]
    },
    "en": {
      "title": "New wave of compromised npm packages: check your lockfiles",
      "tldr": "The affected packages and a command to audit a project quickly.",
      "whyForYou": "Possible direct impact on your dependencies: act fast.",
      "keyPoints": [
        "Check lockfiles on active projects.",
        "Block install scripts by default.",
        "Watch recent releases of critical dependencies."
      ]
    },
    "thread": {
      "fr": {
        "post": "Nouvelle vague de paquets npm compromis ce matin. Vérifiez vos lockfiles avant tout npm install.",
        "conversationSummary": "Liste des paquets touchés publiée dans le thread ; consensus sur le blocage des scripts d’installation par défaut.",
        "replies": [
          {
            "handle": "@secu_daily",
            "text": "Les versions compromises exécutent un script à l’installation. La liste complète est dans le lien.",
            "role": "author"
          },
          {
            "handle": "@maintainer_js",
            "text": "Désactiver les scripts d’installation par défaut règle la majorité des cas.",
            "role": "reply"
          }
        ]
      },
      "en": {
        "post": "New wave of compromised npm packages this morning. Check your lockfiles before any npm install.",
        "conversationSummary": "The affected packages are listed in the thread; consensus on blocking install scripts by default.",
        "replies": [
          {
            "handle": "@secu_daily",
            "text": "Compromised versions run a script at install time. Full list at the link.",
            "role": "author"
          },
          {
            "handle": "@maintainer_js",
            "text": "Disabling install scripts by default covers most cases.",
            "role": "reply"
          }
        ]
      }
    }
  },
  {
    "id": "a9",
    "kind": "article",
    "source": "Hacker News",
    "category": "ia",
    "readingMinutes": 8,
    "ageHours": 12,
    "breakdown": {
      "relevance": 22,
      "novelty": 10,
      "signal": 12,
      "density": 3
    },
    "fr": {
      "title": "Benchmark de modèles open-weight sur des tâches de refactoring",
      "tldr": "Comparaison sur un jeu de tâches maison, résultats contestés dans les commentaires.",
      "whyForYou": "Méthodologie jugée fragile : à survoler.",
      "keyPoints": [
        "Jeu de tâches non publié.",
        "Écarts faibles entre les modèles du haut du classement.",
        "Critiques sur la reproductibilité."
      ]
    },
    "en": {
      "title": "Benchmark: open-weight models on refactoring tasks",
      "tldr": "A comparison on an in-house task set; results disputed in the comments.",
      "whyForYou": "Methodology judged weak: skim it.",
      "keyPoints": [
        "Task set not published.",
        "Small gaps among the top models.",
        "Reproducibility concerns."
      ]
    }
  },
  {
    "id": "a10",
    "kind": "article",
    "source": "Lobsters",
    "category": "front",
    "readingMinutes": 4,
    "ageHours": 16,
    "breakdown": {
      "relevance": 12,
      "novelty": 5,
      "signal": 10,
      "density": 8
    },
    "fr": {
      "title": "Pourquoi j’ai abandonné le CSS-in-JS (encore)",
      "tldr": "Billet d’opinion, arguments déjà connus.",
      "whyForYou": "Proche de contenus que tu as déjà lus.",
      "keyPoints": [
        "Coût au runtime.",
        "Complexité avec le rendu serveur.",
        "Retour vers des feuilles de style utilitaires."
      ]
    },
    "en": {
      "title": "Why I gave up on CSS-in-JS (again)",
      "tldr": "An opinion piece with familiar arguments.",
      "whyForYou": "Close to things you have already read.",
      "keyPoints": [
        "Runtime cost.",
        "Complexity with server rendering.",
        "Back to utility stylesheets."
      ]
    }
  },
  {
    "id": "a11",
    "kind": "x",
    "source": "@ml_papers",
    "category": "ia",
    "readingMinutes": 3,
    "ageHours": 7,
    "breakdown": {
      "relevance": 10,
      "novelty": 8,
      "signal": 7,
      "density": 3
    },
    "fr": {
      "title": "Classement hebdo des papiers IA les plus partagés",
      "tldr": "Agrégat de liens sans analyse.",
      "whyForYou": "Peu de valeur ajoutée par rapport au brief.",
      "keyPoints": [
        "Liste de liens.",
        "Pas de résumé.",
        "Redondant avec tes autres sources."
      ]
    },
    "en": {
      "title": "Weekly ranking of the most shared AI papers",
      "tldr": "A list of links without analysis.",
      "whyForYou": "Little added value compared with the brief.",
      "keyPoints": [
        "A list of links.",
        "No summary.",
        "Overlaps your other sources."
      ]
    },
    "thread": {
      "fr": {
        "post": "Les papiers IA les plus partagés de la semaine, en une liste.",
        "conversationSummary": "Pas de discussion notable.",
        "replies": []
      },
      "en": {
        "post": "The most shared AI papers of the week, in one list.",
        "conversationSummary": "No notable discussion.",
        "replies": []
      }
    }
  },
  {
    "id": "a12",
    "kind": "article",
    "source": "Hacker News",
    "category": "tooling",
    "readingMinutes": 6,
    "ageHours": 18,
    "breakdown": {
      "relevance": 5,
      "novelty": 3,
      "signal": 4,
      "density": 3
    },
    "fr": {
      "title": "Dix extensions d’éditeur indispensables",
      "tldr": "Liste générique.",
      "whyForYou": "Contenu générique, faible densité.",
      "keyPoints": [
        "Liste sans critère.",
        "Extensions déjà connues.",
        "Pas de retour d’usage."
      ]
    },
    "en": {
      "title": "Ten must-have editor extensions",
      "tldr": "A generic list.",
      "whyForYou": "Generic content, low density.",
      "keyPoints": [
        "No selection criteria.",
        "Well-known extensions.",
        "No usage feedback."
      ]
    }
  }
]
