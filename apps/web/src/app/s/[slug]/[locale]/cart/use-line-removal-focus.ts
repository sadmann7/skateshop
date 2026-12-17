import * as React from "react";

interface RemovedLine {
  variantId: string;
  index: number;
  hasMovedFocus: boolean;
  hasFailed: boolean;
}

function isFocusLost() {
  const active = document.activeElement;
  return !active || active === document.body;
}

export function useLineRemovalFocus(
  lines: { variantId: string }[],
  headingRef: React.RefObject<HTMLElement | null>,
) {
  const listRef = React.useRef<HTMLUListElement>(null);
  const removedRef = React.useRef<RemovedLine | null>(null);

  React.useLayoutEffect(() => {
    const removed = removedRef.current;
    if (!removed) return;
    const index = lines.findIndex(
      (line) => line.variantId === removed.variantId,
    );
    const removeButtons = listRef.current?.querySelectorAll<HTMLElement>(
      "[data-cart-line-remove]",
    );
    if (removed.hasFailed) {
      if (index === -1) return;
      removedRef.current = null;
      if (isFocusLost()) removeButtons?.[index]?.focus();
      return;
    }
    if (index !== -1 || removed.hasMovedFocus) return;
    removed.hasMovedFocus = true;
    if (!isFocusLost()) return;
    (removeButtons?.[removed.index] ?? headingRef.current)?.focus();
  }, [lines, headingRef]);

  function onLineRemove(variantId: string) {
    removedRef.current = {
      variantId,
      index: lines.findIndex((line) => line.variantId === variantId),
      hasMovedFocus: false,
      hasFailed: false,
    };
  }

  function onLineRemoveFailed(variantId: string) {
    const removed = removedRef.current;
    if (removed?.variantId === variantId) removed.hasFailed = true;
  }

  return { listRef, onLineRemove, onLineRemoveFailed };
}
