# 04 — Réglages

Maquette : `mockups/Settings.dc.html`. Navigation verticale à gauche (220 px) ; en mobile, onglets horizontaux qui défilent.

## Général
- Durée de session par défaut : 15 / 30 / 60 min.
- Heure du brief (synchro lancée 15 min avant), jours.
- **Langue de l'interface** : Français / English.
- **Langue des résumés et du brief** : identique à l'interface / français / anglais / langue d'origine.
- Thème : système / clair / sombre.

## Sources (l'écran le plus complet, mais sobre)
- En-tête : « 8 actives sur 9 · 1 en erreur · dernière synchro 07:12 » + Importer OPML, Exporter OPML, « + Ajouter une source ».
- Panneau d'ajout : URL → « Détecter » (découverte auto du flux : site, RSS, Atom, JSON Feed, liste X, newsletter par adresse dédiée). Pas de choix de catégorie : « Catégories déduites par l'IA, article par article ». Fréquence et poids.
- Filtre texte + onglets Toutes / RSS / X / Newsletters.
- Groupes par type (Flux RSS & Atom, Comptes et listes X, Newsletters). Ligne : interrupteur, icône grise (initiale), nom + URL en mono, 2 catégories IA principales en texte gris, poids en texte, nombre de contenus sur 7 j, statut (point coloré + texte, rouge seulement pour Erreur).
- Panneau de détail : statut, message d'erreur (bordure rouge claire, pas d'aplat), **répartition des catégories déduites par l'IA sur les 30 derniers contenus** + option « Forcer une catégorie pour toute la source », fréquence, poids (Réduit / Normal / Boost : ±10 pts), filtres par mots-clés (garder si / ignorer si), texte complet pour les flux tronqués, toujours inclure dans le brief, ignorer reposts et réponses (X), histogramme 14 jours en gris, Synchroniser, Supprimer.
- Bloc Connexion à X : méthode (RSSHub auto-hébergé / API X payante), URL de l'instance, listes suivies, regrouper les threads, suivre les liens cités.

## IA & Jev
Fournisseur, modèle rapide (résumé + note de chaque contenu), modèle du brief, **Classement des sessions** (Jev / Règles fixes / Modèle IA choisi / Plus récents), repli automatique sur les règles fixes.

## Score & intérêts
Poids des 4 critères (40/25/20/15), sujets suivis ou prioritaires.

## Brief, Données, À propos
Dossier de la base, rétention, export (OPML + JSON), version, licence, lien GitHub.
