import * as React from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import type { Option } from "./list-filters.types";

interface MultiSelectFilterProps {
  label: string;                         // libellé au repos : « Sources »
  activeLabel: (n: number) => string;    // libellé si sélection : « 2 sources »
  options: Option[];
  value: string[];
  onChange: (ids: string[]) => void;
  placeholder: string;
  emptyText: string;
  clearText: string;
}

/** Menu à cases multiples (shadcn Popover + Command), avec recherche et compteurs. */
export function MultiSelectFilter({ label, activeLabel, options, value, onChange, placeholder, emptyText, clearText }: MultiSelectFilterProps) {
  const active = value.length > 0;
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn("h-9 gap-2 font-normal", active && "border-brand-border bg-brand-soft text-brand-soft-foreground")}
        >
          {active ? activeLabel(value.length) : label}
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder={placeholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((o) => {
                const checked = value.includes(o.id);
                return (
                  <CommandItem key={o.id} onSelect={() => toggle(o.id)} aria-checked={checked} role="menuitemcheckbox">
                    <span className={cn("flex size-4 items-center justify-center rounded-sm border", checked ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
                      {checked && <Check className="size-3" aria-hidden />}
                    </span>
                    <span className="flex-1 truncate">{o.label}</span>
                    {o.count != null && <span className="text-xs tabular-nums text-muted-foreground">{o.count}</span>}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {active && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem onSelect={() => onChange([])} className="justify-center text-muted-foreground">{clearText}</CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
