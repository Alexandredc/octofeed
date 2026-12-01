# 00 — Vue d'ensemble

## Parcours
Onboarding (1re fois) → Session du matin (écran par défaut) → Liste pour tout parcourir → Statistiques pour le recul → Réglages.

## En-tête commun (toutes les pages sauf Onboarding)
- Hauteur ~58 px, fond `--background`, bordure basse `--border`, collant en haut sur Session et Liste.
- Contenu centré, `max-width: 1280px`, padding horizontal 32 px.
- Gauche : pastille logo 32×32 (fond `--logo-navy`, rayon 8, symbole 22 px) + « Octofeed » 15 px semi-gras.
- Navigation : Session · Liste · Statistiques · Réglages. Lien inactif : texte `--muted-foreground`. Actif : fond `--brand-soft`, texte `--brand-soft-foreground`, gras. Hauteur 34, rayon 8.
- Droite : contrôle contextuel (segmented 15/30/60 min sur Session et Liste ; 7/30/90 j sur Statistiques ; rien sur Réglages) puis bouton mode clair / sombre (pas d’avatar : app mono-utilisateur).
- Mobile : la navigation passe dans une barre d'onglets en bas (voir 06).

## Composants shadcn utilisés
Button, Tabs / ToggleGroup (segmented), Select, Switch, Input, Textarea, Checkbox, RadioGroup, Badge, Card, Table, Tooltip, Progress, Separator, ScrollArea, Sheet (mobile).

## Typographie
Geist. Titres de page 24–28 px semi-gras, interlettrage −0.025em. Corps 14 px. Titre d'article en session 36 px gras. Texte de post X 17 px.

## Score
`score = relevance(/40) + novelty(/25) + signal(/20) + density(/15)`. Le détail s'affiche en info-bulle sur la pastille.
