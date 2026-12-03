Refais la barre de filtres de la page Liste d'Octofeed à partir de ce kit (`docs/design/list-filters/`).

1. Lis `SPEC.md` et compare avec la barre actuelle.
2. Copie `components/` dans `src/components/list/filters/`. Ajoute les composants shadcn manquants (`toggle-group`, `popover`, `command`, `dropdown-menu`) et adapte les imports à notre projet (icônes lucide, `cn`, i18n existant).
3. Remplace l'ancienne barre par `ListToolbar` :
   - « Non lus / Tous », « Pertinents » et « Filtrés » deviennent les onglets À lire / Pertinents / Tous / Masqués ;
   - supprime l'anneau « X articles à lire » ;
   - branche « Nettoyer la file » sur l'action existante.
4. Synchronise l'état (vue, recherche, type, sources, catégories, score, tri) avec les search params de la route.
5. Vérifie : desktop et mobile, FR et EN, clair et sombre, navigation clavier (Tab, `/`, menus), compteurs qui suivent les filtres.
6. Fais-moi une capture avant / après.
