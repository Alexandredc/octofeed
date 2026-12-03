export type ListView = "toRead" | "relevant" | "all" | "hidden";
export type ItemKind = "all" | "article" | "x";
export type SortKey = "score" | "recent" | "length";

export interface ListFiltersState {
  view: ListView;
  query: string;
  kind: ItemKind;
  sourceIds: string[];        // vide = toutes les sources
  categoryIds: string[];      // vide = toutes les catégories
  minScore: number | null;    // null = pas de seuil
  sort: SortKey;
}

export const DEFAULT_LIST_FILTERS: ListFiltersState = {
  view: "toRead",
  query: "",
  kind: "all",
  sourceIds: [],
  categoryIds: [],
  minScore: null,
  sort: "score",
};

export interface ViewCounts { toRead: number; relevant: number; all: number; hidden: number }
export interface Option { id: string; label: string; count?: number }
