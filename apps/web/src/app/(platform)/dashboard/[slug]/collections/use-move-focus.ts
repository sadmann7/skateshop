"use client";

import { useEffect, useRef } from "react";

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
