import { Show } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";

const arrowClassName =
  "transition-transform duration-200 ease-out group-hover/button:translate-x-0.75 motion-reduce:transition-none rtl:-scale-x-100 rtl:group-hover/button:-translate-x-0.75";

export function OpenStoreButton({
  size = "lg",
  className,
}: {
  size?: "default" | "lg" | "xl";
  className?: string;
}) {
  const buttonClassName = cn(
    "btn",
    size === "default" && "h-10 px-4 text-[15px]",
    size === "lg" && "h-12 px-5 text-base",
    size === "xl" &&
      "h-16 justify-between px-6 text-xl sm:h-20 sm:px-8 sm:text-2xl [&_svg:not([class*='size-'])]:size-6",
    className,
  );
  return (
    <>
      <Show when="signed-out">
        <Button className={buttonClassName} render={<Link href="/sign-up" />}>
          Open a store
          <ArrowRightIcon aria-hidden="true" className={arrowClassName} />
        </Button>
      </Show>
      <Show when="signed-in">
        <Button className={buttonClassName} render={<Link href="/dashboard" />}>
          Go to your stores
          <ArrowRightIcon aria-hidden="true" className={arrowClassName} />
        </Button>
      </Show>
    </>
  );
}
