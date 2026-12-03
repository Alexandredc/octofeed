export type ListView = "toRead" | "relevant" | "all" | "hidden";
export type ItemKind = "all" | "article" | "x";
export type SortKey = "score" | "length" | "recent";
export type SortDir = "asc" | "desc";

export interface TableFiltersState {
  view: ListView;
  query: string;              // recherche dans les titres
  kind: ItemKind;             // dans le menu Source
  sourceIds: string[];        // vide = toutes
  categoryIds: string[];      // vide = toutes
  minScore: number | null;
  maxMinutes: number | null;
  receivedWithinHours: number | null;
  sort: { key: SortKey; dir: SortDir };
}

export const DEFAULT_TABLE_FILTERS: TableFiltersState = {
  view: "toRead",
  query: "",
  kind: "all",
  sourceIds: [],
  categoryIds: [],
  minScore: null,
  maxMinutes: null,
  receivedWithinHours: null,
  sort: { key: "score", dir: "desc" },
};

export interface ViewCounts { toRead: number; relevant: number; all: number; hidden: number }
export interface SourceOption { id: string; label: string; kind: "article" | "x"; count: number }
export interface CategoryOption { id: string; label: string; color: string; count: number }

export interface ContentRow {
  id: string;
  score: number;
  title: string;
  relevant: boolean;          // affiche l'étincelle devant le titre
  source: SourceOption;
  categoryLabel: string;
  minutes: number;
  receivedLabel: string;      // « il y a 1 h », déjà formaté
}

/** Nombre de filtres actifs (pour « N filtres actifs · Tout effacer »). */
export function countActiveFilters(f: TableFiltersState): number {
  return [
    f.query.trim() !== "",
    f.kind !== "all",
    f.sourceIds.length > 0,
    f.categoryIds.length > 0,
    f.minScore != null,
    f.maxMinutes != null,
    f.receivedWithinHours != null,
  ].filter(Boolean).length;
}

export function clearFilters(f: TableFiltersState): TableFiltersState {
  return { ...DEFAULT_TABLE_FILTERS, view: f.view, sort: f.sort };
}
