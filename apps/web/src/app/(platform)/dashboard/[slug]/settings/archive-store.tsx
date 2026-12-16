"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@skateshop/ui/components/alert-dialog";
import { Button } from "@skateshop/ui/components/button";
import { useActionState } from "react";

import { archiveStoreAction, type ArchiveStoreState } from "./actions";

interface ArchiveStoreProps {
  storeSlug: string;
  storeName: string;
  storeHost: string;
  maxStores: number;
}

const initialArchiveState: ArchiveStoreState = {};

export function ArchiveStore({
  storeSlug,
  storeName,
  storeHost,
  maxStores,
}: ArchiveStoreProps) {
  const [archiveState, archiveAction, isArchiving] = useActionState(
    archiveStoreAction.bind(null, storeSlug),
    initialArchiveState,
  );

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm leading-4.5 font-medium text-foreground">
          Archive
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
          Close this store and free one of your store slots.
        </p>
      </div>

      <div className="flex flex-col items-start gap-3 p-5">
        <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
          Archiving takes{" "}
          <span dir="ltr" className="font-mono text-xs text-foreground">
            {storeHost}
          </span>{" "}
          offline and removes it from your dashboard. Past orders and products
          stay intact.
        </p>
        <AlertDialog dismissible={!isArchiving}>
          <AlertDialogTrigger
            render={<Button type="button" variant="destructive" size="sm" />}
          >
            Archive store
          </AlertDialogTrigger>
          <AlertDialogBackdrop />
          <AlertDialogContent>
            <div className="flex flex-col gap-1.5">
              <AlertDialogTitle>Archive {storeName}?</AlertDialogTitle>
              <AlertDialogDescription>
                {storeHost} will go offline immediately and leave your
                dashboard. Past orders and products stay intact, and you'll free
                one of your {maxStores} store slots.
              </AlertDialogDescription>
            </div>
            {archiveState.error ? (
              <p role="alert" className="text-sm text-destructive">
                {archiveState.error}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <AlertDialogClose
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isArchiving}
                  />
                }
              >
                Cancel
              </AlertDialogClose>
              <form action={archiveAction}>
                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  disabled={isArchiving}
                >
                  {isArchiving ? "Archiving…" : "Archive store"}
                </Button>
              </form>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </section>
  );
}
