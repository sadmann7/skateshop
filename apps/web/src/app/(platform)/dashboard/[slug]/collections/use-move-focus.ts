"use client";

import { useEffect, useRef } from "react";

export function getMoveTarget(index: number, offset: -1 | 1, length: number) {
  const next = index + offset;
  if (offset === -1) return next === 0 ? "later" : "earlier";
  return next === length - 1 ? "earlier" : "later";
}

export function useMoveFocus() {
  const target = useRef<string | null>(null);

  useEffect(() => {
    if (!target.current) return;
    const element = document.getElementById(target.current);
    target.current = null;
    element?.focus();
  });

  return (id: string) => {
    target.current = id;
  };
}
