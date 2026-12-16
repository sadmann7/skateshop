import { CheckIcon, LoaderCircleIcon, PlusIcon } from "lucide-react";

export const cardActionClassName =
  "s-ui relative inline-flex size-10 shrink-0 items-center justify-center rounded-(--s-radius-button) border-0 bg-(--s-background) p-0 text-(--s-foreground) shadow-(--s-badge-shadow) transition-[background-color,scale] duration-150 ease-out outline-none before:absolute before:-inset-1 hover:bg-(--s-subtle) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-background) active:scale-95 disabled:opacity-100 aria-expanded:bg-(--s-subtle) motion-reduce:transition-none dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/36%)] md:size-9 md:before:-inset-1.5 [&_svg]:size-4.5";

export type CardActionStatus = "idle" | "pending" | "added";

export function CardActionIcon({ status }: { status: CardActionStatus }) {
  return (
    <span
      aria-hidden="true"
      className="relative grid size-4.5 *:col-start-1 *:row-start-1 *:transition-[opacity,scale] *:duration-150 *:ease-out motion-reduce:*:transition-none"
    >
      <PlusIcon
        data-hidden={status === "idle" ? undefined : ""}
        className="data-hidden:scale-50 data-hidden:opacity-0"
      />
      <LoaderCircleIcon
        data-hidden={status === "pending" ? undefined : ""}
        className="data-hidden:scale-50 data-hidden:opacity-0 motion-safe:animate-spin"
      />
      <CheckIcon
        data-hidden={status === "added" ? undefined : ""}
        className="data-hidden:scale-50 data-hidden:opacity-0"
      />
    </span>
  );
}
