# 03 — Statistiques

Maquette : `mockups/Stats.dc.html`. Période : 7 / 30 / 90 jours (dans l'en-tête).

1. **4 chiffres clés** (grille auto-fit, cartes) : sessions terminées / jours de la période + série en cours ; durée moyenne vs durée choisie ; contenus traités par session ; part des contenus lus en entier qui étaient dans le top 3 du moteur.
2. **Minutes par jour** : barres (une par jour), ligne pointillée grise = durée de session, dernier jour en bleu nuit, jours sans session en gris clair.
3. **Ce que tu fais des contenus** : barre empilée + légende (Résumé suffisant / Lu en entier / Gardé / Passé) et une phrase d'explication.
4. **Quand tu fais ta veille** : grille heures × jours, 5 nuances de bleu.
5. **Temps par catégorie** : barres horizontales bleues, minutes à droite.
6. **Sources** : tableau Reçus · Traités · Lus en entier % · Score moyen.
7. **Ce que l'IA remarque** : 3–4 suggestions actionnables (ex. réduire le poids d'une source souvent passée, passer un sujet en prioritaire, débordement le lundi).

Toutes les valeurs viennent des actions enregistrées (`Item.action`, `actedAt`) et des plans de session.
