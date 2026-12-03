import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ListFilter } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface ColumnHeaderProps {
  label: string;
  /** Texte du badge quand un filtre est actif sur cette colonne (« 2 », « ≥ 70 », « X · 1 »). */
  badge?: string | null;
  /** Colonne triable : état du tri sur cette colonne (null = pas triée par elle). */
  sort?: "asc" | "desc" | null;
  sortable?: boolean;
  align?: "start" | "end";
  className?: string;
  /** Contenu du menu (tri, filtre). */
  children: React.ReactNode;
  menuClassName?: string;
}

/**
 * En-tête de colonne qui ouvre un menu de tri / filtre.
 * Au repos : libellé en petites capitales gris + icône (flèche si triable, entonnoir sinon).
 * Filtre actif : fond de cellule bleu clair, libellé bleu, badge plein.
 */
export function ColumnHeader({ label, badge, sort = null, sortable, align = "start", className, children, menuClassName }: ColumnHeaderProps) {
  const active = badge != null && badge !== "";
  const SortIcon = sort === "asc" ? ArrowUp : sort === "desc" ? ArrowDown : ArrowUpDown;

  return (
    <div role="columnheader" aria-sort={sort === "asc" ? "ascending" : sort === "desc" ? "descending" : undefined}
      className={cn("flex items-center px-3", align === "end" && "justify-end", active && "bg-brand-soft", className)}>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "-ml-2 inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-[7px] px-2 text-xs font-semibold uppercase tracking-[0.04em] transition-colors",
              "hover:bg-background hover:shadow-[0_0_0_1px_var(--border)] data-[state=open]:bg-background data-[state=open]:text-foreground data-[state=open]:shadow-[0_0_0_1px_var(--border)]",
              active ? "text-brand-soft-foreground" : "text-muted-foreground",
            )}
          >
            {label}
            {active && (
              <span className="inline-flex h-[18px] items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold normal-case tracking-normal text-primary-foreground">
                {badge}
              </span>
            )}
            {sortable ? (
              <SortIcon className={cn("size-3", sort ? "text-primary" : "opacity-45")} aria-hidden />
            ) : (
              <ListFilter className="size-3 opacity-60" aria-hidden />
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent align={align === "end" ? "end" : "start"} className={cn("w-56 p-1.5", menuClassName)}>
          {children}
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** Petits éléments réutilisés dans les menus. */
export function MenuTitle({ children, divider }: { children: React.ReactNode; divider?: boolean }) {
  return (
    <div className={cn("px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted-foreground", divider && "mt-1 border-t border-border pt-2.5")}>
      {children}
    </div>
  );
}

export function MenuOption({ selected, onSelect, children }: { selected?: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="menuitemradio" aria-checked={!!selected} onClick={onSelect}
      className="flex min-h-[34px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] hover:bg-muted">
      <span className="flex-1">{children}</span>
      {selected && <span className="text-primary" aria-hidden>✓</span>}
    </button>
  );
}

export function CheckOption({ checked, onToggle, children, count }: { checked: boolean; onToggle: () => void; children: React.ReactNode; count?: number }) {
  return (
    <button type="button" role="menuitemcheckbox" aria-checked={checked} onClick={onToggle}
      className="flex min-h-[34px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] hover:bg-muted">
      <span className={cn("flex size-4 shrink-0 items-center justify-center rounded border text-[11px] font-bold text-primary-foreground",
        checked ? "border-primary bg-primary" : "border-input bg-background")}>{checked ? "✓" : ""}</span>
      <span className="flex min-w-0 flex-1 items-center gap-2 truncate">{children}</span>
      {count != null && <span className="text-xs tabular-nums text-muted-foreground">{count}</span>}
    </button>
  );
}
