"use client";

import type { DataTableConfig } from "@skateshop/ui/lib/data-table-config";

import { Button } from "@skateshop/ui/components/button";
import {
  Menu,
  MenuContent,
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
}

export function ExportMenu({ href, config, options }: ExportMenuProps) {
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
      <Button
        variant="outline"
        aria-label="Export"
        onClick={() => onExport(first)}
      >
        <DownloadIcon />
        <span className="max-sm:hidden">Export</span>
      </Button>
    );
  }

  return (
    <Menu>
      <MenuTrigger render={<Button variant="outline" aria-label="Export" />}>
        <DownloadIcon />
        <span className="max-sm:hidden">Export</span>
        <ChevronDownIcon className="text-muted-foreground max-sm:hidden" />
      </MenuTrigger>
      <MenuContent align="end">
        {options.map((option) => (
          <MenuItem key={option.label} onSelect={() => onExport(option)}>
            {option.label}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
