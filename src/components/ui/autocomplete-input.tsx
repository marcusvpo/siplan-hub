import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useTeamMembers } from "@/hooks/useTeamMembers";
import { useOperationalCollaborators } from "@/hooks/useOperationalMapping";
import { useVacations } from "@/hooks/useVacations";
import {
  filterStageResponsibleCollaborators,
  type StageResponsibleContext,
} from "@/utils/operational-stage-helpers";

interface AutocompleteInputProps {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  stageContext?: StageResponsibleContext;
}

export function AutocompleteInput({
  value,
  onChange,
  placeholder = "Selecione...",
  className,
  disabled = false,
  stageContext,
}: AutocompleteInputProps) {
  const [open, setOpen] = React.useState(false);
  const { members } = useTeamMembers();
  const { data: operationalCollaborators = [] } = useOperationalCollaborators();
  const { vacations } = useVacations();

  const activeMembers = React.useMemo(() => members.filter((m) => m.active), [members]);

  const contextualGroups = React.useMemo(() => {
    if (!stageContext || operationalCollaborators.length === 0) return null;
    return filterStageResponsibleCollaborators(
      operationalCollaborators,
      stageContext,
      vacations
    );
  }, [stageContext, operationalCollaborators, vacations]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "w-full justify-between font-normal",
            !value && "text-muted-foreground",
            className
          )}
        >
          <span className="truncate">{value ? value : placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[max(var(--radix-popover-trigger-width),17rem)] max-w-[92vw] p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar colaborador..." />
          <CommandList
            className="max-h-72 overflow-y-auto"
            onWheel={(e) => e.stopPropagation()}
          >
            <CommandEmpty>Nenhum colaborador encontrado.</CommandEmpty>
            {contextualGroups ? (
              <>
                {contextualGroups.recommended.length > 0 && (
                  <CommandGroup heading={contextualGroups.groupLabel}>
                    {contextualGroups.recommended.map((item) => (
                      <CommandItem
                        key={item.id}
                        value={`${item.name} ${item.subtitle}`}
                        onSelect={() => {
                          onChange(item.name === value ? "" : item.name);
                          setOpen(false);
                        }}
                        className="flex items-start gap-2 py-2"
                      >
                        <Check
                          className={cn(
                            "mt-0.5 h-4 w-4 shrink-0",
                            value === item.name ? "opacity-100" : "opacity-0"
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-foreground">
                              {item.name}
                            </span>
                            {item.badge && (
                              <Badge
                                variant="secondary"
                                className="h-4 px-1.5 text-[9px] font-semibold"
                              >
                                {item.badge}
                              </Badge>
                            )}
                            {item.onVacationLabel && (
                              <Badge
                                variant="outline"
                                className="h-4 border-amber-500/40 bg-amber-500/10 px-1.5 text-[9px] font-semibold text-amber-700 dark:text-amber-300"
                              >
                                🌴 {item.onVacationLabel}
                              </Badge>
                            )}
                          </div>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {item.subtitle}
                          </p>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
                {contextualGroups.recommended.length > 0 && contextualGroups.others.length > 0 && (
                  <CommandSeparator />
                )}
                {contextualGroups.others.length > 0 && (
                  <CommandGroup heading="Demais Colaboradores Ativos">
                    {contextualGroups.others.map((item) => (
                      <CommandItem
                        key={item.id}
                        value={`${item.name} ${item.subtitle}`}
                        onSelect={() => {
                          onChange(item.name === value ? "" : item.name);
                          setOpen(false);
                        }}
                      >
                        <Check
                          className={cn(
                            "mr-2 h-4 w-4 shrink-0",
                            value === item.name ? "opacity-100" : "opacity-0"
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-xs">{item.name}</span>
                          {item.onVacationLabel && (
                            <span className="block text-[10px] text-amber-600 dark:text-amber-400">
                              🌴 {item.onVacationLabel}
                            </span>
                          )}
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
              </>
            ) : (
              <CommandGroup>
                {activeMembers.map((member) => (
                  <CommandItem
                    key={member.id}
                    value={member.name}
                    onSelect={(currentValue) => {
                      onChange(currentValue === value ? "" : currentValue);
                      setOpen(false);
                    }}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4",
                        value === member.name ? "opacity-100" : "opacity-0"
                      )}
                    />
                    {member.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
