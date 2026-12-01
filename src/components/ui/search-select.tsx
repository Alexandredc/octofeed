import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@ui-sdk/react/combobox"
import { CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"
import type { SelectOption } from "./select"

/** A select whose list opens with a search field, for lists too long to scan. */
function SearchSelect<T extends string>({
  value,
  onChange,
  options,
  searchPlaceholder,
  emptyText,
  className,
  "aria-label": ariaLabel,
  searchLabel,
}: {
  value: T
  onChange: (value: T) => void
  options: readonly SelectOption<T>[]
  searchPlaceholder: string
  emptyText: string
  className?: string
  "aria-label": string
  searchLabel: string
}) {
  const [button, setButton] = useState<HTMLButtonElement | null>(null)
  const [query, setQuery] = useState("")
  const labelOf = (option: string) => options.find((entry) => entry.value === option)?.label ?? option

  return (
    <Combobox
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onChange(next as T)
      }}
      itemToLabel={labelOf}
      query={query}
      onQueryChange={setQuery}
      onOpenChange={(open) => open && setQuery("")}
      onOpenChangeComplete={(open) => !open && button?.focus()}
    >
      <ComboboxTrigger
        ref={setButton}
        aria-label={ariaLabel}
        className={cn(
          "flex h-9 items-center justify-between gap-2 rounded-lg border border-input bg-background pr-3 pl-2.5 text-left text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          className,
        )}
      >
        <span className="truncate">
          <ComboboxValue>{(state) => state.label || labelOf(value)}</ComboboxValue>
        </span>
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </ComboboxTrigger>
      <ComboboxContent
        anchor={button}
        className="z-50 flex max-h-[min(var(--available-height),360px)] w-72 max-w-[calc(100vw-32px)] min-w-(--anchor-width) flex-col overflow-hidden rounded-lg border border-border bg-popover text-sm text-popover-foreground shadow-md transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0"
      >
        <div className="flex items-center gap-2 border-b border-border px-2.5">
          <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <ComboboxInput
            autoFocus
            aria-label={searchLabel}
            placeholder={searchPlaceholder}
            className="h-9 w-full bg-transparent outline-none placeholder:text-muted-foreground"
          />
        </div>
        <ComboboxEmpty className="hidden px-3 py-4 text-center text-muted-foreground data-empty:block">{emptyText}</ComboboxEmpty>
        <ComboboxList className="overflow-y-auto p-1">
          {options.map((option) => (
            <ComboboxItem
              key={option.value}
              value={option.value}
              label={option.label}
              className="flex cursor-default items-center justify-between gap-3 rounded-md px-2 py-1.5 outline-none select-none data-highlighted:bg-muted data-selected:font-medium"
            >
              <span className="truncate">{option.label}</span>
              <ComboboxItemIndicator>
                <CheckIcon aria-hidden="true" className="size-4 text-primary" />
              </ComboboxItemIndicator>
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

export { SearchSelect }
