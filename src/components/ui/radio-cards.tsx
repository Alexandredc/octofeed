import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

export interface RadioCardOption<T extends string> {
  value: T
  content: ReactNode
}

/** One choice among a few cards; the whole card is the radio's label. */
function RadioCards<T extends string>({
  options,
  value,
  onValueChange,
  className,
  "aria-label": ariaLabel,
}: {
  options: readonly RadioCardOption<T>[]
  value: T
  onValueChange: (value: T) => void
  className?: string
  "aria-label": string
}) {
  return (
    <RadioGroup
      aria-label={ariaLabel}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next as T)
      }}
      className={cn("grid gap-2", className)}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-border p-4 text-left hover:bg-muted/60 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-[[data-checked]]:border-primary has-[[data-checked]]:bg-brand-soft has-[[data-checked]]:hover:bg-brand-soft"
        >
          <span className="min-w-0">{option.content}</span>
          <Radio
            value={option.value}
            className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-input bg-background outline-none data-checked:border-primary"
          >
            <RadioIndicator className="size-2 rounded-full bg-primary" />
          </Radio>
        </label>
      ))}
    </RadioGroup>
  )
}

export { RadioCards }
