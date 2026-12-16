"use client";

import { Button } from "@skateshop/ui/components/button";
import { useShortcutHint } from "@skateshop/ui/hooks/use-shortcut";
import { cn } from "@skateshop/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface SaveBarProps {
  formId: string;
  isDirty: boolean;
  isPending: boolean;
  savedAt?: number;
  error?: string;
  className?: string;
  onDiscard: () => void;
}

const savedDuration = 2000;

export function SaveBar({
  formId,
  isDirty,
  isPending,
  savedAt,
  error,
  className,
  onDiscard,
}: SaveBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const lastFieldIdRef = useRef<string | null>(null);
  const hadActionsRef = useRef(false);
  const saveHint = useShortcutHint("mod+s");
  const [dismissedSavedAt, setDismissedSavedAt] = useState(savedAt);
  const [wasDirty, setWasDirty] = useState(isDirty);

  if (isDirty !== wasDirty) {
    setWasDirty(isDirty);
    if (isDirty) setDismissedSavedAt(savedAt);
  }

  const isShowingSaved =
    !isDirty &&
    !isPending &&
    savedAt !== undefined &&
    savedAt !== dismissedSavedAt;
  const hasActions = isDirty || isPending || Boolean(error);
  const isVisible = hasActions || isShowingSaved;
  const status =
    error ??
    (isDirty || isPending
      ? "Unsaved changes"
      : savedAt !== undefined
        ? "Saved"
        : "");

  useEffect(() => {
    if (!isShowingSaved) return;
    const timeout = window.setTimeout(
      () => setDismissedSavedAt(savedAt),
      savedDuration,
    );
    return () => window.clearTimeout(timeout);
  }, [isShowingSaved, savedAt]);

  useEffect(() => {
    function onFocusIn(event: FocusEvent) {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.id &&
        target.closest("form")?.id === formId
      ) {
        lastFieldIdRef.current = target.id;
      }
    }
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [formId]);

  useEffect(() => {
    if (hasActions) {
      hadActionsRef.current = true;
      return;
    }
    if (!hadActionsRef.current) return;
    hadActionsRef.current = false;
    const focused = document.activeElement;
    if (focused !== document.body && !barRef.current?.contains(focused)) {
      return;
    }
    const field = lastFieldIdRef.current
      ? document.getElementById(lastFieldIdRef.current)
      : null;
    (field ?? document.getElementById(formId))?.focus({ preventScroll: true });
  }, [hasActions, formId]);

  return (
    <div
      ref={barRef}
      role="region"
      aria-label="Save changes"
      data-visible={isVisible || undefined}
      inert={!isVisible}
      className={cn(
        "sticky bottom-[max(--spacing(4),env(safe-area-inset-bottom))] z-20 flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-border bg-card py-2.5 ps-5 pe-2.5 shadow-edge-popover",
        "invisible translate-y-[calc(100%+(--spacing(6)))] opacity-0 transition-[translate,opacity,visibility] duration-200 ease-out data-visible:visible data-visible:translate-y-0 data-visible:opacity-100 motion-reduce:transition-none",
        className,
      )}
    >
      <div className="flex items-center gap-1.5">
        {isShowingSaved && !error ? (
          <CheckIcon aria-hidden="true" className="size-3.5 text-success" />
        ) : null}
        <p
          role="status"
          className={cn(
            "text-[0.8125rem] leading-4.5 font-medium",
            error ? "text-destructive" : "text-foreground",
          )}
        >
          {status}
        </p>
      </div>
      <div
        inert={!hasActions}
        className="ms-auto flex items-center gap-2 transition-opacity duration-150 data-hidden:opacity-0 motion-reduce:transition-none"
        data-hidden={!hasActions || undefined}
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={onDiscard}
        >
          Discard
        </Button>
        <Button
          type="submit"
          form={formId}
          size="sm"
          disabled={isPending}
          focusableWhenDisabled
          aria-keyshortcuts={saveHint.ariaKeyshortcuts}
        >
          {isPending ? "Saving…" : "Save"}
          <kbd
            aria-hidden="true"
            className="hidden font-sans text-xs text-primary-foreground/60 md:inline"
          >
            {saveHint.text}
          </kbd>
        </Button>
      </div>
    </div>
  );
}
