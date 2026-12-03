# Liste — filtres intégrés à l'en-tête du tableau

Maquette en ligne : https://claude.ai/artifact/YYp4oDQFAcLUUMaUHEnw9d#artboard-ListTableFilters
Source de la maquette : `mockup/ListTableFilters.dc.html` (référence visuelle, interactive).

## Principe
Les filtres ne sont plus dans une barre au-dessus du tableau : **chaque en-tête de colonne est son propre filtre**. Au-dessus du tableau, il ne reste que les vues.

## Au-dessus du tableau
- Titre « Contenus » (26 px, gras) et onglets **À lire · Pertinents · Tous · Masqués** avec compteurs (onglet actif : souligné 2 px `--primary`, compteur en pastille `--brand-soft`).
- À droite : « N filtres actifs · Tout effacer » (seulement si au moins un filtre), puis le bouton **« Nettoyer la file »** (contour, icône gomme + texte).

## En-tête du tableau (hauteur 48 px, fond très légèrement teinté)
| Colonne | Largeur | Clic sur l'en-tête |
|---|---|---|
| Score | 92 px | Trier (meilleurs d'abord) · score minimum en pastilles : Tous, ≥ 50, 60, 70, 80 |
| Titre | reste | Pas de menu : **champ de recherche dans l'en-tête** (« Titre — rechercher… », raccourci `/`), fond gris clair, bleu clair quand rempli |
| Source | 190 px | En haut : Tout / Articles / X ; puis sources à cocher avec compteur. Comptes X = avatar rond noir, flux = pastille carrée grise. Champ de recherche au-delà de ~8 sources |
| Catégorie | 170 px | Catégories à cocher avec pastille de couleur et compteur |
| Durée | 104 px, aligné à droite | Trier (plus courts d'abord) · durée maximum : Toutes, ≤ 2, 5, 10 min |
| Reçu | 118 px, aligné à droite | Trier (plus récents d'abord) · période : Toutes, 24 h, 3 jours, 7 jours |

## États d'un en-tête
- **Repos** : libellé 12 px, petites capitales, gris ; flèche ↕ estompée si la colonne est triable, entonnoir sinon.
- **Survol / menu ouvert** : le bouton prend un fond blanc et un contour fin.
- **Filtre actif** : la cellule entière passe en `--brand-soft`, le libellé en `--brand-soft-foreground`, et un badge plein `--primary` résume le filtre (« 2 », « X · 1 », « ≥ 70 », « ≤ 5 », « 24 h »).
- **Colonne triée** : la flèche devient ↑ ou ↓ en `--primary` ; `aria-sort` renseigné.

## Lignes
44 px. Score en pastille à contour (≥ 80 : contour plein bleu + fond bleu clair ; 50–79 : contour bleu clair ; < 50 : gris). Étincelle bleue devant le titre des contenus pertinents. Survol : fond gris très léger ; clic : ouvre le contenu.

## Pied de tableau
« 4 sur 125 contenus » à gauche, « Clique un en-tête pour trier ou filtrer » à droite (masqué sur mobile). Si aucun résultat : message + lien « Effacer les filtres ».

## Comportement
- Changer de vue garde les filtres ; « Tout effacer » garde la vue et le tri.
- L'état complet est dans l'URL (search params).
- Les compteurs des menus et des onglets tiennent compte des autres filtres.
- Les menus se ferment avec Échap et au clic extérieur (Popover shadcn).

## Responsive (< 768 px)
Le tableau devient une liste de cartes. Les filtres passent dans un bouton « Filtrer » qui ouvre une feuille (Sheet) reprenant les mêmes sections (Score, Source, Catégorie, Durée, Reçu) ; la recherche reste visible en haut.
