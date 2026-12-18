"use client";

import { Button } from "@skateshop/ui/components/button";
import { Checkbox } from "@skateshop/ui/components/checkbox";
import { cn } from "@skateshop/ui/lib/utils";
import * as React from "react";

import { maxAddressFieldLength } from "@/lib/gift-card-tax";

import {
  type AddressFormState,
  deleteAddress,
  makeDefaultAddress,
  saveAddress,
} from "./actions";
import {
  accountInput,
  accountLabel,
  accountSecondaryButton,
  getPrimaryButtonProps,
} from "./styles";

const fields = [
  { name: "name", autoComplete: "shipping name", isRequired: true },
  { name: "line1", autoComplete: "shipping address-line1", isRequired: true },
  { name: "line2", autoComplete: "shipping address-line2", isRequired: false },
  { name: "city", autoComplete: "shipping address-level2", isRequired: true },
  { name: "state", autoComplete: "shipping address-level1", isRequired: false },
  {
    name: "postalCode",
    autoComplete: "shipping postal-code",
    isRequired: true,
  },
] as const;

type FieldName = (typeof fields)[number]["name"];

export interface AddressBookEntry extends Record<FieldName, string> {
  id: string;
  isDefault: boolean;
  lines: string[];
}

type AddressError = Extract<
  NonNullable<AddressFormState>,
  { error: string }
>["error"];

interface AddressBookProps {
  slug: string;
  locale: string;
  hasAccent: boolean;
  addresses: AddressBookEntry[];
  isFull: boolean;
  needsPostalCode: boolean;
  labels: Record<
    | "empty"
    | "add"
    | "newAddress"
    | "edit"
    | "delete"
    | "makeDefault"
    | "defaultBadge"
    | "save"
    | "saving"
    | "cancel"
    | "isDefault"
    | "saved"
    | "deleted"
    | "defaultChanged"
    | "full",
    string
  > &
    Record<"editLabel" | "deleteLabel" | "makeDefaultLabel", string> &
    Record<FieldName, string>;
  errors: Record<AddressError, string>;
}

function withName(template: string, name: string) {
  return template.replace("{name}", name);
}

const emptyValues: Record<FieldName, string> = {
  name: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postalCode: "",
};

export function AddressBook({
  slug,
  locale,
  hasAccent,
  addresses,
  isFull,
  needsPostalCode,
  labels,
  errors,
}: AddressBookProps) {
  const [editing, setEditing] = React.useState<string | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const [isPending, startTransition] = React.useTransition();
  const listRef = React.useRef<HTMLDivElement>(null);

  function announce(message: string) {
    setAnnouncement("");
    requestAnimationFrame(() => setAnnouncement(message));
  }

  function close(trigger: string, message?: string) {
    setEditing(null);
    if (message) announce(message);
    requestAnimationFrame(() => {
      listRef.current
        ?.querySelector<HTMLElement>(`[data-address-trigger="${trigger}"]`)
        ?.focus();
    });
  }

  return (
    <div ref={listRef} className="flex flex-col gap-3">
      {addresses.length === 0 && editing !== "new" ? (
        <p className="text-sm/5 text-(--s-body)">{labels.empty}</p>
      ) : null}
      {addresses.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {addresses.map((address) =>
            editing === address.id ? (
              <li key={address.id}>
                <AddressForm
                  slug={slug}
                  locale={locale}
                  hasAccent={hasAccent}
                  address={address}
                  needsPostalCode={needsPostalCode}
                  labels={labels}
                  errors={errors}
                  onDone={(isSaved) =>
                    close(address.id, isSaved ? labels.saved : undefined)
                  }
                />
              </li>
            ) : (
              <li
                key={address.id}
                className="flex flex-col gap-3 rounded-(--s-radius-tile) bg-(--s-subtle) px-4 py-3.5 shadow-(--s-panel-ring) sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex min-w-0 flex-col text-sm/5 text-(--s-body)">
                  {address.lines.map((line, index) => (
                    <bdi
                      key={index}
                      className={cn(
                        "block",
                        index === 0 && "font-medium text-(--s-foreground)",
                      )}
                    >
                      {line}
                    </bdi>
                  ))}
                  {address.isDefault ? (
                    <span className="mt-1.5 self-start rounded-(--s-radius-badge) bg-(--s-tile) px-2 py-0.5 text-xs/4 font-medium text-(--s-foreground)">
                      {labels.defaultBadge}
                    </span>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    data-address-trigger={address.id}
                    aria-label={withName(labels.editLabel, address.name)}
                    onClick={() => setEditing(address.id)}
                    className={accountSecondaryButton}
                  >
                    {labels.edit}
                  </button>
                  {address.isDefault ? null : (
                    <button
                      type="button"
                      disabled={isPending}
                      aria-label={withName(
                        labels.makeDefaultLabel,
                        address.name,
                      )}
                      onClick={() =>
                        startTransition(async () => {
                          await makeDefaultAddress(slug, locale, address.id);
                          close(address.id, labels.defaultChanged);
                        })
                      }
                      className={accountSecondaryButton}
                    >
                      {labels.makeDefault}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isPending}
                    aria-label={withName(labels.deleteLabel, address.name)}
                    onClick={() =>
                      startTransition(async () => {
                        if (await deleteAddress(slug, locale, address.id)) {
                          close("new", labels.deleted);
                        }
                      })
                    }
                    className={accountSecondaryButton}
                  >
                    {labels.delete}
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      ) : null}
      {editing === "new" ? (
        <AddressForm
          slug={slug}
          locale={locale}
          hasAccent={hasAccent}
          address={null}
          needsPostalCode={needsPostalCode}
          labels={labels}
          errors={errors}
          onDone={(isSaved) => close("new", isSaved ? labels.saved : undefined)}
        />
      ) : isFull ? (
        <p className="text-sm/5 text-(--s-soft)">{labels.full}</p>
      ) : (
        <button
          type="button"
          data-address-trigger="new"
          onClick={() => {
            setAnnouncement("");
            setEditing("new");
          }}
          className={cn(accountSecondaryButton, "self-start")}
        >
          {labels.add}
        </button>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

function AddressForm({
  slug,
  locale,
  hasAccent,
  address,
  needsPostalCode,
  labels,
  errors,
  onDone,
}: {
  slug: string;
  locale: string;
  hasAccent: boolean;
  address: AddressBookEntry | null;
  needsPostalCode: boolean;
  labels: AddressBookProps["labels"];
  errors: AddressBookProps["errors"];
  onDone: (isSaved: boolean) => void;
}) {
  const id = React.useId();
  const [state, formAction, isPending] = React.useActionState(
    saveAddress.bind(null, slug, locale),
    null,
  );
  const [values, setValues] = React.useState(
    address
      ? Object.fromEntries(
          fields.map((field) => [field.name, address[field.name]]),
        )
      : emptyValues,
  );
  const [isDefault, setIsDefault] = React.useState(address?.isDefault ?? false);
  const formRef = React.useRef<HTMLFormElement>(null);
  const onSaved = React.useEffectEvent(() => onDone(true));
  const error = state && "error" in state ? state.error : null;
  const errorId = `${id}-error`;

  React.useEffect(() => {
    if (!state) return;
    if ("status" in state) {
      onSaved();
      return;
    }
    formRef.current
      ?.querySelector<HTMLInputElement>('[aria-invalid="true"]')
      ?.focus();
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-(--s-radius-tile) bg-(--s-subtle) p-4 shadow-(--s-panel-ring) lg:p-5"
    >
      <h3
        id={`${id}-title`}
        className="text-sm/5 font-semibold text-(--s-foreground)"
      >
        {address ? address.name : labels.newAddress}
      </h3>
      {address ? (
        <input type="hidden" name="addressId" value={address.id} />
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((field, index) => {
          const isRequired =
            field.name === "postalCode" ? needsPostalCode : field.isRequired;
          const isInvalid =
            error === "addressRequired" &&
            isRequired &&
            !values[field.name]?.trim();
          return (
            <div
              key={field.name}
              className={cn(
                "flex flex-col gap-1.5",
                (field.name === "name" || field.name === "line1") &&
                  "sm:col-span-2",
              )}
            >
              <label htmlFor={`${id}-${field.name}`} className={accountLabel}>
                {labels[field.name]}
              </label>
              <input
                id={`${id}-${field.name}`}
                name={field.name}
                type="text"
                autoComplete={field.autoComplete}
                autoFocus={index === 0}
                required={isRequired}
                maxLength={maxAddressFieldLength}
                value={values[field.name] ?? ""}
                aria-invalid={isInvalid ? true : undefined}
                aria-describedby={isInvalid ? errorId : undefined}
                onChange={(event) => {
                  const { value } = event.target;
                  setValues((current) => ({ ...current, [field.name]: value }));
                }}
                className={cn(accountInput, "h-11 lg:h-10")}
              />
            </div>
          );
        })}
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm/5 text-(--s-body)">
        <Checkbox
          name="isDefault"
          value="on"
          checked={isDefault}
          onCheckedChange={(checked) => setIsDefault(checked === true)}
          className="mt-0.5 rounded-[min(var(--s-radius-badge),4px)] border-(--s-control-line) bg-(--s-background) focus-visible:ring-(--s-ring) dark:bg-(--s-background) data-checked:border-(--s-action) data-checked:bg-(--s-action) data-checked:text-(--s-action-foreground)"
        />
        <span>{labels.isDefault}</span>
      </label>
      {error ? (
        <p id={errorId} role="alert" className="text-sm/5 text-(--s-error)">
          {errors[error]}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
        <Button
          type="submit"
          disabled={isPending}
          {...getPrimaryButtonProps(
            hasAccent,
            "sm:h-10 sm:w-auto sm:px-5 lg:h-10",
          )}
        >
          {isPending ? labels.saving : labels.save}
        </Button>
        <button
          type="button"
          onClick={() => onDone(false)}
          className={cn(accountSecondaryButton, "h-12 sm:h-10")}
        >
          {labels.cancel}
        </button>
      </div>
    </form>
  );
}
