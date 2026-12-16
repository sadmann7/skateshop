"use client";

import { useShortcut } from "@skateshop/ui/hooks/use-shortcut";
import {
  createContext,
  Fragment,
  type ReactNode,
  use,
  useActionState,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { useLeaveGuard } from "@/hooks/use-leave-guard";

import type { StoreSettingsState } from "./actions";

import { SaveBar } from "../save-bar";

interface SettingsSaveContextValue {
  state: StoreSettingsState;
  isPending: boolean;
  setSectionDirty: (section: string, isDirty: boolean) => void;
}

const SettingsSaveContext = createContext<SettingsSaveContextValue | null>(
  null,
);

export function useSettingsSection(section: string, isDirty: boolean) {
  const context = use(SettingsSaveContext);
  if (!context) {
    throw new Error("useSettingsSection must be used inside SettingsSaveForm.");
  }
  const { setSectionDirty } = context;
  useLayoutEffect(() => {
    setSectionDirty(section, isDirty);
    return () => setSectionDirty(section, false);
  }, [section, isDirty, setSectionDirty]);
  return context;
}

const initialState: StoreSettingsState = {};

interface SettingsSaveFormProps {
  id: string;
  action: (
    state: StoreSettingsState,
    formData: FormData,
  ) => Promise<StoreSettingsState>;
  children: ReactNode;
  after?: ReactNode;
}

export function SettingsSaveForm({
  id,
  action,
  children,
  after,
}: SettingsSaveFormProps) {
  const [actionState, formAction, isPending] = useActionState(
    action,
    initialState,
  );
  const [discardedState, setDiscardedState] =
    useState<StoreSettingsState | null>(null);
  const state = actionState === discardedState ? initialState : actionState;
  const [resetKey, setResetKey] = useState(0);
  const [dirtySections, setDirtySections] = useState<Record<string, boolean>>(
    {},
  );
  const setSectionDirty = useCallback((section: string, isDirty: boolean) => {
    setDirtySections((current) =>
      Boolean(current[section]) === isDirty
        ? current
        : { ...current, [section]: isDirty },
    );
  }, []);
  const formRef = useRef<HTMLFormElement>(null);

  const isDirty = Object.values(dirtySections).some(Boolean);
  const errors = state.errors ?? {};
  const hasFieldErrors = Object.keys(errors).some((field) => field !== "form");

  useEffect(() => {
    if (!actionState.errors) return;
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [actionState]);

  useShortcut(
    "mod+s",
    () => {
      if (isDirty) formRef.current?.requestSubmit();
    },
    {
      when: () => {
        const focused = document.activeElement;
        const focusedForm = focused?.closest("form");
        return (
          !isPending &&
          !focused?.closest('[role="dialog"], [role="alertdialog"]') &&
          (!focusedForm || focusedForm === formRef.current)
        );
      },
      description: "Save settings",
    },
  );

  useLeaveGuard(isDirty);

  function discardChanges() {
    setDiscardedState(actionState);
    setResetKey((key) => key + 1);
  }

  return (
    <div className="flex flex-col gap-5">
      <form
        ref={formRef}
        id={id}
        action={formAction}
        noValidate
        tabIndex={-1}
        className="flex flex-col gap-5 outline-none"
      >
        <SettingsSaveContext value={{ state, isPending, setSectionDirty }}>
          <Fragment key={resetKey}>{children}</Fragment>
        </SettingsSaveContext>
      </form>
      {after}
      <SaveBar
        formId={id}
        isDirty={isDirty}
        isPending={isPending}
        savedAt={state.savedAt}
        error={
          !isDirty
            ? undefined
            : (errors.form ??
              (hasFieldErrors
                ? "Fix the highlighted settings to save."
                : undefined))
        }
        onDiscard={discardChanges}
      />
    </div>
  );
}
