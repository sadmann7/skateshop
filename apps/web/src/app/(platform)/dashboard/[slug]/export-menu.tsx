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
import { createLoader, createSerializer } from "nuqs";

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
  function onExport(option: ExportOption) {
    const parsers = { ...config.stateParsers, ...config.filterParsers };
    const options = { urlKeys: config.urlKeys };
    // Read at click time, since the table writes the URL before the query state updates.
    const values = createLoader(parsers, options)(window.location.search);
    const params = new URLSearchParams(
      createSerializer(parsers, options)(values),
    );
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
