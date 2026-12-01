import {
  Tooltip as TooltipPrimitive,
  TooltipContent as TooltipContentPrimitive,
  TooltipTrigger,
} from "@ui-sdk/react/tooltip"
import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

function Tooltip({ delay = 300, ...props }: ComponentProps<typeof TooltipPrimitive>) {
  return <TooltipPrimitive delay={delay} {...props} />
}

function TooltipContent({ className, sideOffset = 4, ...props }: ComponentProps<typeof TooltipContentPrimitive>) {
  return (
    <TooltipContentPrimitive
      sideOffset={sideOffset}
      className={cn(
        "z-50 w-fit max-w-xs rounded-md bg-foreground px-3 py-1.5 text-xs text-background transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
        className,
      )}
      {...props}
    />
  )
}

export { Tooltip, TooltipContent, TooltipTrigger }
