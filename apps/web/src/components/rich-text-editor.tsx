"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@skateshop/ui/components/dialog";
import {
  Editor,
  EditorBlock,
  EditorBlockSelect,
  EditorBubbleMenu,
  EditorCharacterCount,
  EditorContent,
  EditorLink,
  EditorMark,
  EditorRedo,
  EditorSlashMenu,
  EditorToolbar,
  EditorToolbarSeparator,
  EditorUndo,
  useEditorInstance,
} from "@skateshop/ui/components/editor";
import {
  FileInput,
  FileInputList,
  FileInputTrigger,
  type FileRejection,
} from "@skateshop/ui/components/file-input";
import { Input } from "@skateshop/ui/components/input";
import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState } from "react";

import { FileUploadRow } from "@/components/file-upload-status";
import { maxPageBody } from "@/lib/page-form";
import {
  createRichTextExtensions,
  richTextBlocks,
  richTextSlashBlocks,
} from "@/lib/rich-text-extensions";
import { maxStoreCoverBytes, storeCoverTypes } from "@/lib/store-branding";
import { sanitizeStoreUrl } from "@/lib/store-links";
import { uploadFiles } from "@/lib/uploadthing";
import {
  cancelFileUpload,
  isFileUploadSettling,
  startFileUpload,
  useFileUploads,
} from "@/lib/use-file-uploads";

const labels = {
  content: "Content",
  toolbar: "Formatting",
  bold: "Bold",
  italic: "Italic",
  code: "Code",
  paragraph: "Text",
  heading2: "Heading",
  heading3: "Subheading",
  bulletList: "Bulleted list",
  orderedList: "Numbered list",
  blockquote: "Quote",
  horizontalRule: "Divider",
  blockType: "Text style",
  link: "Link",
  linkUrl: "Link URL",
  linkPlaceholder: "/pages/about or https://",
  applyLink: "Apply link",
  removeLink: "Remove link",
  undo: "Undo",
  redo: "Redo",
  commands: "Insert",
  noResults: "Nothing matches",
};

const imageTypes = [...storeCoverTypes, "image/gif"];

const imageRejectionMessages: Record<string, string> = {
  "file-type": "isn't a JPEG, PNG, WebP, AVIF or GIF image",
  "file-too-large": "is larger than 4 MB",
  "too-many-files": "only one image can be added at a time",
};

function describeRejected(rejected: FileRejection[]) {
  return rejected
    .map(
      ({ file, reasons }) =>
        `${file.name} ${imageRejectionMessages[reasons[0] ?? ""] ?? "can't be uploaded"}.`,
    )
    .join(" ");
}

function isAllowedLink(url: string) {
  const validated = sanitizeStoreUrl(url);
  if (!validated) return false;
  return (
    validated.kind !== "url" || new URL(validated.href).hostname.includes(".")
  );
}

interface UploadedImage {
  url: string;
  width: number | null;
  height: number | null;
}

interface RichTextEditorProps {
  id: string;
  name: string;
  labelId: string;
  storeSlug: string;
  imageOrigin: string | null;
  value: string;
  lang?: string;
  dir?: string;
  placeholder?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  onChange: (html: string) => void;
}

export function RichTextEditor({
  id,
  name,
  labelId,
  storeSlug,
  imageOrigin,
  value,
  lang,
  dir,
  placeholder,
  ariaInvalid,
  ariaDescribedBy,
  onChange,
}: RichTextEditorProps) {
  const [isImageOpen, setIsImageOpen] = useState(false);
  const [extensions] = useState(() => createRichTextExtensions(imageOrigin));

  return (
    <Editor
      format="html"
      value={value}
      onValueChange={onChange}
      extensions={extensions}
      placeholder={placeholder}
      limit={maxPageBody}
      isAllowedLink={isAllowedLink}
      labels={labels}
      lang={lang}
      dir={dir}
      className={cn(
        "rounded-md border-input bg-card has-aria-invalid:border-input has-aria-invalid:ring-ring/50 dark:has-aria-invalid:ring-ring/50",
        ariaInvalid &&
          "border-destructive ring-destructive/20 focus-within:border-destructive has-aria-invalid:border-destructive dark:ring-destructive/40",
      )}
    >
      <input type="hidden" name={name} value={value} />
      <EditorToolbar>
        <EditorUndo />
        <EditorRedo />
        <EditorToolbarSeparator />
        <EditorBlockSelect
          blocks={[...richTextBlocks]}
          size="sm"
          className="w-auto min-w-30"
        />
        <EditorToolbarSeparator />
        <EditorMark mark="bold" />
        <EditorMark mark="italic" />
        <EditorMark mark="code" />
        <EditorToolbarSeparator />
        <EditorBlock block="bulletList" />
        <EditorBlock block="orderedList" />
        <EditorBlock block="blockquote" />
        <EditorToolbarSeparator />
        <EditorLink />
        <InsertImageButton onOpen={() => setIsImageOpen(true)} />
      </EditorToolbar>
      <RichTextContent
        id={id}
        labelId={labelId}
        ariaDescribedBy={ariaDescribedBy}
        ariaInvalid={ariaInvalid}
      />
      <EditorBubbleMenu>
        <EditorMark mark="bold" />
        <EditorMark mark="italic" />
        <EditorMark mark="code" />
        <EditorLink />
      </EditorBubbleMenu>
      <EditorSlashMenu
        items={(items) => [
          ...items.filter((item) => richTextSlashBlocks.has(item.value)),
          {
            value: "image",
            label: "Image",
            keywords: ["picture", "photo"],
            icon: <ImageIcon aria-hidden="true" />,
            onSelect: ({ editor, range }) => {
              editor.chain().focus().deleteRange(range).run();
              setIsImageOpen(true);
            },
          },
        ]}
      />
      <EditorCharacterCount className="border-t border-border px-3 py-1.5 text-end text-xs text-muted-foreground tabular-nums" />
      <ImageDialog
        storeSlug={storeSlug}
        open={isImageOpen}
        onOpenChange={setIsImageOpen}
      />
    </Editor>
  );
}

interface RichTextContentProps {
  id: string;
  labelId: string;
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
}

function RichTextContent({
  id,
  labelId,
  ariaDescribedBy,
  ariaInvalid,
}: RichTextContentProps) {
  const editor = useEditorInstance();

  return (
    <EditorContent
      id={id}
      tabIndex={-1}
      onFocus={(event) => {
        if (event.target === event.currentTarget) editor?.commands.focus();
      }}
      aria-labelledby={labelId}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid || undefined}
      className="min-h-48 text-sm [&_blockquote]:not-italic [&_img]:my-3 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-md [&_img.ProseMirror-selectednode]:ring-2 [&_img.ProseMirror-selectednode]:ring-ring [&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_td]:py-1 [&_td]:pe-4 [&_td]:align-top [&_td>p]:my-0 [&_th]:py-1 [&_th]:pe-4 [&_th]:text-start [&_th]:font-semibold [&_th>p]:my-0"
    />
  );
}

function InsertImageButton({ onOpen }: { onOpen: () => void }) {
  const editor = useEditorInstance();

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label="Image"
      disabled={!editor?.isEditable}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onOpen}
    >
      <ImageIcon aria-hidden="true" />
    </Button>
  );
}

interface ImageDialogProps {
  storeSlug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function ImageDialog({ storeSlug, open, onOpenChange }: ImageDialogProps) {
  const editor = useEditorInstance();
  const altId = useId();
  const altHintId = useId();
  const [uploadKey, setUploadKey] = useState(0);
  const [image, setImage] = useState<UploadedImage | null>(null);
  const [alt, setAlt] = useState("");
  const [error, setError] = useState("");
  const [altError, setAltError] = useState("");
  const scope = `${storeSlug}:rich-text-image:${uploadKey}`;
  const uploadKeyRef = useRef(uploadKey);
  const { uploads, isUploading } = useFileUploads(scope);

  function reset() {
    setImage(null);
    setAlt("");
    setError("");
    setAltError("");
    uploadKeyRef.current += 1;
    setUploadKey(uploadKeyRef.current);
  }

  async function uploadImage(file: File) {
    setError("");
    const startedKey = uploadKeyRef.current;
    const uploaded = await startFileUpload(
      scope,
      file,
      async ({ signal, onProgress }) => {
        const [result] = await uploadFiles("richTextImage", {
          files: [file],
          input: { storeSlug },
          signal,
          onUploadProgress: ({ progress }) => onProgress(progress),
        });
        const data = result?.serverData;
        if (data?.url) {
          return {
            value: { url: data.url, width: data.width, height: data.height },
          };
        }
        return { error: "The image didn't finish saving. Try again." };
      },
      "The image upload failed. Check your connection and try again.",
    );
    if (uploaded && uploadKeyRef.current === startedKey) setImage(uploaded);
  }

  function insertImage() {
    if (!editor || !image) return;
    const trimmedAlt = alt.trim();
    if (!trimmedAlt) {
      setAltError("Describe the image for people who can't see it.");
      return;
    }
    editor
      .chain()
      .focus()
      .setImage({
        src: image.url,
        alt: trimmedAlt,
        width: image.width ?? undefined,
        height: image.height ?? undefined,
      })
      .run();
    onOpenChange(false);
  }

  if (!editor) return null;

  return (
    <Dialog
      open={open}
      container={document.body}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) reset();
      }}
    >
      <DialogBackdrop />
      <DialogContent className="fixed inset-0 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md flex-col gap-4 overflow-y-auto rounded-xl bg-popover p-6 text-foreground shadow-edge-popover">
        <div className="flex flex-col gap-1.5">
          <DialogTitle className="text-base font-semibold">
            Add an image
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            It goes where the cursor is.
          </DialogDescription>
        </div>

        <FileInput
          key={uploadKey}
          value={[...uploads.keys()]}
          accept={imageTypes}
          maxSize={maxStoreCoverBytes}
          maxFiles={1}
          announcement={() => null}
          onValueChange={(_, details) => {
            if (
              details.removed.some((file) =>
                isFileUploadSettling(uploads.get(file)),
              )
            ) {
              details.cancel();
              return;
            }
            for (const file of details.removed) cancelFileUpload(scope, file);
            const [file] = details.added;
            if (file) void uploadImage(file);
          }}
          onReject={(rejected) => setError(describeRejected(rejected))}
          className="flex flex-col gap-2"
        >
          <div className="flex items-center gap-3">
            <div className="relative flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary shadow-[0_0_0_1px_var(--border)]">
              {image ? (
                <Image
                  src={image.url}
                  alt=""
                  fill
                  sizes="72px"
                  className="object-cover"
                />
              ) : (
                <ImageIcon
                  aria-hidden="true"
                  className="size-5 text-muted-foreground"
                />
              )}
            </div>
            <FileInputTrigger
              disabled={isUploading}
              className="h-7 rounded-md px-3 text-[13px]/7 font-medium"
            >
              {image ? "Choose another" : "Choose image"}
            </FileInputTrigger>
          </div>
          <FileInputList aria-label="Image upload" className="empty:hidden">
            <FileUploadRow
              uploads={uploads}
              onRetry={(file) => void uploadImage(file)}
            />
          </FileInputList>
          {error ? (
            <p role="alert" className="text-xs/4 text-destructive">
              {error}
            </p>
          ) : null}
        </FileInput>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={altId} className="text-[13px]/5 font-medium">
            Alt text
          </label>
          <Input
            id={altId}
            value={alt}
            maxLength={250}
            placeholder="A maple deck with red grip tape"
            aria-invalid={altError ? true : undefined}
            aria-describedby={altHintId}
            onChange={(event) => {
              setAlt(event.target.value);
              setAltError("");
            }}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.nativeEvent.isComposing &&
                event.keyCode !== 229
              ) {
                event.preventDefault();
                insertImage();
              }
            }}
          />
          <p
            id={altHintId}
            className={cn(
              "text-xs/4",
              altError ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {altError || "Screen readers read this out in place of the image."}
          </p>
        </div>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!image || isUploading}
            onClick={insertImage}
          >
            Insert image
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
