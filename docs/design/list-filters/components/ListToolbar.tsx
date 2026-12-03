import * as React from "react";
import { ArrowUpDown, ChevronDown, EyeOff, Eraser, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { MultiSelectFilter } from "./MultiSelectFilter";
import { listFiltersI18n, type ListFiltersLocale } from "./list-filters.i18n";
import type { ItemKind, ListFiltersState, ListView, Option, SortKey, ViewCounts } from "./list-filters.types";

export interface ListToolbarProps {
  locale: ListFiltersLocale;
  value: ListFiltersState;
  onChange: (next: ListFiltersState) => void;
  counts: ViewCounts;
  sources: Option[];
  categories: Option[];
  onCleanQueue: () => void;
}

const SCORE_STEPS = [40, 50, 60, 70, 80];

/**
 * Barre de la liste — option A « vues en onglets + barre de filtres ».
 * Ligne 1 : titre, vues (À lire · Pertinents · Tous · Masqués) avec compteurs, bouton « Nettoyer la file ».
 * Ligne 2 : recherche (raccourci « / »), type, sources, catégorie, score minimum, tri.
 */
export function ListToolbar({ locale, value, onChange, counts, sources, categories, onCleanQueue }: ListToolbarProps) {
  const t = listFiltersI18n[locale];
  const set = <K extends keyof ListFiltersState>(k: K, v: ListFiltersState[K]) => onChange({ ...value, [k]: v });
  const searchRef = React.useRef<HTMLInputElement>(null);

  // « / » met le focus dans la recherche (sauf si on tape déjà dans un champ).
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const views: { id: ListView; icon?: React.ReactNode }[] = [
    { id: "toRead" },
    { id: "relevant", icon: <Sparkles className="size-3.5" aria-hidden /> },
    { id: "all" },
    { id: "hidden", icon: <EyeOff className="size-3.5" aria-hidden /> },
  ];

  return (
    <div className="flex flex-col gap-3.5">
      {/* Ligne 1 — vues */}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2 border-b border-border">
        <h1 className="mb-2.5 mr-2 text-[22px] font-semibold tracking-[-0.02em]">{t.title}</h1>
        <div role="tablist" aria-label={t.title} className="flex flex-wrap items-end gap-6">
          {views.map(({ id, icon }) => {
            const selected = value.view === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={selected}
                onClick={() => set("view", id)}
                className={cn(
                  "-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-sm transition-colors",
                  selected ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {icon}
                {t.views[id]}
                {selected ? (
                  <span className="inline-flex h-5 items-center rounded-full bg-brand-soft px-[7px] text-xs font-semibold text-brand-soft-foreground tabular-nums">{counts[id]}</span>
                ) : (
                  <span className="text-xs tabular-nums text-muted-foreground">{counts[id]}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="ml-auto pb-2">
          <Button variant="outline" className="h-9 gap-2" onClick={onCleanQueue}>
            <Eraser className="size-[15px]" aria-hidden />
            {t.cleanQueue}
          </Button>
        </div>
      </div>

      {/* Ligne 2 — filtres */}
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="flex h-9 w-full max-w-[300px] items-center gap-2 rounded-[9px] border border-border bg-background px-3 text-sm text-muted-foreground focus-within:ring-2 focus-within:ring-ring sm:w-[300px]">
          <Search className="size-[15px]" aria-hidden />
          <input
            ref={searchRef}
            value={value.query}
            onChange={(e) => set("query", e.target.value)}
            placeholder={t.search}
            aria-label={t.searchLabel}
            className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border border-border bg-muted px-1.5 font-mono text-[11px]">/</kbd>
        </label>

        <ToggleGroup
          type="single"
          value={value.kind}
          onValueChange={(v) => v && set("kind", v as ItemKind)}
          aria-label={t.kindLabel}
          className="rounded-[9px] bg-muted p-[3px]"
        >
          {(["all", "article", "x"] as ItemKind[]).map((k) => (
            <ToggleGroupItem key={k} value={k} className="h-[30px] rounded-[7px] px-3 text-sm data-[state=on]:bg-background data-[state=on]:shadow-sm">
              {t.kinds[k]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <MultiSelectFilter
          label={t.sources}
          activeLabel={t.sourcesN}
          options={sources}
          value={value.sourceIds}
          onChange={(ids) => set("sourceIds", ids)}
          placeholder={t.filterPlaceholder}
          emptyText={t.empty}
          clearText={t.clear}
        />
        <MultiSelectFilter
          label={t.category}
          activeLabel={t.categoryN}
          options={categories}
          value={value.categoryIds}
          onChange={(ids) => set("categoryIds", ids)}
          placeholder={t.filterPlaceholder}
          emptyText={t.empty}
          clearText={t.clear}
        />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className={cn("h-9 gap-2 font-normal", value.minScore != null && "border-brand-border bg-brand-soft text-brand-soft-foreground")}
            >
              {value.minScore != null ? t.scoreMin(value.minScore) : t.score}
              <ChevronDown className="size-3.5 opacity-60" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup value={String(value.minScore ?? "")} onValueChange={(v) => set("minScore", v ? Number(v) : null)}>
              <DropdownMenuRadioItem value="">{t.scoreAny}</DropdownMenuRadioItem>
              {SCORE_STEPS.map((n) => (
                <DropdownMenuRadioItem key={n} value={String(n)}>{t.scoreMin(n)}</DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-9 gap-2 font-normal text-muted-foreground">
                <ArrowUpDown className="size-3.5" aria-hidden />
                {t.sortPrefix} {t.sorts[value.sort]}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup value={value.sort} onValueChange={(v) => set("sort", v as SortKey)}>
                {(["score", "recent", "length"] as SortKey[]).map((k) => (
                  <DropdownMenuRadioItem key={k} value={k}>{t.sorts[k]}</DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
