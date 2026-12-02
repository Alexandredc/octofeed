import {
  Select as SelectPrimitive,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import { CheckIcon, ChevronDownIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export interface SelectOption<T extends string> {
  value: T
  label: string
}

/**
 * A select from a list of options, the trigger styled like our inputs.
 * Without `aria-label`, it is named by the label `Field` renders for this `id` (`<id>-label`).
 */
function Select<T extends string>({
  id,
  value,
  onChange,
  options,
  disabled,
  placeholder,
  describedBy,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string
  value: T | null
  onChange: (value: T) => void
  options: readonly SelectOption<T>[]
  disabled?: boolean
  placeholder?: string
  describedBy?: string
  className?: string
  "aria-label"?: string
}) {
  return (
    <SelectPrimitive
      items={options.map((option) => ({ value: option.value, label: option.label }))}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next as T)
      }}
    >
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel || !id ? undefined : `${id}-label`}
        aria-describedby={describedBy}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background pr-3 pl-2.5 text-left text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:opacity-50",
          className,
        )}
      >
        <SelectValue placeholder={placeholder} className="truncate data-placeholder:text-muted-foreground" />
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </SelectTrigger>
      <SelectContent className="z-50 max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 outline-none select-none data-highlighted:bg-muted data-selected:font-medium"
          >
            {option.label}
            <SelectItemIndicator>
              <CheckIcon aria-hidden="true" className="size-4 text-primary" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </SelectPrimitive>
  )
}

export { Select }
