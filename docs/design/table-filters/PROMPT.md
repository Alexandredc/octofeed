Refais la page Liste d'Octofeed avec les filtres intégrés à l'en-tête du tableau, à partir de ce kit (`docs/design/table-filters/`).

1. Lis `SPEC.md`, puis ouvre la maquette en ligne (lien dans la spec) pour voir les menus.
2. Copie `components/` dans `src/components/list/table/`. Ajoute le composant shadcn `popover` s'il manque et adapte les imports (icônes lucide, `cn`, i18n existant, tokens `--brand-soft`, `--cat-*`).
3. Remplace la barre de filtres actuelle et le tableau par `ContentTable` :
   - « Non lus / Tous », « Pertinents » et « Filtrés » deviennent les onglets ;
   - supprime l'ancienne barre (recherche, Tout/Articles/X, Sources, etc.) : tout passe dans les en-têtes ;
   - branche « Nettoyer la file » sur l'action existante.
4. Branche le filtrage et le tri sur la requête de données (côté serveur si possible) et synchronise l'état avec les search params de la route.
5. Fais la version mobile décrite dans la spec (cartes + feuille « Filtrer »).
6. Vérifie : desktop et mobile, FR et EN, clair et sombre, clavier (Tab, Entrée, Échap, `/`), `aria-sort`, compteurs. Envoie-moi une capture avant / après avec un menu ouvert.
