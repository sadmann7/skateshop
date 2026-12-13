"use client";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import { cn } from "@skateshop/ui/lib/utils";
import { MenuIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { LogoMark } from "@/components/logo-mark";

import { focusClassName } from "./landing-links";

const iconButtonClassName = cn(
  "inline-flex size-11 items-center justify-end rounded-md",
  focusClassName,
);

export function LandingMenu({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 64rem)");
    function onChange(event: MediaQueryListEvent) {
      if (event.matches) setIsOpen(false);
    }
    desktopQuery.addEventListener("change", onChange);
    return () => desktopQuery.removeEventListener("change", onChange);
  }, []);

  function onContentClick(event: React.MouseEvent) {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest("[data-menu-close]")) setIsOpen(false);
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger
        aria-label="Menu"
        aria-expanded={isOpen}
        className={cn("nav__toggle lg:hidden", iconButtonClassName)}
      >
        <MenuIcon aria-hidden="true" className="size-5" />
      </DialogTrigger>
      <DialogContent
        onClick={onContentClick}
        className="landing fixed inset-0 z-50 flex h-dvh w-full flex-col overflow-y-auto bg-background text-foreground"
      >
        <DialogTitle className="sr-only">Menu</DialogTitle>
        <div className="wrap flex h-(--landing-nav) shrink-0 items-center justify-between">
          <span className="flex items-center gap-2 text-lg font-medium tracking-[-0.03em]">
            <LogoMark className="size-5.5" />
            skateshop
          </span>
          <DialogClose aria-label="Close menu" className={iconButtonClassName}>
            <XIcon aria-hidden="true" className="size-5" />
          </DialogClose>
        </div>
        <div className="wrap flex flex-col pt-4 pb-10">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
