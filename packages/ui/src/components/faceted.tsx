"use client";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxSeparator,
  ComboboxStatus,
  ComboboxTrigger,
} from "@ui-sdk/react/combobox";
import { cn } from "cn";
import { CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react";
import * as React from "react";

type FacetedSelectedValue<Multiple extends boolean> = Multiple extends true
  ? string[]
  : string;

interface FacetedOption {
  label: string;
  value: string;
}

interface FacetedContextValue {
  values: string[];
  items: FacetedOption[];
  labels: Map<string, string>;
  multiple: boolean;
  trigger: HTMLButtonElement | null;
  setTrigger: (trigger: HTMLButtonElement | null) => void;
}

const CLEAR_VALUE = "\u0000faceted-clear";

const FacetedContext = React.createContext<FacetedContextValue | null>(null);

function useFacetedContext(name: string) {
  const context = React.useContext(FacetedContext);
  if (!context) {
    throw new Error(`\`${name}\` must be used within \`Faceted\`.`);
  }
  return context;
}

function getSelectedValues(value: string | string[] | null | undefined) {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

interface FacetedProps<Multiple extends boolean = false> {
  value?: FacetedSelectedValue<Multiple>;
  defaultValue?: FacetedSelectedValue<Multiple>;
  onValueChange?: (value: FacetedSelectedValue<Multiple> | undefined) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  items?: FacetedOption[];
  multiple?: Multiple;
  children?: React.ReactNode;
}

function Faceted<Multiple extends boolean = false>(
  props: FacetedProps<Multiple>,
) {
  const {
    value,
    defaultValue,
    onValueChange,
    open,
    defaultOpen,
    onOpenChange,
    items = [],
    multiple = false,
    children,
  } = props;
  const isValueControlled = Object.hasOwn(props, "value");
  const [uncontrolledValue, setUncontrolledValue] = React.useState<
    string | string[] | undefined
  >(defaultValue);
  const [query, setQuery] = React.useState("");
  const [trigger, setTrigger] = React.useState<HTMLButtonElement | null>(null);

  const values = getSelectedValues(
    isValueControlled ? value : uncontrolledValue,
  );
  const labels = new Map(items.map((item) => [item.value, item.label]));

  function commitValue(nextValues: string[]) {
    const next = multiple ? nextValues : nextValues[0];
    onValueChange?.(next as FacetedSelectedValue<Multiple> | undefined);
    if (!isValueControlled) setUncontrolledValue(next);
  }

  function onComboboxValueChange(next: string | string[] | null) {
    const nextValues = getSelectedValues(next);
    if (nextValues.includes(CLEAR_VALUE)) {
      commitValue([]);
      return;
    }
    commitValue(nextValues);
  }

  const comboboxProps = {
    itemToLabel: (item: string) => labels.get(item) ?? item,
    query,
    onQueryChange: (nextQuery: string) => setQuery(nextQuery),
    open,
    defaultOpen,
    onOpenChange: (nextOpen: boolean) => {
      if (nextOpen) setQuery("");
      onOpenChange?.(nextOpen);
    },
    onOpenChangeComplete: (nextOpen: boolean) => {
      if (!nextOpen) trigger?.focus();
    },
  };

  return (
    <FacetedContext
      value={{
        values,
        items,
        labels,
        multiple,
        trigger,
        setTrigger,
      }}
    >
      {multiple ? (
        <Combobox
          multiple
          value={values}
          onValueChange={onComboboxValueChange}
          {...comboboxProps}
        >
          {children}
        </Combobox>
      ) : (
        <Combobox
          value={values[0] ?? null}
          onValueChange={onComboboxValueChange}
          {...comboboxProps}
        >
          {children}
        </Combobox>
      )}
    </FacetedContext>
  );
}

function FacetedTrigger({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxTrigger>) {
  const { setTrigger } = useFacetedContext("FacetedTrigger");

  return (
    <ComboboxTrigger
      ref={setTrigger}
      data-slot="faceted-trigger"
      className={cn(
        "justify-between text-start has-[>[data-slot=faceted-value]>[data-slot=faceted-badge-list]]:ps-1",
        className,
      )}
      {...props}
    />
  );
}

interface FacetedValueProps {
  placeholder?: React.ReactNode;
  children?: React.ReactNode | ((selected: FacetedOption[]) => React.ReactNode);
}

function FacetedValue({
  placeholder = "Select options...",
  children,
}: FacetedValueProps) {
  const { values, labels, multiple } = useFacetedContext("FacetedValue");
  const selected = values.map((value) => ({
    value,
    label: labels.get(value) ?? value,
  }));

  if (typeof children === "function") return children(selected);
  if (children != null) return children;

  const [item] = selected;

  return (
    <span
      data-slot="faceted-value"
      className={cn(
        "flex w-full min-w-0 items-center gap-1",
        values.length === 0 && "text-muted-foreground",
      )}
    >
      {multiple && values.length > 0 ? (
        <FacetedBadgeList className="min-w-0 flex-nowrap">
          {values.length > 2 ? (
            <FacetedBadge>
              <bdi>{values.length} selected</bdi>
            </FacetedBadge>
          ) : (
            selected.map((selectedItem) => (
              <FacetedBadge key={selectedItem.value}>
                <bdi className="truncate">{selectedItem.label}</bdi>
              </FacetedBadge>
            ))
          )}
        </FacetedBadgeList>
      ) : (
        <bdi className="truncate">{item ? item.label : placeholder}</bdi>
      )}
      <ChevronDownIcon
        aria-hidden="true"
        className="ms-auto size-4 shrink-0 text-muted-foreground"
      />
    </span>
  );
}

function FacetedBadgeList({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="faceted-badge-list"
      className={cn(
        "flex w-max max-w-full flex-wrap items-center gap-1",
        className,
      )}
      {...props}
    />
  );
}

function FacetedBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="faceted-badge"
      className={cn(
        "flex h-5 w-fit max-w-full min-w-0 items-center justify-center gap-1 rounded-sm bg-muted px-1.5 text-xs font-medium whitespace-nowrap text-foreground [&_svg]:pointer-events-none [&_svg]:size-3 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

function FacetedContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof ComboboxContent>) {
  const { trigger } = useFacetedContext("FacetedContent");

  return (
    <ComboboxContent
      data-slot="faceted-content"
      anchor={trigger}
      align="start"
      sideOffset={6}
      collisionPadding={8}
      className={cn(
        "z-50 flex w-50 origin-(--transform-origin) flex-col overflow-hidden rounded-[10px] border border-border bg-popover p-0.5 text-popover-foreground shadow-[0_8px_24px_oklch(0_0_0/0.08)] transition-[opacity,scale] duration-100 outline-none [--list-height:var(--available-height)] data-ending-style:scale-97 data-ending-style:opacity-0 data-starting-style:scale-97 data-starting-style:opacity-0 motion-reduce:transition-none dark:shadow-[0_8px_24px_oklch(0_0_0/0.35)]",
        className,
      )}
      {...props}
    >
      {children}
    </ComboboxContent>
  );
}

function FacetedInput({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxInput>) {
  return (
    <div
      data-slot="faceted-input-wrapper"
      className="-mx-0.5 -mt-0.5 mb-0.5 flex h-9 items-center gap-2 border-b border-border px-3"
    >
      <SearchIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
      <ComboboxInput
        autoFocus
        aria-label={props["aria-label"] ?? props.placeholder}
        data-slot="faceted-input"
        className={cn(
          "h-full w-full min-w-0 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    </div>
  );
}

function FacetedList({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxList>) {
  return (
    <ComboboxList
      data-slot="faceted-list"
      className={cn(
        "max-h-[min(--spacing(75),var(--list-height))] scroll-py-1 overflow-x-hidden overflow-y-auto outline-none",
        className,
      )}
      {...props}
    />
  );
}

function FacetedEmpty({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxEmpty>) {
  return (
    <ComboboxEmpty
      data-slot="faceted-empty"
      className={cn(
        "hidden py-6 text-center text-sm text-muted-foreground data-empty:block",
        className,
      )}
      {...props}
    />
  );
}

function FacetedLoading({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxStatus>) {
  return (
    <ComboboxStatus
      data-slot="faceted-loading"
      className={cn(
        "py-6 text-center text-sm text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function FacetedGroup({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxGroup>) {
  return (
    <ComboboxGroup
      data-slot="faceted-group"
      className={cn("p-0.5", className)}
      {...props}
    />
  );
}

const facetedItemClassName =
  "group/faceted-item relative flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-muted data-highlighted:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

interface FacetedItemProps extends Omit<
  React.ComponentProps<typeof ComboboxItem>,
  "value"
> {
  value: string;
}

function FacetedItem({ value, label, className, ...props }: FacetedItemProps) {
  const { labels } = useFacetedContext("FacetedItem");

  return (
    <ComboboxItem
      data-slot="faceted-item"
      value={value}
      label={label ?? labels.get(value) ?? value}
      className={cn(facetedItemClassName, className)}
      {...props}
    />
  );
}

function FacetedItemIndicator({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="faceted-item-indicator"
      className={cn(
        "ms-auto grid place-items-center *:col-start-1 *:row-start-1",
        className,
      )}
      {...props}
    >
      {children != null && (
        <span className="font-mono text-xs text-muted-foreground group-data-selected/faceted-item:invisible">
          <span className="sr-only">, </span>
          {children}
        </span>
      )}
      <ComboboxItemIndicator
        keepMounted
        className="flex not-data-selected:invisible"
      >
        <CheckIcon aria-hidden="true" className="size-4" />
      </ComboboxItemIndicator>
    </span>
  );
}

function FacetedClear({
  className,
  children = "Clear",
  ...props
}: Omit<React.ComponentProps<typeof ComboboxItem>, "value">) {
  const { values } = useFacetedContext("FacetedClear");

  if (values.length === 0) return null;

  return (
    <>
      <FacetedSeparator />
      <FacetedGroup>
        <ComboboxItem
          data-slot="faceted-clear"
          value={CLEAR_VALUE}
          label={typeof children === "string" ? children : "Clear"}
          className={cn(facetedItemClassName, "justify-center", className)}
          {...props}
        >
          {children}
        </ComboboxItem>
      </FacetedGroup>
    </>
  );
}

function FacetedSeparator({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxSeparator>) {
  return (
    <ComboboxSeparator
      data-slot="faceted-separator"
      className={cn("my-0.5 h-px w-full bg-border", className)}
      {...props}
    />
  );
}

export {
  Faceted,
  FacetedBadge,
  FacetedBadgeList,
  FacetedClear,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedLoading,
  FacetedSeparator,
  FacetedTrigger,
  FacetedValue,
};
