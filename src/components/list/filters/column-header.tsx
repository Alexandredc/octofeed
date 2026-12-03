import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover'
import { ArrowDown, ArrowUp, ArrowUpDown, ListFilter } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export const FILTER_POPUP =
  'z-50 rounded-xl border border-border bg-popover p-1.5 text-sm text-popover-foreground shadow-md outline-none transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0'

/**
 * A column header that opens its sort and filter menu. While a filter is set on the column,
 * the cell turns brand-soft and a badge sums the filter up ("2", "≥ 70", "X · 1").
 */
export function ColumnHeader({
  label,
  badge = null,
  sort = null,
  sortable = false,
  align = 'start',
  className,
  menuClassName,
  children,
}: {
  label: string
  badge?: string | null
  /** How the list is sorted by this column, when it is. */
  sort?: 'ascending' | 'descending' | null
  sortable?: boolean
  align?: 'start' | 'end'
  className?: string
  menuClassName?: string
  children: ReactNode
}) {
  const active = badge !== null && badge !== ''
  const SortIcon = sort === 'ascending' ? ArrowUp : sort === 'descending' ? ArrowDown : ArrowUpDown

  return (
    <th
      scope="col"
      aria-sort={sort ?? undefined}
      className={cn('px-2 font-normal', align === 'end' ? 'text-right' : 'text-left', active && 'bg-brand-soft', className)}
    >
      <Popover>
        <PopoverTrigger
          aria-label={active ? `${label} : ${badge}` : label}
          className={cn(
            '-mx-2 inline-flex h-[30px] items-center gap-1.5 rounded-[7px] px-2 text-[11px] font-semibold tracking-[0.04em] whitespace-nowrap uppercase outline-none transition-colors',
            'hover:bg-background hover:shadow-[0_0_0_1px_var(--border)] focus-visible:ring-3 focus-visible:ring-ring/50 data-open:bg-background data-open:text-foreground data-open:shadow-[0_0_0_1px_var(--border)]',
            active ? 'text-brand-soft-foreground' : 'text-muted-foreground',
          )}
        >
          {label}
          {active && (
            <span className="inline-flex h-[18px] items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold tracking-normal normal-case text-primary-foreground">
              {badge}
            </span>
          )}
          {sortable ? (
            <SortIcon aria-hidden="true" className={cn('size-3', sort ? 'text-primary' : 'opacity-45')} />
          ) : (
            <ListFilter aria-hidden="true" className="size-3 opacity-60" />
          )}
        </PopoverTrigger>
        <PopoverContent align={align} sideOffset={6} className={cn(FILTER_POPUP, 'w-72 max-w-[calc(100vw-32px)] text-left font-normal normal-case', menuClassName)}>
          <PopoverTitle className="sr-only">{label}</PopoverTitle>
          {children}
        </PopoverContent>
      </Popover>
    </th>
  )
}
