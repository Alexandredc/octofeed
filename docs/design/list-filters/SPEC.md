# Liste — barre de filtres (option A « vues en onglets + barre de filtres »)

Maquette en ligne : https://claude.ai/artifact/YYp4oDQFAcLUUMaUHEnw9d#artboard-ListFilters (bloc A)
Source de la maquette : `mockup/ListFilters.dc.html` (référence visuelle uniquement).

## Principe
Séparer **ce que je regarde** (la vue) de **comment je restreins** (les filtres). Remplace la barre actuelle (icône recherche, Tout/Articles/X, Toutes les sources, Non lus/Tous, Pertinents, Filtrés (64), anneau « 99 articles à lire », icône gomme).

## Ligne 1 — vues
- Titre « Contenus » (22 px, semi-gras), puis des onglets soulignés : **À lire · Pertinents · Tous · Masqués**, chacun avec son compteur.
- Onglet actif : texte gras + soulignement 2 px `--primary` ; son compteur passe dans une pastille `--brand-soft`.
- Correspondance avec l'existant :
  - À lire = « Non lus » (non traités) ;
  - Pertinents = l'ancien bouton « Pertinents » (score au-dessus du seuil du profil) ;
  - Tous = « Tous » ;
  - Masqués = l'ancien « Filtrés (64) » (contenus écartés par les règles de filtrage).
- L'anneau « 99 articles à lire » disparaît : le compteur est dans l'onglet.
- À droite : bouton **« Nettoyer la file »** — bouton à contour, icône gomme + texte, hauteur 36 px.

## Ligne 2 — filtres
1. Recherche : vrai champ (300 px), placeholder « Rechercher… », raccourci `/` pour y aller.
2. Type : contrôle segmenté Tout / Articles / X.
3. Sources : menu à cases multiples avec recherche et compteurs. Libellé « Sources » au repos, « 2 sources » quand une sélection est active (fond `--brand-soft`).
4. Catégorie : même composant.
5. Score minimum : menu radio (Tous les scores, ≥ 40 … ≥ 80). Libellé « Score ≥ 60 » quand actif.
6. Tri, aligné à droite, en bouton discret : « Tri : score » (score, plus récents, durée).

Un filtre actif se reconnaît à son fond bleu clair ; rien d'autre ne change de couleur.

## Comportement
- Changer de vue garde les filtres de la ligne 2.
- L'état (vue + filtres + tri) est reflété dans l'URL (search params) pour revenir au même écran.
- Les compteurs des onglets tiennent compte des filtres de la ligne 2.
- Responsive : sous 640 px, la ligne 1 défile horizontalement si besoin, la recherche passe en pleine largeur, les filtres passent à la ligne.

## Accessibilité
`role="tablist"` / `aria-selected` sur les vues, `aria-label` sur la recherche et le contrôle de type, cases à cocher annoncées dans les menus, focus visible partout.
