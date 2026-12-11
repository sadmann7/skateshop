"use client";

import { Button } from "@skateshop/ui/components/button";
import { FieldError } from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import { cn } from "@skateshop/ui/lib/utils";
import { PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";

import type { ProductFormErrors } from "@/lib/product-form";

import { TooltipButton } from "@/components/tooltip-button";
import {
  maxOptions,
  maxOptionTextLength,
  maxVariants,
} from "@/lib/product-form";
import { countOptionVariants, type OptionDraft } from "@/lib/product-options";

interface ProductOptionsProps {
  options: OptionDraft[];
  errors: ProductFormErrors;
  fieldId: (field: string) => string;
  lang: string;
  dir?: string;
  onChange: (options: OptionDraft[]) => void;
  onAddOption: () => void;
  isOrderedWithout: (options: OptionDraft[]) => boolean;
  makeKey: () => string;
}

export function ProductOptions({
  options,
  errors,
  fieldId,
  lang,
  dir,
  onChange,
  onAddOption,
  isOrderedWithout,
  makeKey,
}: ProductOptionsProps) {
  const [drafts, setDrafts] = useState<Partial<Record<string, string>>>({});
  const [draftErrors, setDraftErrors] = useState<
    Partial<Record<string, string>>
  >({});

  function updateOption(key: string, changes: Partial<OptionDraft>) {
    onChange(
      options.map((option) =>
        option.key === key ? { ...option, ...changes } : option,
      ),
    );
  }

  function addValue(option: OptionDraft) {
    const value = (drafts[option.key] ?? "").trim();
    if (!value) return;
    const setError = (message: string) =>
      setDraftErrors((current) => ({ ...current, [option.key]: message }));
    if (
      option.values.some(
        (item) => item.value.toLowerCase() === value.toLowerCase(),
      )
    ) {
      setError(`${option.name || "This option"} already has ${value}.`);
      return;
    }
    const next = options.map((item) =>
      item.key === option.key
        ? {
            ...item,
            values: [...item.values, { key: makeKey(), value, names: {} }],
          }
        : item,
    );
    if (countOptionVariants(next) > maxVariants) {
      setError(`That makes more than ${maxVariants} variants.`);
      return;
    }
    setDraftErrors((current) => ({ ...current, [option.key]: undefined }));
    setDrafts((current) => ({ ...current, [option.key]: "" }));
    onChange(next);
  }

  function removeValue(option: OptionDraft, index: number, valueKey: string) {
    flushSync(() =>
      onChange(
        options.map((item) =>
          item.key === option.key
            ? {
                ...item,
                values: item.values.filter((value) => value.key !== valueKey),
              }
            : item,
        ),
      ),
    );
    document.getElementById(fieldId(`options.${index}.values`))?.focus();
  }

  return (
    <div className="flex flex-col border-b border-border">
      {errors.options ? (
        <p
          id={fieldId("options")}
          tabIndex={-1}
          role="alert"
          className="pt-2 text-[0.8125rem] text-destructive"
        >
          {errors.options}
        </p>
      ) : null}
      {options.map((option, index) => {
        const label = option.name || `Option ${index + 1}`;
        const without = options.filter((item) => item.key !== option.key);
        const isOptionLocked = isOrderedWithout(without);
        const optionErrors = [
          errors[`options.${index}.name`],
          errors[`options.${index}.values`],
          draftErrors[option.key],
          ...option.values.map(
            (_, valueIndex) => errors[`options.${index}.values.${valueIndex}`],
          ),
        ].filter(Boolean);
        return (
          <div
            key={option.key}
            role="group"
            aria-label={label}
            className="grid grid-cols-[minmax(0,1fr)_2rem] items-start gap-x-2 gap-y-1.5 border-b border-border px-0.5 py-2 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)_2rem]"
          >
            <input type="hidden" name="optionId" value={option.id ?? ""} />
            <label className="min-w-0">
              <span className="sr-only">Option {index + 1} name</span>
              <Input
                id={fieldId(`options.${index}.name`)}
                name="optionName"
                lang={lang}
                dir={dir}
                maxLength={maxOptionTextLength}
                autoComplete="off"
                placeholder="Size"
                value={option.name}
                className="h-7.5 text-[0.8125rem] font-medium md:text-[0.8125rem]"
                aria-invalid={
                  errors[`options.${index}.name`] ? true : undefined
                }
                onChange={(event) =>
                  updateOption(option.key, { name: event.target.value })
                }
              />
            </label>
            <ul
              aria-label={`${label} values`}
              className="flex min-w-0 flex-wrap items-center gap-1.5 max-sm:col-span-2 max-sm:row-start-2"
            >
              {option.values.map((value, valueIndex) => {
                const isLocked = isOrderedWithout(
                  options.map((item) =>
                    item.key === option.key
                      ? {
                          ...item,
                          values: item.values.filter(
                            (other) => other.key !== value.key,
                          ),
                        }
                      : item,
                  ),
                );
                const valueError =
                  errors[`options.${index}.values.${valueIndex}`];
                return (
                  <li
                    key={value.key}
                    className={cn(
                      "flex h-7 items-center rounded-md bg-muted ps-0.5 pe-0.5 inset-ring-1 inset-ring-border focus-within:ring-3 focus-within:ring-ring/50 focus-within:inset-ring-ring",
                      valueError && "inset-ring-destructive",
                    )}
                  >
                    <input
                      type="hidden"
                      name={`optionValueId.${index}`}
                      value={value.id ?? ""}
                    />
                    <input
                      id={fieldId(`options.${index}.values.${valueIndex}`)}
                      name={`optionValue.${index}`}
                      lang={lang}
                      dir={dir}
                      maxLength={maxOptionTextLength}
                      autoComplete="off"
                      aria-label={`${label} value ${valueIndex + 1}`}
                      aria-invalid={valueError ? true : undefined}
                      value={value.value}
                      className="field-sizing-content h-6 min-w-6 rounded-sm bg-transparent px-1.5 text-[0.8125rem] outline-none"
                      onChange={(event) =>
                        updateOption(option.key, {
                          values: option.values.map((item) =>
                            item.key === value.key
                              ? { ...item, value: event.target.value }
                              : item,
                          ),
                        })
                      }
                    />
                    <TooltipButton
                      label={
                        isLocked
                          ? `An ordered variant uses ${value.value}, so it can't be removed`
                          : `Remove ${value.value || `value ${valueIndex + 1}`}`
                      }
                      aria-disabled={isLocked ? "true" : undefined}
                      className="size-6 text-muted-foreground hover:text-foreground aria-disabled:opacity-50"
                      onClick={() => {
                        if (!isLocked) {
                          removeValue(option, index, value.key);
                        }
                      }}
                    >
                      <XIcon aria-hidden="true" className="size-3" />
                    </TooltipButton>
                  </li>
                );
              })}
              <li>
                <input
                  id={fieldId(`options.${index}.values`)}
                  lang={lang}
                  dir={dir}
                  maxLength={maxOptionTextLength}
                  autoComplete="off"
                  aria-label={`Add a ${label} value`}
                  aria-invalid={
                    errors[`options.${index}.values`] || draftErrors[option.key]
                      ? true
                      : undefined
                  }
                  placeholder={option.values.length > 0 ? "Add" : "52mm"}
                  value={drafts[option.key] ?? ""}
                  className="field-sizing-content h-7 min-w-16 rounded-md border border-dashed border-border bg-transparent px-2 text-[0.8125rem] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  onChange={(event) => {
                    const text = event.target.value;
                    setDrafts((current) => ({
                      ...current,
                      [option.key]: text,
                    }));
                    setDraftErrors((current) => ({
                      ...current,
                      [option.key]: undefined,
                    }));
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    addValue(option);
                  }}
                  onBlur={() => addValue(option)}
                />
              </li>
            </ul>
            <div className="flex justify-end max-sm:col-start-2 max-sm:row-start-1">
              <TooltipButton
                label={
                  isOptionLocked
                    ? `Ordered variants need ${label}, so it can't be removed`
                    : `Remove ${label}`
                }
                aria-disabled={isOptionLocked ? "true" : undefined}
                className="text-muted-foreground hover:text-destructive aria-disabled:opacity-50"
                onClick={() => {
                  if (isOptionLocked) return;
                  flushSync(() => onChange(without));
                  document.getElementById(fieldId("add-option"))?.focus();
                }}
              >
                <Trash2Icon aria-hidden="true" className="size-3.5" />
              </TooltipButton>
            </div>
            {optionErrors.length > 0 ? (
              <div className="col-span-full flex flex-col gap-0.5 px-1">
                {optionErrors.map((message) => (
                  <FieldError key={message}>{message}</FieldError>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
      {options.length < maxOptions ? (
        <div className="py-1.5">
          <Button
            id={fieldId("add-option")}
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground"
            onClick={onAddOption}
          >
            <PlusIcon aria-hidden="true" />
            {options.length === 0
              ? "Add options like size or color"
              : "Add another option"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
