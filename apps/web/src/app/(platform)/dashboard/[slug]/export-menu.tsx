"use client";

import type { DataTableConfig } from "@skateshop/ui/lib/data-table-config";

import { Button } from "@skateshop/ui/components/button";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { ChevronDownIcon, DownloadIcon } from "lucide-react";
import { createSerializer, useQueryStates } from "nuqs";

interface ExportOption {
  label: string;
  params?: Record<string, string>;
}

interface ExportMenuProps {
  href: string;
  config: Pick<DataTableConfig, "stateParsers" | "filterParsers" | "urlKeys">;
  options: [ExportOption, ...ExportOption[]];
  note?: string;
}

export function ExportMenu({ href, config, options, note }: ExportMenuProps) {
  const { stateParsers, filterParsers, urlKeys } = config;
  const [state] = useQueryStates(stateParsers, { urlKeys });
  const [filters] = useQueryStates(filterParsers, { urlKeys });

  function onExport(option: ExportOption) {
    const serialize = createSerializer(
      { ...stateParsers, ...filterParsers },
      { urlKeys },
    );
    const params = new URLSearchParams(serialize({ ...state, ...filters }));
    for (const [key, value] of Object.entries(option.params ?? {})) {
      params.set(key, value);
    }
    const search = params.toString();
    const link = document.createElement("a");
    link.href = search ? `${href}?${search}` : href;
    link.download = "";
    link.click();
  }

  const [first] = options;
  if (options.length === 1) {
    return (
      <Button variant="outline" onClick={() => onExport(first)}>
        <DownloadIcon />
        Export
      </Button>
    );
  }

  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" />}>
        <DownloadIcon />
        Export
        <ChevronDownIcon className="text-muted-foreground" />
      </MenuTrigger>
      <MenuContent align="end">
        <MenuGroup>
          {note ? (
            <MenuGroupLabel className="max-w-60 font-normal">
              {note}
            </MenuGroupLabel>
          ) : null}
          {options.map((option) => (
            <MenuItem key={option.label} onSelect={() => onExport(option)}>
              {option.label}
            </MenuItem>
          ))}
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
