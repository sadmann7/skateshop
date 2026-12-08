"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import { ChevronDownIcon, DownloadIcon } from "lucide-react";

interface ExportOption {
  label: string;
  params?: Record<string, string>;
}

interface ExportMenuProps {
  href: string;
  options: [ExportOption, ...ExportOption[]];
}

export function ExportMenu({ href, options }: ExportMenuProps) {
  function onExport(option: ExportOption) {
    const params = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(option.params ?? {})) {
      params.set(key, value);
    }
    const search = params.toString();
    window.location.assign(search ? `${href}?${search}` : href);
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
        {options.map((option) => (
          <MenuItem key={option.label} onSelect={() => onExport(option)}>
            {option.label}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
