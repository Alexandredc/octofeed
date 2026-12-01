import { Toggle as TogglePrimitive } from "@ui-sdk/react/toggle"
import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/** Pressed state uses the brand's active colors, like the navigation. */
function Toggle({ className, ...props }: ComponentProps<typeof TogglePrimitive>) {
  return (
    <TogglePrimitive
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:opacity-50 data-pressed:border-brand-border data-pressed:bg-brand-soft data-pressed:font-semibold data-pressed:text-brand-soft-foreground data-pressed:hover:bg-brand-soft [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  )
}

export { Toggle }
