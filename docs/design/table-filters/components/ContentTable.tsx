import * as React from "react";
import { Eraser, EyeOff, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CheckOption, ColumnHeader, MenuOption, MenuTitle } from "./ColumnHeader";
import { tableFiltersI18n, type TableFiltersLocale } from "./table-filters.i18n";
import {
  clearFilters, countActiveFilters,
  type CategoryOption, type ContentRow, type ItemKind, type ListView, type SourceOption, type TableFiltersState, type ViewCounts,
} from "./table-filters.types";

export interface ContentTableProps {
  locale: TableFiltersLocale;
  value: TableFiltersState;
  onChange: (next: TableFiltersState) => void;
  counts: ViewCounts;
  /** Lignes déjà filtrées et triées côté données selon `value`. */
  rows: ContentRow[];
  sources: SourceOption[];
  categories: CategoryOption[];
  onCleanQueue: () => void;
  onOpenRow?: (id: string) => void;
}

const COL = { score: "w-[92px] shrink-0 pl-5", source: "w-[190px] shrink-0", category: "w-[170px] shrink-0", length: "w-[104px] shrink-0", received: "w-[118px] shrink-0 pr-5" };
const SCORE_STEPS: (number | null)[] = [null, 50, 60, 70, 80];
const LENGTH_STEPS: (number | null)[] = [null, 2, 5, 10];
const PERIOD_STEPS: (number | null)[] = [null, 24, 72, 168];

function SourceIcon({ s, size = 18 }: { s: SourceOption; size?: number }) {
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center font-bold text-white", s.kind === "x" ? "rounded-full bg-zinc-950" : "rounded-[5px] bg-zinc-400")}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}>
      {s.kind === "x" ? "X" : s.label.charAt(0)}
    </span>
  );
}

function ScoreChip({ score }: { score: number }) {
  return (
    <span className={cn("inline-flex h-6 min-w-10 items-center justify-center rounded-[7px] border px-1.5 text-xs font-semibold tabular-nums",
      score >= 80 ? "border-primary bg-brand-soft text-primary" : score >= 50 ? "border-brand-border text-primary" : "border-border text-muted-foreground")}>
      {score}
    </span>
  );
}

/**
 * Liste des contenus avec les filtres intégrés à l'en-tête du tableau.
 * Au-dessus : les vues (onglets), le compteur de filtres actifs et « Nettoyer la file ».
 */
export function ContentTable({ locale, value, onChange, counts, rows, sources, categories, onCleanQueue, onOpenRow }: ContentTableProps) {
  const t = tableFiltersI18n[locale];
  const set = <K extends keyof TableFiltersState>(k: K, v: TableFiltersState[K]) => onChange({ ...value, [k]: v });
  const toggleIn = (k: "sourceIds" | "categoryIds", id: string) =>
    set(k, value[k].includes(id) ? value[k].filter((x) => x !== id) : [...value[k], id]);
  const active = countActiveFilters(value);
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") { e.preventDefault(); searchRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sortOf = (key: TableFiltersState["sort"]["key"]) => (value.sort.key === key ? value.sort.dir : null);
  const sourceBadge = [value.kind !== "all" ? t.kinds[value.kind] : "", value.sourceIds.length ? String(value.sourceIds.length) : ""].filter(Boolean).join(" · ") || null;
  const shownSources = sources.filter((s) => value.kind === "all" || s.kind === value.kind);

  return (
    <div className="flex flex-col gap-4">
      {/* Vues */}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2 border-b border-border">
        <h1 className="mb-2.5 mr-2 text-[26px] font-bold tracking-[-0.03em]">{t.title}</h1>
        <div role="tablist" aria-label={t.title} className="flex flex-wrap items-end gap-6">
          {(["toRead", "relevant", "all", "hidden"] as ListView[]).map((v) => {
            const on = value.view === v;
            return (
              <button key={v} role="tab" aria-selected={on} onClick={() => set("view", v)}
                className={cn("-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-sm", on ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                {v === "relevant" && <Sparkles className="size-3.5" aria-hidden />}
                {v === "hidden" && <EyeOff className="size-3.5" aria-hidden />}
                {t.views[v]}
                <span className={on ? "inline-flex h-5 items-center rounded-full bg-brand-soft px-[7px] text-xs font-semibold text-brand-soft-foreground tabular-nums" : "text-xs tabular-nums text-muted-foreground"}>{counts[v]}</span>
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex items-center gap-3 pb-2">
          {active > 0 && (
            <span className="text-[13px] text-muted-foreground">
              {t.activeFilters(active)} ·{" "}
              <button className="font-medium text-primary hover:underline" onClick={() => onChange(clearFilters(value))}>{t.clearAll}</button>
            </span>
          )}
          <Button variant="outline" className="h-9 gap-2" onClick={onCleanQueue}>
            <Eraser className="size-[15px]" aria-hidden />{t.cleanQueue}
          </Button>
        </div>
      </div>

      {/* Tableau */}
      <div role="table" aria-label={t.title} className="rounded-[14px] border border-border bg-card">
        <div role="row" className="relative z-[2] flex h-12 items-stretch rounded-t-[14px] border-b border-border bg-muted/30">
          <ColumnHeader label={t.cols.score} className={COL.score} sortable sort={sortOf("score")} badge={value.minScore != null ? `≥ ${value.minScore}` : null}>
            <MenuTitle>{t.sort}</MenuTitle>
            <MenuOption selected={value.sort.key === "score"} onSelect={() => set("sort", { key: "score", dir: "desc" })}>{t.sortScore}</MenuOption>
            <MenuTitle divider>{t.minScore}</MenuTitle>
            <div className="flex flex-wrap gap-1 px-2 pb-2 pt-1">
              {SCORE_STEPS.map((n) => (
                <button key={String(n)} onClick={() => set("minScore", n)}
                  className={cn("h-7 rounded-full border px-2.5 text-[13px] font-medium", value.minScore === n ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background")}>
                  {n == null ? t.any : `≥ ${n}`}
                </button>
              ))}
            </div>
          </ColumnHeader>

          <div role="columnheader" className="flex min-w-0 flex-1 items-center px-3">
            <label className={cn("flex h-8 w-full max-w-[360px] items-center gap-2 rounded-lg border px-2.5 text-muted-foreground focus-within:ring-2 focus-within:ring-ring",
              value.query ? "border-brand-border bg-brand-soft" : "border-transparent bg-muted")}>
              <Search className="size-3.5" aria-hidden />
              <input ref={searchRef} value={value.query} onChange={(e) => set("query", e.target.value)} placeholder={t.titleSearch} aria-label={t.titleSearchLabel}
                className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground" />
              <kbd className="rounded border border-border bg-background px-1.5 font-mono text-[11px]">/</kbd>
            </label>
          </div>

          <ColumnHeader label={t.cols.source} className={COL.source} badge={sourceBadge} menuClassName="w-64">
            <div className="m-1 mb-1.5 flex rounded-lg bg-muted p-1">
              {(["all", "article", "x"] as ItemKind[]).map((k) => (
                <button key={k} onClick={() => set("kind", k)}
                  className={cn("h-7 flex-1 rounded-md text-[13px] font-medium", value.kind === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>
                  {t.kinds[k]}
                </button>
              ))}
            </div>
            {/* Ajouter ici un champ « Filtrer les sources… » (Command) si la liste dépasse ~8 sources. */}
            {shownSources.map((s) => (
              <CheckOption key={s.id} checked={value.sourceIds.includes(s.id)} onToggle={() => toggleIn("sourceIds", s.id)} count={s.count}>
                <SourceIcon s={s} size={20} /><span className="truncate">{s.label}</span>
              </CheckOption>
            ))}
          </ColumnHeader>

          <ColumnHeader label={t.cols.category} className={COL.category} badge={value.categoryIds.length ? String(value.categoryIds.length) : null}>
            {categories.map((c) => (
              <CheckOption key={c.id} checked={value.categoryIds.includes(c.id)} onToggle={() => toggleIn("categoryIds", c.id)} count={c.count}>
                <span className="size-2 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden />{c.label}
              </CheckOption>
            ))}
          </ColumnHeader>

          <ColumnHeader label={t.cols.length} className={COL.length} align="end" sortable sort={sortOf("length")} badge={value.maxMinutes != null ? `≤ ${value.maxMinutes}` : null}>
            <MenuTitle>{t.sort}</MenuTitle>
            <MenuOption selected={value.sort.key === "length"} onSelect={() => set("sort", { key: "length", dir: "asc" })}>{t.sortLength}</MenuOption>
            <MenuTitle divider>{t.maxLength}</MenuTitle>
            {LENGTH_STEPS.map((n) => (
              <MenuOption key={String(n)} selected={value.maxMinutes === n} onSelect={() => set("maxMinutes", n)}>{n == null ? t.allLengths : `≤ ${t.minutes(n)}`}</MenuOption>
            ))}
          </ColumnHeader>

          <ColumnHeader label={t.cols.received} className={COL.received} align="end" sortable sort={sortOf("recent")} badge={value.receivedWithinHours != null ? t.periodBadge[value.receivedWithinHours] : null}>
            <MenuTitle>{t.sort}</MenuTitle>
            <MenuOption selected={value.sort.key === "recent"} onSelect={() => set("sort", { key: "recent", dir: "desc" })}>{t.sortRecent}</MenuOption>
            <MenuTitle divider>{t.period}</MenuTitle>
            {PERIOD_STEPS.map((n) => (
              <MenuOption key={String(n)} selected={value.receivedWithinHours === n} onSelect={() => set("receivedWithinHours", n)}>{n == null ? t.allPeriods : t.periods[n]}</MenuOption>
            ))}
          </ColumnHeader>
        </div>

        {rows.map((r) => (
          <div key={r.id} role="row" onClick={() => onOpenRow?.(r.id)} className="flex h-11 cursor-pointer items-center border-b border-border/60 text-sm hover:bg-muted/40">
            <div role="cell" className={COL.score}><ScoreChip score={r.score} /></div>
            <div role="cell" className="flex min-w-0 flex-1 items-center gap-2 px-3">
              {r.relevant && <Sparkles className="size-3.5 shrink-0 text-primary" aria-label={t.relevant} />}
              <span className="truncate font-medium">{r.title}</span>
            </div>
            <div role="cell" className={cn(COL.source, "flex items-center gap-2 overflow-hidden whitespace-nowrap px-3 text-muted-foreground")}><SourceIcon s={r.source} />{r.source.label}</div>
            <div role="cell" className={cn(COL.category, "px-3 text-muted-foreground")}>{r.categoryLabel}</div>
            <div role="cell" className={cn(COL.length, "px-3 text-right tabular-nums text-muted-foreground")}>{t.minutes(r.minutes)}</div>
            <div role="cell" className={cn(COL.received, "pl-3 text-right text-muted-foreground")}>{r.receivedLabel}</div>
          </div>
        ))}

        {rows.length === 0 && (
          <div className="p-12 text-center text-muted-foreground">
            {t.empty}{" "}
            <button className="font-medium text-primary hover:underline" onClick={() => onChange(clearFilters(value))}>{t.clearFilters}</button>
          </div>
        )}

        <div className="flex h-11 items-center px-5 text-[13px] text-muted-foreground">
          <span>{t.footer(rows.length, counts[value.view])}</span>
          <span className="ml-auto hidden sm:inline">{t.footerHint}</span>
        </div>
      </div>
    </div>
  );
}
