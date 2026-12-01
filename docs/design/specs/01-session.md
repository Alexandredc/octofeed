# 01 — Session (une carte à la fois)

Maquette : `mockups/MainFocus.dc.html` (vue `session`).

## Structure
1. Ligne d'info : badge du moteur (« Jev ») + « 6 contenus pour 30 min » à gauche ; « 2 / 6 · 7 min sur 30 » à droite.
2. Barre de progression segmentée : un segment par contenu, largeur proportionnelle à la durée. Courant = `--primary`, traité = bleu clair (#93C5FD), à venir = `--border`. Clic sur un segment = aller à ce contenu.
3. La carte (largeur max 820 px, centrée).
4. Barre d'actions sous la carte.

Pas de colonne « Ensuite ».

## Carte article
- Bloc haut (padding 36/44) : favicon 22 px + source · « 7 min de lecture » · « il y a 2 h » ; pastille de score à droite.
- Surtitre = catégorie en majuscules, 12 px gras, couleur `--cat-*-fg`.
- Titre 36 px gras, interlettrage −0.035em. Chapeau (tldr) 19 px, `#3F3F46`.
- Bloc bas sur fond `--surface` : « L'essentiel, résumé par l'IA » (petites capitales), points numérotés 01/02/03 en `--primary`, encart « Pourquoi pour toi », lien « Lire l'article complet sur {domaine} ↗ ».

## Carte X
Style X : fond blanc, bordure #EFF3F4, rayon 20, police système, texte #0F1419, gris secondaire #536471.
- Avatar 44 px rond, nom gras + @handle · durée, pastille de score, emplacement du logo X officiel (asset du kit de marque X).
- Texte du post 17 px, interligne 1.5.
- Rangée d'icônes : répondre, republier, j'aime, signet, partager (18 px, gris).
- Fil : réponses avec avatar 36 px reliées par un trait vertical #CFD9DE, « En réponse à @handle » en bleu #1D9BF0.
- Encart Octofeed en bas : « La conversation en bref » + « Pourquoi pour toi ».

## Actions
`[←]` `[Le résumé suffit  e]` `[Garder pour plus tard  s]` `[Ouvrir l'original ↗  o]` … `[Suivant →]`
- **Suivant est le bouton principal** : 52 px de haut, fond `--primary`, texte 16 px gras, ombre légère bleue, focus automatique à l'arrivée sur la page. Sur la dernière carte : « Terminer la session ».
- « Le résumé suffit » et « Garder » enregistrent l'action et passent à la carte suivante.

## Clavier (écouteur global sur la page)
← / → : précédent / suivant · `e` : résumé suffit · `s` : garder · `o` : ouvrir l'original. Ignorer quand le focus est dans un champ.

## Composition de la session
`Ranker.plan({ items, minutes })` renvoie l'ordre et les contenus qui tiennent dans la durée. Changer 15/30/60 recalcule et revient à la 1re carte.

## Fin de session
Logo + « Fin de ta session de 30 min. N autres contenus t'attendent dans la liste. »
