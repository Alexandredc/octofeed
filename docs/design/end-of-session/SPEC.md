# Fin de session — piste 7 « écran partagé, orbite des sujets »

Maquette en ligne : https://claude.ai/artifact/YYp4oDQFAcLUUMaUHEnw9d#artboard-EndOrbit
Source de la maquette : `mockup/EndOrbit.dc.html` (référence visuelle uniquement).

## Quand l'afficher
Quand l'utilisateur passe la dernière carte de la session (« Terminer la session ») ou quand plus aucun contenu de la session n'est à traiter. Route : `/session` (état terminé), pas une page à part.

## Mise en page (desktop ≥ 1024 px)
- Sous l'en-tête commun (logo, navigation Session · Liste · Statistiques · Réglages, choix 15/30/60 min, avatar).
- **Gauche** : panneau bleu nuit `#0B1F4D`, largeur 720 px, toute la hauteur. Illustration SVG centrée.
- **Droite** : contenu centré verticalement, padding horizontal 96 px.
  1. Surtitre : « Lundi 1er décembre · session de 30 min » — 13 px, gras, majuscules, interlettrage 0.08em, `--primary`.
  2. Titre sur deux lignes : « Ta veille du jour / est bouclée. » — 52 px, gras, interligne 1.02, interlettrage −0.045em.
  3. Sous-titre : « N sujets ont tourné autour de toi ce matin… » — 18 px, `--muted-foreground`, largeur max 460 px.
  4. Rangée de 4 chiffres entre deux filets `--border` (padding 20 px, écart 32 px) : contenus vus · gardés · minutes de lecture · jours d'affilée (ce dernier en `--primary`). Chiffres 36 px semi-gras, libellés 13 px.
  5. Boutons : « Voir la liste » (principal, focus automatique) et « Revoir la session » (contour). Hauteur 44 px.

## Mobile / tablette portrait (< 1024 px)
L'illustration passe au-dessus, hauteur 360 px, pleine largeur. Le texte suit en dessous, padding 24 px. Titre 36–48 px.

## Illustration (`OrbitIllustration.tsx`)
- Cercle pointillé (r 300), anneau d'orbite (r 230), disque central (r 150) avec un contour bleu qui pulse doucement.
- Jusqu'à 6 pastilles de sujets (couleur de catégorie + libellé) en orbite : un tour complet en 40 s ; chaque pastille contre-tourne pour rester droite.
- Poulpe Dôme au centre, échelle ×2,1 : il flotte (±10 px, 2,8 s) et ses 3 bras ondulent (±7°, 1,8 s, décalés de 0,2 s).
- 5 étoiles qui scintillent avec des délais différents.
- Les sujets = catégories les plus présentes dans la session, dans l'ordre du temps passé.

## Animations et accessibilité
- Tout est en CSS (`end-of-session.css`). `prefers-reduced-motion: reduce` coupe toutes les animations.
- Le SVG a `role="img"` et un `aria-label` traduit. Le texte apparaît avec un léger fondu vers le haut (0,7 s).
- Le bouton « Voir la liste » reçoit le focus ; Entrée l'active.

## Données
`itemsSeen`, `saved`, `readingMinutes` viennent du `SessionPlan` terminé et des actions enregistrées ; `streakDays` des statistiques ; `topics` des catégories des contenus de la session.

## i18n
Libellés FR/EN dans `end-of-session.i18n.ts` (à fusionner dans les fichiers i18n du projet si une lib est déjà en place).
