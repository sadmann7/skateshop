"use client";

import type {
  ColumnSelectOption,
  DataGridCellProps,
  NavigationDirection,
  StopEditingOptions,
} from "@skateshop/ui/lib/data-grid-types";
import type { RowData } from "@tanstack/react-table";

import { ownerDocument } from "@base-ui/utils/owner";
import { platform } from "@base-ui/utils/platform";
import { useIsoLayoutEffect } from "@base-ui/utils/useIsoLayoutEffect";
import { Badge } from "@skateshop/ui/components/badge";
import {
  DataGridCell,
  useCellValue,
} from "@skateshop/ui/components/data-grid/data-grid-cell";
import {
  Select,
  SelectContent,
  SelectItem,
} from "@skateshop/ui/components/select";
import {
  execInsertText,
  formatNumberForDisplay,
  getColumnLabel,
  getColumnVariantOptions,
  getNumberCellValue,
  getOptionCellValue,
  getOptionLabel,
  getTextCellValue,
  moveCaretToEdge,
  moveCaretToEnd,
  replaceEditableText,
} from "@skateshop/ui/lib/data-grid-utils";
import { cn } from "cn";
import * as React from "react";

export function ShortTextCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { onCommit, onCancel, textProps } = useEditableText(props);

  return (
    <DataGridCell<TData>
      {...props}
      onCommit={onCommit}
      onCancel={onCancel}
      commitOnEnter
    >
      <EditableText {...textProps} />
    </DataGridCell>
  );
}

export function NumberCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { cell, isEditing, readOnly } = props;
  const initialValue = getNumberCellValue(useCellValue(cell));
  const { value, setDraftValue, clearDraft } = useCellDraft({
    key: initialValue,
    fallback: String(initialValue ?? ""),
    enabled: isEditing,
  });
  const inputRef = React.useRef<HTMLInputElement>(null);
  const isCancelingRef = React.useRef(false);
  const prevIsEditingRef = React.useRef(false);

  const numberMeta = getColumnVariantOptions(cell.column, "number");
  const min = numberMeta?.min;
  const max = numberMeta?.max;
  const step = numberMeta?.step;
  const format = numberMeta?.format;
  const parseValue = cell.column.columnDef.meta?.parseValue;
  const displayNumber = getNumberCellValue(value);
  const inputMode =
    min !== undefined && min >= 0
      ? Number.isInteger(min) && (step === undefined || Number.isInteger(step))
        ? "numeric"
        : "decimal"
      : undefined;

  const onSave = React.useCallback(
    (options?: StopEditingOptions) => {
      const parsed =
        value.trim() === "" ? null : parseValue?.(value, initialValue);
      const numValue = Number(value);
      const nextValue =
        parsed !== undefined
          ? parsed
          : Number.isFinite(numValue)
            ? numValue
            : null;
      if (!readOnly && nextValue !== initialValue) {
        cell.setValue(nextValue);
      }
      clearDraft();
      cell.table.stopEditing(options);
    },
    [cell, initialValue, value, readOnly, clearDraft, parseValue],
  );

  const onBlur = React.useCallback(() => {
    // Escape blurs too, and the typed value hasn't been cleared by then.
    if (isCancelingRef.current) {
      isCancelingRef.current = false;
      cell.table.stopEditing();
      return;
    }
    onSave();
  }, [cell, onSave]);

  const onChange = React.useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setDraftValue(event.target.value);
    },
    [setDraftValue],
  );

  const onCancel = React.useCallback(() => {
    clearDraft();
    isCancelingRef.current = true;
    inputRef.current?.blur();
  }, [clearDraft]);

  const onInputKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      const edge = getInlineNavigationEdge(event);
      if (!edge) return;

      const isPageKey = event.key === "PageUp" || event.key === "PageDown";
      // Gecko keeps input selection private, so only block keys that scroll.
      if (platform.engine.gecko) {
        if (isPageKey || (platform.os.mac && !event.shiftKey)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const input = event.currentTarget;
      const selection = ownerDocument(input).getSelection();
      if (selection && typeof selection.modify === "function") {
        selection.modify(
          event.shiftKey ? "extend" : "move",
          edge === "start" ? "backward" : "forward",
          "lineboundary",
        );
      }
      input.scrollLeft =
        edge === "start"
          ? 0
          : getComputedStyle(input).direction === "rtl"
            ? -input.scrollWidth
            : input.scrollWidth;
    },
    [],
  );

  React.useEffect(() => {
    const wasEditing = prevIsEditingRef.current;
    prevIsEditingRef.current = isEditing;

    if (isEditing && !wasEditing && inputRef.current) {
      isCancelingRef.current = false;
      inputRef.current.focus();

      const pendingChar = getPendingChar(cell);
      if (pendingChar) {
        inputRef.current.select();
        if (!execInsertText(pendingChar)) {
          setDraftValue(pendingChar);
        }
      }
    }
  }, [cell, isEditing, setDraftValue]);

  return (
    <DataGridCell<TData>
      {...props}
      onCommit={onSave}
      onCancel={onCancel}
      commitOnEnter
    >
      {isEditing ? (
        <input
          aria-label={getColumnLabel(cell.column)}
          type={parseValue ? "text" : "number"}
          inputMode={inputMode}
          ref={inputRef}
          min={min}
          max={max}
          step={step}
          className="w-full [appearance:textfield] border-none bg-transparent p-0 outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          defaultValue={value}
          onChange={onChange}
          onBlur={onBlur}
          onKeyDown={onInputKeyDown}
        />
      ) : (
        <span
          data-slot="data-grid-cell-content"
          dir="auto"
          className="tabular-nums"
        >
          {displayNumber === null
            ? ""
            : formatNumberForDisplay(displayNumber, format)}
        </span>
      )}
    </DataGridCell>
  );
}

const noOptions: ColumnSelectOption[] = [];

export function SelectCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { cell, isEditing, readOnly } = props;
  const value = getOptionCellValue(useCellValue(cell)) ?? null;
  const cellRef = React.useRef<HTMLDivElement>(null);
  const [anchor] = React.useState(() => ({
    getBoundingClientRect: () =>
      cellRef.current?.getBoundingClientRect() ?? new DOMRect(),
  }));
  const options =
    getColumnVariantOptions(cell.column, "select")?.options ?? noOptions;
  const label = value === null ? null : getOptionLabel(options, value);

  const pendingDirectionRef = React.useRef<NavigationDirection | null>(null);

  function onValueChange(newValue: string | null) {
    if (!readOnly && newValue !== null && newValue !== value) {
      cell.setValue(newValue);
    }
    cell.table.stopEditing();
  }

  function onOpenChange(open: boolean) {
    if (!open) cell.table.stopEditing();
  }

  // The select returns focus to the cell as it closes, so Tab moves on after that.
  function navigatePending() {
    const direction = pendingDirectionRef.current;
    pendingDirectionRef.current = null;
    if (direction) cell.table.navigate(direction);
  }

  function onOpenChangeComplete(open: boolean) {
    if (!open) navigatePending();
  }

  function onCellFocus(event: React.FocusEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) navigatePending();
  }

  function onContentKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    event.preventDefault();
    event.stopPropagation();
    pendingDirectionRef.current = event.shiftKey ? "shift+tab" : "tab";
    cell.table.stopEditing();
  }

  return (
    <DataGridCell<TData> {...props} ref={cellRef} onFocus={onCellFocus}>
      <Select
        items={options}
        value={value}
        open={isEditing && !readOnly}
        onOpenChange={onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        onValueChange={onValueChange}
      >
        <SelectContent
          data-grid-cell-editor=""
          aria-label={getColumnLabel(cell.column)}
          anchor={anchor}
          align="start"
          alignItemWithTrigger={false}
          className="min-w-(--anchor-width) p-1"
          onKeyDown={onContentKeyDown}
        >
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {label ? (
        <Badge
          data-slot="data-grid-cell-content"
          dir="auto"
          variant="secondary"
          className="max-w-full"
        >
          <span className="truncate">{label}</span>
        </Badge>
      ) : null}
    </DataGridCell>
  );
}

interface UseEditableTextOptions<
  TData extends RowData,
> extends DataGridCellProps<TData> {
  parse?: (text: string) => string | null;
}

function useEditableText<TData extends RowData>({
  cell,
  isEditing,
  readOnly,
  parse = parsePlainText,
}: UseEditableTextOptions<TData>) {
  const initialValue = getTextCellValue(useCellValue(cell));
  const { value, setDraftValue, clearDraft } = useCellDraft({
    key: initialValue,
    fallback: initialValue,
    enabled: isEditing,
  });
  const textRef = React.useRef<HTMLDivElement>(null);
  const prevIsEditingRef = React.useRef(false);

  useIsoLayoutEffect(() => {
    const element = textRef.current;
    if (!isEditing && element && element.textContent !== initialValue) {
      element.textContent = initialValue;
    }
  }, [initialValue, isEditing]);

  React.useEffect(() => {
    const wasEditing = prevIsEditingRef.current;
    prevIsEditingRef.current = isEditing;
    const element = textRef.current;
    if (!element) return;

    if (isEditing && !wasEditing) {
      element.focus();

      if (!element.textContent && value) {
        element.textContent = value;
      }

      const pendingChar = getPendingChar(cell);
      if (pendingChar) {
        replaceEditableText(element, pendingChar);
      } else if (element.textContent) {
        moveCaretToEnd(element);
      }
    } else if (!isEditing && wasEditing) {
      element.scrollLeft = 0;
    }
  }, [cell, isEditing, value]);

  const onSave = React.useCallback(
    (options?: StopEditingOptions) => {
      const value = parse(textRef.current?.textContent ?? "");
      if (!readOnly && value !== parse(initialValue)) {
        cell.setValue(value);
      }
      clearDraft();
      cell.table.stopEditing(options);
    },
    [cell, parse, initialValue, readOnly, clearDraft],
  );

  const onBlur = React.useCallback(() => onSave(), [onSave]);

  const onInput = React.useCallback(
    (event: React.InputEvent<HTMLDivElement>) => {
      setDraftValue(event.currentTarget.textContent ?? "");
    },
    [setDraftValue],
  );

  const onCancel = React.useCallback(() => {
    clearDraft();
    const element = textRef.current;
    if (!element) return;
    // Blurring saves the DOM text, so the typed text is undone first.
    element.textContent = initialValue;
    element.blur();
  }, [initialValue, clearDraft]);

  const onKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!isEditing) return;
      const edge = getInlineNavigationEdge(event);
      if (!edge) return;
      event.preventDefault();
      event.stopPropagation();
      moveCaretToEdge(event.currentTarget, edge, event.shiftKey);
    },
    [isEditing],
  );

  return {
    value,
    onCommit: onSave,
    onCancel,
    textProps: {
      ref: textRef,
      isEditing,
      label: getColumnLabel(cell.column),
      value,
      onBlur,
      onInput,
      onKeyDown,
    },
  };
}

function parsePlainText(text: string) {
  return text;
}

interface EditableTextProps extends React.ComponentProps<"div"> {
  isEditing: boolean;
  label: string;
  value: string;
}

function EditableText({
  isEditing,
  label,
  value,
  className,
  ...props
}: EditableTextProps) {
  return (
    <div
      role={isEditing ? "textbox" : undefined}
      aria-label={isEditing ? label : undefined}
      data-slot="data-grid-cell-content"
      dir="auto"
      contentEditable={isEditing}
      tabIndex={-1}
      suppressContentEditableWarning
      {...props}
      className={cn(
        "size-full overflow-hidden outline-none",
        {
          "whitespace-nowrap **:inline **:whitespace-nowrap [&_br]:hidden":
            isEditing,
        },
        className,
      )}
    >
      {isEditing ? "" : value}
    </div>
  );
}

interface UseCellDraftOptions<TValue> {
  key: unknown;
  fallback: TValue;
  enabled?: boolean;
}

function useCellDraft<TValue>({
  key,
  fallback,
  enabled = true,
}: UseCellDraftOptions<TValue>) {
  const [draft, setDraft] = React.useState<{
    key: unknown;
    value: TValue;
  } | null>(null);
  const value =
    enabled && draft !== null && draft.key === key ? draft.value : fallback;

  const setDraftValue = React.useCallback(
    (newValue: TValue) => setDraft({ key, value: newValue }),
    [key],
  );

  const clearDraft = React.useCallback(() => setDraft(null), []);

  return { value, setDraftValue, clearDraft };
}
function getPendingChar<TData extends RowData>(
  cell: DataGridCellProps<TData>["cell"],
) {
  return cell.table.getEditingCell()?.pendingChar ?? null;
}

function getInlineNavigationEdge(
  event: React.KeyboardEvent,
): "start" | "end" | null {
  if (event.nativeEvent.isComposing || event.altKey) return null;
  if (event.key === "Home") return "start";
  if (event.key === "End") return "end";
  if (event.ctrlKey || event.metaKey) return null;
  if (event.key === "PageUp") return "start";
  if (event.key === "PageDown") return "end";
  return null;
}
