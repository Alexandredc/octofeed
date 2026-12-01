Implémente l'écran de fin de session d'Octofeed à partir de ce kit (`docs/design/end-of-session/`).

1. Lis `SPEC.md`.
2. Copie `components/` dans `src/components/session/end-of-session/`. Importe `end-of-session.css` une fois (ou fusionne-le dans `globals.css`).
3. Adapte les imports à notre projet : `Button` de shadcn/ui, système i18n existant (fusionne `end-of-session.i18n.ts` si besoin), tokens `--cat-*` de `tokens.css`.
4. Branche l'écran sur la fin de session : affiche-le quand la dernière carte est passée, avec les vraies valeurs (SessionPlan terminé, actions, série en cours, catégories de la session).
5. Vérifie : desktop 1440×800 et mobile 390×844 (illustration au-dessus), `prefers-reduced-motion`, navigation clavier, FR et EN.
6. Compare au rendu de la maquette (lien dans `SPEC.md`) et fais-moi une capture des deux tailles.
