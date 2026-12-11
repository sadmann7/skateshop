"use client";

import { Button, buttonVariants } from "@skateshop/ui/components/button";
import { CalendarMonths } from "@skateshop/ui/components/calendar";
import {
  createDatePickerController,
  DatePickerContent,
  DatePicker as DatePickerPrimitive,
  DatePickerTrigger,
} from "@ui-sdk/react/date-picker";
import { cn } from "cn";
import { CalendarIcon } from "lucide-react";
import * as React from "react";

interface DatePickerProps extends Omit<
  React.ComponentProps<"button">,
  "value" | "defaultValue" | "onChange" | "dir"
> {
  value: string | null;
  onValueChange: (value: string | null) => void;
  name?: string;
  min?: string;
  max?: string;
  locale?: string;
  dir?: string;
  placeholder?: string;
  clearLabel?: string;
}

function DatePicker({
  value,
  onValueChange,
  name,
  min,
  max,
  disabled,
  locale = "en-US",
  dir,
  placeholder = "Pick a date",
  clearLabel,
  className,
  "aria-labelledby": labelledBy,
  ...props
}: DatePickerProps) {
  const [controller] = React.useState(createDatePickerController);
  const dateTextId = React.useId();
  const dateText = value ? formatIsoDate(value, locale) : null;

  return (
    <DatePickerPrimitive
      controller={controller}
      value={value}
      onValueChange={(next) =>
        onValueChange(typeof next === "string" ? next : null)
      }
      name={name}
      min={min}
      max={max}
      disabled={disabled}
      locale={locale}
      weekdayFormat="narrow"
      className="contents"
    >
      <DatePickerTrigger
        className={cn(
          buttonVariants({ variant: "outline" }),
          "w-full justify-start gap-2 bg-card px-3 font-normal dark:bg-input/30 data-open:bg-muted",
          !dateText && "text-muted-foreground",
          className,
        )}
        aria-labelledby={labelledBy ? `${labelledBy} ${dateTextId}` : undefined}
        {...props}
      >
        <CalendarIcon aria-hidden="true" className="text-muted-foreground" />
        <bdi id={dateTextId} lang={locale} dir={dir} className="truncate">
          {dateText ?? placeholder}
        </bdi>
      </DatePickerTrigger>
      <DatePickerContent
        align="start"
        sideOffset={4}
        className="z-50 flex w-auto origin-(--transform-origin) flex-col rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
      >
        <div
          lang={locale}
          dir={dir}
          className="group/calendar p-2 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(8)]"
        >
          <CalendarMonths shortWeekdays={false} />
        </div>
        {clearLabel && value ? (
          <div className="border-t border-border p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                controller.clear();
                controller.close();
              }}
            >
              {clearLabel}
            </Button>
          </div>
        ) : null}
      </DatePickerContent>
    </DatePickerPrimitive>
  );
}

function formatIsoDate(value: string, locale: string) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export { DatePicker };
