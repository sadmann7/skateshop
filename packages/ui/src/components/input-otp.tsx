"use client";

import * as OTPInputPrimitive from "@ui-sdk/react/otp-input";
import { cn } from "cn";
import { MinusIcon } from "lucide-react";
import * as React from "react";

const REGEXP_ONLY_DIGITS = /^\d+$/;
const REGEXP_ONLY_CHARS = /^[a-zA-Z]+$/;
const REGEXP_ONLY_DIGITS_AND_CHARS = /^[a-zA-Z0-9]+$/;

function InputOTP({
  className,
  containerClassName,
  ...props
}: React.ComponentProps<typeof OTPInputPrimitive.OTPInput> & {
  containerClassName?: string;
}) {
  return (
    <OTPInputPrimitive.OTPInput
      className={cn(
        "group/input-otp flex items-center gap-2 has-disabled:opacity-50 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        containerClassName,
        className,
      )}
      {...props}
    />
  );
}

function InputOTPGroup({
  className,
  ...props
}: React.ComponentProps<typeof OTPInputPrimitive.OTPInputGroup>) {
  return (
    <OTPInputPrimitive.OTPInputGroup
      className={cn(
        "flex items-center rounded-lg has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 dark:has-aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    />
  );
}

function InputOTPSlot({
  className,
  ...props
}: React.ComponentProps<typeof OTPInputPrimitive.OTPInputSlot>) {
  return (
    <OTPInputPrimitive.OTPInputSlot
      className={cn(
        "relative flex size-8 items-center justify-center border-y border-e border-input text-sm transition-all outline-none group-has-aria-invalid/input-otp:border-destructive first:rounded-s-lg first:border-s last:rounded-e-lg aria-invalid:border-destructive data-[active=true]:z-10 data-[active=true]:border-ring data-[active=true]:ring-3 data-[active=true]:ring-ring/50 data-[active=true]:group-has-aria-invalid/input-otp:border-destructive data-[active=true]:group-has-aria-invalid/input-otp:ring-destructive/20 data-[active=true]:aria-invalid:border-destructive data-[active=true]:aria-invalid:ring-destructive/20 dark:bg-input/30 dark:data-[active=true]:aria-invalid:ring-destructive/40",
        className,
      )}
      render={(slotProps, state) => (
        <div {...slotProps} data-active={state.active ? "true" : undefined} />
      )}
      {...props}
    >
      {(state) => (
        <>
          {state.char}
          {state.hasFakeCaret && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-4 w-px animate-caret-blink bg-foreground duration-1000" />
            </div>
          )}
        </>
      )}
    </OTPInputPrimitive.OTPInputSlot>
  );
}

function InputOTPSeparator({
  ...props
}: React.ComponentProps<typeof OTPInputPrimitive.OTPInputSeparator>) {
  return (
    <OTPInputPrimitive.OTPInputSeparator
      className="flex items-center [&_svg:not([class*='size-'])]:size-4"
      {...props}
    >
      <MinusIcon aria-hidden="true" />
    </OTPInputPrimitive.OTPInputSeparator>
  );
}

export {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
  InputOTPSeparator,
  REGEXP_ONLY_CHARS,
  REGEXP_ONLY_DIGITS,
  REGEXP_ONLY_DIGITS_AND_CHARS,
};
