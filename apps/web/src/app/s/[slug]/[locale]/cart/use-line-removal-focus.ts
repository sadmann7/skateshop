import * as React from "react";

export function useLineRemovalFocus(
  lines: { variantId: string }[],
  headingRef: React.RefObject<HTMLElement | null>,
) {
  const listRef = React.useRef<HTMLUListElement>(null);
  const removedRef = React.useRef<{ variantId: string; index: number } | null>(
    null,
  );

  React.useLayoutEffect(() => {
    const removed = removedRef.current;
    if (!removed) return;
    if (lines.some((line) => line.variantId === removed.variantId)) return;
    removedRef.current = null;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const nextRemove = listRef.current?.querySelectorAll<HTMLElement>(
      "[data-cart-line-remove]",
    )[removed.index];
    (nextRemove ?? headingRef.current)?.focus();
  }, [lines, headingRef]);

  function onLineRemove(variantId: string) {
    removedRef.current = {
      variantId,
      index: lines.findIndex((line) => line.variantId === variantId),
    };
  }

  return { listRef, onLineRemove };
}
