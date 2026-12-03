import * as React from "react";
import { ListToolbar } from "./ListToolbar";
import { DEFAULT_LIST_FILTERS, type ListFiltersState } from "./list-filters.types";

// Exemple avec les valeurs de la maquette. Dans l'app : synchroniser l'état avec l'URL (search params TanStack Router).
export function ListToolbarExample() {
  const [filters, setFilters] = React.useState<ListFiltersState>(DEFAULT_LIST_FILTERS);
  return (
    <ListToolbar
      locale="fr"
      value={filters}
      onChange={setFilters}
      counts={{ toRead: 99, relevant: 31, all: 412, hidden: 64 }}
      sources={[
        { id: "hn", label: "Hacker News", count: 22 },
        { id: "sw", label: "Simon Willison", count: 4 },
        { id: "trigger", label: "@triggerdotdev", count: 3 },
      ]}
      categories={[
        { id: "ia", label: "IA & agents", count: 28 },
        { id: "tooling", label: "Dev tooling", count: 19 },
        { id: "data", label: "Data & Postgres", count: 11 },
      ]}
      onCleanQueue={() => {}}
    />
  );
}
