"use client";

import { UploadThingError } from "@uploadthing/shared";
import { useSyncExternalStore } from "react";

export type FileUploadState =
  | { status: "uploading"; progress: number }
  | { status: "saved"; id: string }
  | { status: "failed"; error: string };

type Uploads = ReadonlyMap<File, FileUploadState>;

type UploadTask<T> = (task: {
  signal: AbortSignal;
  onProgress: (progress: number) => void;
}) => Promise<{ value: T } | { error: string }>;

const ownErrorCodes = new Set<string>([
  "BAD_REQUEST",
  "FORBIDDEN",
  "NOT_FOUND",
]);

const emptyUploads: Uploads = new Map();
const uploadsByScope = new Map<string, Uploads>();
const controllers = new Map<File, AbortController>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setUpload(scope: string, file: File, state: FileUploadState | null) {
  const next = new Map(uploadsByScope.get(scope) ?? emptyUploads);
  if (state) next.set(file, state);
  else next.delete(file);
  if (next.size > 0) uploadsByScope.set(scope, next);
  else uploadsByScope.delete(scope);
  for (const listener of listeners) listener();
}

export function getUploadErrorMessage(error: unknown, fallback: string) {
  const isOurs =
    error instanceof UploadThingError &&
    ownErrorCodes.has(error.code) &&
    error.message !== error.code;
  return isOurs ? error.message : fallback;
}

export async function startFileUpload<T>(
  scope: string,
  file: File,
  upload: UploadTask<T>,
  fallbackError: string,
  getSavedId?: (value: T) => string,
): Promise<T | null> {
  controllers.get(file)?.abort();
  const controller = new AbortController();
  controllers.set(file, controller);
  setUpload(scope, file, { status: "uploading", progress: 0 });
  try {
    const result = await upload({
      signal: controller.signal,
      onProgress: (progress) => {
        if (!controller.signal.aborted) {
          setUpload(scope, file, {
            status: "uploading",
            progress: Number.isFinite(progress)
              ? Math.min(100, Math.max(0, Math.round(progress)))
              : 0,
          });
        }
      },
    });
    if (controller.signal.aborted) return null;
    if ("error" in result) {
      setUpload(scope, file, { status: "failed", error: result.error });
      return null;
    }
    setUpload(
      scope,
      file,
      getSavedId ? { status: "saved", id: getSavedId(result.value) } : null,
    );
    return result.value;
  } catch (error) {
    if (controller.signal.aborted) return null;
    setUpload(scope, file, {
      status: "failed",
      error: getUploadErrorMessage(error, fallbackError),
    });
    return null;
  } finally {
    if (controllers.get(file) === controller) controllers.delete(file);
  }
}

export function isFileUploadSettling(state: FileUploadState | undefined) {
  return (
    state?.status === "saved" ||
    (state?.status === "uploading" && state.progress >= 100)
  );
}

export function clearSavedFileUploads(scope: string, ids: string[]) {
  const uploads = uploadsByScope.get(scope);
  if (!uploads) return;
  for (const [file, state] of uploads) {
    if (state.status === "saved" && ids.includes(state.id)) {
      setUpload(scope, file, null);
    }
  }
}

export function cancelFileUpload(scope: string, file: File) {
  controllers.get(file)?.abort();
  setUpload(scope, file, null);
}

export function getFileUploads(scope: string) {
  return uploadsByScope.get(scope) ?? emptyUploads;
}

export function useFileUploads(scope: string) {
  const uploads = useSyncExternalStore(
    subscribe,
    () => getFileUploads(scope),
    () => emptyUploads,
  );
  const isUploading = [...uploads.values()].some(
    (upload) => upload.status === "uploading",
  );
  return { uploads, isUploading };
}
