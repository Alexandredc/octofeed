# 02 — Liste ultra condensée

Maquette : `mockups/ListView.dc.html`.

- Barre d'outils : titre « Tous les contenus » (18 px), recherche (max 320 px), filtre Tout / Articles / X, compteur à droite.
- Tableau dans une carte bordée, rayon 12, défilement horizontal sous 760 px.
- En-tête de colonnes 32 px, 11 px majuscules grises : (point) · Score · Titre · Source · Catégorie · Durée · Reçu.
- **Une ligne = 34 px**, 13 px, séparateur #F4F4F5 :
  - point bleu 7 px si le contenu est dans la session du jour ;
  - score en chiffre seul : vert #15803D ≥ 80, noir 50–79, gris #A1A1AA < 50 (détail en info-bulle) ;
  - titre sur une ligne avec ellipse, poids 500 ;
  - source (« X · @handle » pour X), catégorie en texte gris, durée et date alignées à droite en chiffres tabulaires.
- Lignes traitées à 50 % d'opacité.
- Clavier : j/k pour naviguer, Entrée pour ouvrir, e pour marquer lu.
- Tri par défaut : l'ordre du moteur de classement choisi dans les Réglages.
