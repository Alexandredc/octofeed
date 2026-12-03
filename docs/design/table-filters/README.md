# Octofeed — kit « filtres dans l'en-tête du tableau » pour Claude Code

| Fichier | Rôle |
|---|---|
| `PROMPT.md` | Message à coller dans Claude Code. |
| `SPEC.md` | Colonnes, menus, états des en-têtes, comportement, responsive. |
| `components/ContentTable.tsx` | Les vues + le tableau avec ses en-têtes filtrants. |
| `components/ColumnHeader.tsx` | En-tête de colonne qui ouvre un menu (tri / filtre), avec badge d'état. |
| `components/table-filters.types.ts` | Types, état par défaut, compteur de filtres actifs. |
| `components/table-filters.i18n.ts` | Libellés FR / EN. |
| `components/ContentTable.example.tsx` | Exemple avec les valeurs de la maquette. |
| `mockup/ListTableFilters.dc.html` | Source de la maquette (référence visuelle). |

À placer dans `docs/design/table-filters/` du repo.
