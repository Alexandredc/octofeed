import {
  SegmentedControl as SegmentedControlPrimitive,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'

import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string | number> {
  value: T
  label: string
}

interface SegmentedControlProps<T extends string | number> {
  options: readonly SegmentedOption<T>[]
  value: T
  onValueChange: (value: T) => void
  'aria-label': string
  className?: string
  itemClassName?: string
}

/** Single-choice segmented control (15/30/60 min, 7/30/90 d…); numbers go through as strings. */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onValueChange,
  className,
  itemClassName,
  ...props
}: SegmentedControlProps<T>) {
  return (
    <SegmentedControlPrimitive
      aria-label={props['aria-label']}
      value={String(value)}
      onValueChange={(next) => {
        const picked = options.find((option) => String(option.value) === next)
        if (picked) onValueChange(picked.value)
      }}
      className={cn('relative isolate flex rounded-[9px] bg-muted p-[3px]', className)}
    >
      <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-md bg-background shadow-[0_1px_2px_rgba(0,0,0,0.1)] transition-[left,width] duration-200 not-data-visible:hidden" />
      {options.map((option) => (
        <SegmentedControlItem
          key={String(option.value)}
          value={String(option.value)}
          className={cn('h-7 rounded-md px-3 text-[13px] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:text-foreground', itemClassName)}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControlPrimitive>
  )
}
