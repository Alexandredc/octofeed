import { Switch as SwitchPrimitive, SwitchThumb } from "@ui-sdk/react/switch"
import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

function Switch({ className, ...props }: Omit<ComponentProps<typeof SwitchPrimitive>, "children">) {
  return (
    <SwitchPrimitive
      className={cn(
        "relative inline-flex h-[18.4px] w-[32px] shrink-0 items-center rounded-full border border-transparent bg-input transition-all outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50 dark:bg-input/80",
        className,
      )}
      {...props}
    >
      <SwitchThumb className="pointer-events-none block size-4 rounded-full bg-background transition-transform data-checked:translate-x-[calc(100%-2px)] dark:bg-foreground dark:data-checked:bg-primary-foreground" />
    </SwitchPrimitive>
  )
}

export { Switch }
