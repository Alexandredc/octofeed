import * as React from "react";
import { ContentTable } from "./ContentTable";
import { DEFAULT_TABLE_FILTERS, type TableFiltersState } from "./table-filters.types";

const SOURCES = [
  { id: "trigger", label: "@triggerdotdev", kind: "x" as const, count: 9 },
  { id: "kdy", label: "@kdy1dev", kind: "x" as const, count: 6 },
  { id: "hn", label: "Hacker News", kind: "article" as const, count: 34 },
  { id: "sw", label: "Simon Willison", kind: "article" as const, count: 5 },
];

// Exemple statique. Dans l'app : état dans les search params, lignes filtrées/triées par la requête de données.
export function ContentTableExample() {
  const [filters, setFilters] = React.useState<TableFiltersState>(DEFAULT_TABLE_FILTERS);
  return (
    <ContentTable
      locale="fr"
      value={filters}
      onChange={setFilters}
      counts={{ toRead: 125, relevant: 1, all: 1562, hidden: 64 }}
      sources={SOURCES}
      categories={[
        { id: "ia", label: "IA & agents", color: "var(--cat-ai)", count: 41 },
        { id: "tooling", label: "Dev tooling", color: "var(--cat-tooling)", count: 29 },
        { id: "cloud", label: "Cloud & GCP", color: "var(--cat-cloud)", count: 18 },
      ]}
      rows={[
        { id: "1", score: 73, title: "Agents IA sur Trigger.dev declenchés par webhooks Clerk", relevant: true, source: SOURCES[0], categoryLabel: "IA & agents", minutes: 1, receivedLabel: "il y a 1 h" },
        { id: "2", score: 66, title: "Framework E2E test par agents IA avec optimisations Rust/NAPI-RS", relevant: true, source: SOURCES[1], categoryLabel: "Dev tooling", minutes: 1, receivedLabel: "il y a 15 h" },
      ]}
      onCleanQueue={() => {}}
    />
  );
}
