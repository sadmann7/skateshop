"use client";

import { Badge } from "@skateshop/ui/components/badge";
import { Button } from "@skateshop/ui/components/button";
import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
} from "@skateshop/ui/components/file-input";
import { FileSpreadsheetIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import type { ImportPlan, ImportPreview } from "@/lib/product-import";

import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { maxImportBytes } from "@/lib/product-import";

import { importProductsAction, type ImportResult } from "./actions";

const batchSize = 3;

type Step =
  | {
      name: "choose";
      error: string | null;
      isChecking: boolean;
      isReturning?: boolean;
    }
  | {
      name: "preview";
      fileName: string;
      preview: Extract<ImportPreview, { plans: ImportPlan[] }>;
    }
  | { name: "importing"; done: number; total: number }
  | {
      name: "done";
      results: ImportResult[];
      skipped: number;
      error: string | null;
    };

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium" });
}

function plural(count: number, one: string, many: string) {
  return `${count.toLocaleString("en")} ${count === 1 ? one : many}`;
}

export function ProductImport({ slug }: { slug: string }) {
  const [step, setStep] = useState<Step>({
    name: "choose",
    error: null,
    isChecking: false,
  });
  useLeaveGuard(step.name === "importing");

  async function onFile(file: File) {
    setStep({ name: "choose", error: null, isChecking: true });
    const formData = new FormData();
    formData.set("file", file);
    const preview: ImportPreview = await fetch(
      `/dashboard/${slug}/products/import/preview`,
      { method: "POST", body: formData },
    )
      .then((response) => response.json() as Promise<ImportPreview>)
      .catch(() => ({ error: "Couldn't read the file. Try again." }));
    if (preview.error !== undefined || !preview.plans) {
      setStep({ name: "choose", error: preview.error, isChecking: false });
      return;
    }
    setStep({ name: "preview", fileName: file.name, preview });
  }

  async function onImport(
    fileHash: string,
    plans: ImportPlan[],
    skipped: number,
  ) {
    const results: ImportResult[] = [];
    setStep({ name: "importing", done: 0, total: plans.length });
    for (let start = 0; start < plans.length; start += batchSize) {
      const batch = plans.slice(start, start + batchSize);
      const response = await importProductsAction(slug, {
        fileHash,
        plans: batch.map(({ handle, productId, images, input }) => ({
          handle,
          productId,
          images,
          input,
        })),
      }).catch(() => ({
        error: "The import stopped. Try the rest again.",
        isInterrupted: true,
      }));
      if ("error" in response && response.error !== undefined) {
        const isInterrupted = "isInterrupted" in response;
        const stopped = plans.slice(start).map((plan, index) => ({
          handle: plan.handle,
          productId: plan.productId,
          error:
            isInterrupted && index < batch.length
              ? "May not have been imported because the import stopped. Run the file again to finish."
              : "Not imported because the import stopped. Run the file again to finish.",
          failedImages: 0,
        }));
        setStep({
          name: "done",
          results: [...results, ...stopped],
          skipped,
          error: response.error,
        });
        return;
      }
      results.push(...response.results);
      setStep({
        name: "importing",
        done: results.length,
        total: plans.length,
      });
    }
    setStep({ name: "done", results, skipped, error: null });
  }

  if (step.name === "choose") {
    return (
      <div className="flex flex-col gap-3">
        <FileInput
          accept={[
            ".csv",
            ".tsv",
            ".txt",
            "text/csv",
            "text/tab-separated-values",
            "text/plain",
          ]}
          maxSize={maxImportBytes}
          disabled={step.isChecking}
          onValueChange={(_, details) => {
            const [file] = details.added;
            if (file) void onFile(file);
            details.cancel();
          }}
          onReject={() =>
            setStep({
              name: "choose",
              error: "Choose a CSV file up to 4 MB.",
              isChecking: false,
            })
          }
        >
          <FileInputDropzone className="gap-3 py-12">
            <FileSpreadsheetIcon
              aria-hidden="true"
              className="size-6 text-muted-foreground"
            />
            <p className="text-sm text-foreground">
              {step.isChecking ? "Checking the file…" : "Drop a CSV here or"}
            </p>
            {step.isChecking ? null : (
              <FileInputTrigger autoFocus={step.isReturning}>
                Choose file
              </FileInputTrigger>
            )}
          </FileInputDropzone>
        </FileInput>
        {step.error ? (
          <p role="alert" className="text-sm text-destructive">
            {step.error}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5 text-sm leading-5 text-muted-foreground">
          <p>
            Shopify's product export works as it is. Any other CSV needs a
            Handle or Title column and a Price column. Option1 Name and Value
            (up to Option3), Variant SKU, Variant Inventory Qty, Body (HTML),
            Status and Image Src are read when present.
          </p>
          <p>
            A product whose handle or SKUs match one you have is updated instead
            of added twice. Nothing is saved until you check the preview.
          </p>
        </div>
      </div>
    );
  }

  if (step.name === "preview") {
    const { plans, fileErrors, notices, fileHash } = step.preview;
    const pending = plans.filter((plan) => plan.importedAt === null);
    const ready = pending.filter((plan) => plan.errors.length === 0);
    const created = ready.filter((plan) => plan.action === "create").length;
    const updated = ready.length - created;
    const failed = pending.length - ready.length;
    const imported = plans.length - pending.length;
    const [firstImport] = plans
      .flatMap((plan) => (plan.importedAt ? [plan.importedAt] : []))
      .sort();
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{step.fileName}</span>
            {" · "}
            {[
              created > 0 ? `${created.toLocaleString("en")} new` : null,
              updated > 0 ? `${updated.toLocaleString("en")} to update` : null,
              failed > 0 ? `${failed.toLocaleString("en")} with errors` : null,
              imported > 0
                ? `${imported.toLocaleString("en")} already imported`
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || "No products found"}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setStep({
                  name: "choose",
                  error: null,
                  isChecking: false,
                  isReturning: true,
                })
              }
            >
              Choose another file
            </Button>
            <Button
              size="sm"
              disabled={ready.length === 0}
              onClick={() => void onImport(fileHash, ready, failed)}
            >
              {ready.length === 0
                ? "Nothing to import"
                : `Import ${plural(ready.length, "product", "products")}`}
            </Button>
          </div>
        </div>
        {firstImport ? (
          <p
            role="status"
            className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-foreground"
          >
            {ready.length === 0
              ? `This file was already imported on ${formatDate(firstImport)}, so there's nothing left to import.`
              : `This file was imported on ${formatDate(firstImport)} without finishing. Only the products it didn't save are imported.`}
          </p>
        ) : null}
        {notices.map((notice) => (
          <p
            key={notice}
            role="status"
            className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-foreground"
          >
            {notice}
          </p>
        ))}
        {fileErrors.length > 0 ? (
          <ul className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {fileErrors.map((issue) => (
              <li key={`${issue.row}-${issue.message}`}>
                Row {issue.row}: {issue.message}
              </li>
            ))}
          </ul>
        ) : null}
        <ul
          aria-label="Products in the file"
          className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
        >
          {plans.map((plan) => (
            <ImportPlanItem key={plan.handle} plan={plan} />
          ))}
        </ul>
      </div>
    );
  }

  if (step.name === "importing") {
    return (
      <div
        role="status"
        className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card px-6 py-12 text-center"
      >
        <p className="text-sm font-medium text-foreground">
          Importing {step.done.toLocaleString("en")} of{" "}
          {plural(step.total, "product", "products")}…
        </p>
        <progress
          max={step.total}
          value={step.done}
          aria-label="Import progress"
          className="h-1.5 w-full max-w-72 overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
        />
        <p className="text-sm text-muted-foreground">
          Keep this page open until it finishes.
        </p>
      </div>
    );
  }

  const saved = step.results.filter((result) => result.error === null);
  const failed = step.results.filter((result) => result.error !== null);
  const failedImages = saved.reduce(
    (sum, result) => sum + result.failedImages,
    0,
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-card px-5 py-4">
        <p role="status" className="text-sm font-medium text-foreground">
          Imported {plural(saved.length, "product", "products")}.
        </p>
        {step.skipped > 0 ? (
          <p className="text-sm text-muted-foreground">
            {plural(step.skipped, "product", "products")} with errors in the
            file {step.skipped === 1 ? "wasn't" : "weren't"} imported.
          </p>
        ) : null}
        {failedImages > 0 ? (
          <p className="text-sm text-muted-foreground">
            {plural(failedImages, "image", "images")} couldn't be copied. Add
            them on the product pages.
          </p>
        ) : null}
        {step.error ? (
          <p role="alert" className="text-sm text-destructive">
            {step.error}
          </p>
        ) : null}
      </div>
      {failed.length > 0 ? (
        <ul
          aria-label="Products not imported"
          className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
        >
          {failed.map((result) => (
            <li key={result.handle} className="flex flex-col gap-0.5 px-4 py-3">
              <span className="text-sm font-medium text-foreground">
                {result.handle}
              </span>
              <span className="text-sm text-destructive">{result.error}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button render={<Link href={`/dashboard/${slug}/products`} />}>
          View products
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            setStep({
              name: "choose",
              error: null,
              isChecking: false,
              isReturning: true,
            })
          }
        >
          Import another file
        </Button>
      </div>
    </div>
  );
}

function ImportPlanItem({ plan }: { plan: ImportPlan }) {
  const isImported = plan.importedAt !== null;
  const hasErrors = !isImported && plan.errors.length > 0;
  return (
    <li className="flex flex-col gap-1.5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="min-w-0 truncate text-sm font-medium text-foreground">
          {plan.name || plan.handle}
        </span>
        <Badge
          variant={
            hasErrors
              ? "destructive"
              : plan.action === "update" || isImported
                ? "secondary"
                : "outline"
          }
        >
          {isImported
            ? "Already imported"
            : hasErrors
              ? "Not imported"
              : plan.action === "update"
                ? "Update"
                : "New"}
        </Badge>
        <span className="text-xs text-muted-foreground">
          {plural(plan.input.variants.length, "variant", "variants")}
          {plan.images.length > 0
            ? ` · ${plural(plan.images.length, "image", "images")}`
            : ""}
          {" · "}
          {plan.rows.length === 1
            ? `row ${plan.rows[0]}`
            : `rows ${plan.rows[0]}–${plan.rows.at(-1)}`}
        </span>
      </div>
      {hasErrors ? (
        <ul className="flex flex-col gap-0.5 text-sm text-destructive">
          {plan.errors.map((issue) => (
            <li key={`${issue.row}-${issue.message}`}>
              Row {issue.row}: {issue.message}
            </li>
          ))}
        </ul>
      ) : null}
      {!hasErrors && !isImported && plan.removedVariants.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          Removes {plan.removedVariants.join(", ")}, which the file leaves out.
        </p>
      ) : null}
      {(isImported ? [] : plan.warnings).map((warning) => (
        <p key={warning} className="text-sm text-muted-foreground">
          {warning}
        </p>
      ))}
    </li>
  );
}
