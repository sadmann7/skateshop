"use client";

import { Button } from "@skateshop/ui/components/button";
import { Input } from "@skateshop/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@skateshop/ui/components/popover";
import { Toolbar, ToolbarButton } from "@skateshop/ui/components/toolbar";
import { cn } from "@skateshop/ui/lib/utils";
import { Link2Icon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { maxRawPageBody } from "@/lib/page-form";
import { sanitizeRichText } from "@/lib/rich-text";
import { sanitizeStoreUrl } from "@/lib/store-links";

interface RichTextEditorProps {
  id: string;
  name: string;
  labelId: string;
  value: string;
  lang?: string;
  dir?: string;
  placeholder?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  onChange: (html: string) => void;
}

function setParagraphSeparator() {
  if (typeof document !== "undefined") {
    document.execCommand("defaultParagraphSeparator", false, "p");
  }
}

export function RichTextEditor({
  id,
  name,
  labelId,
  value,
  lang,
  dir,
  placeholder,
  ariaInvalid,
  ariaDescribedBy,
  onChange,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastHtmlRef = useRef<string | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const linkInputId = useId();
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState("");
  const [isHeading, setIsHeading] = useState(false);
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isBulletList, setIsBulletList] = useState(false);
  const [isOrderedList, setIsOrderedList] = useState(false);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastHtmlRef.current) {
      el.innerHTML = value;
      lastHtmlRef.current = value;
    }
  }, [value]);

  function syncFormats() {
    if (typeof document === "undefined") return;
    const selection = document.getSelection();
    if (
      !selection ||
      !editorRef.current ||
      !editorRef.current.contains(selection.anchorNode)
    ) {
      return;
    }
    setIsBold(document.queryCommandState("bold"));
    setIsItalic(document.queryCommandState("italic"));
    setIsBulletList(document.queryCommandState("insertUnorderedList"));
    setIsOrderedList(document.queryCommandState("insertOrderedList"));
    const block = document.queryCommandValue("formatBlock").toLowerCase();
    setIsHeading(block === "h2" || block === "<h2>");
  }

  function emitChange() {
    const el = editorRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    const cleaned =
      raw === "<br>" || raw === "<p><br></p>"
        ? ""
        : raw.length > maxRawPageBody
          ? raw
          : sanitizeRichText(raw);
    lastHtmlRef.current = cleaned;
    onChange(cleaned);
    syncFormats();
  }

  function runCommand(command: string, arg?: string) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    setParagraphSeparator();
    document.execCommand(command, false, arg);
    emitChange();
  }

  function toggleHeading() {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    setParagraphSeparator();
    const block = document.queryCommandValue("formatBlock").toLowerCase();
    document.execCommand(
      "formatBlock",
      false,
      block === "h2" || block === "<h2>" ? "P" : "H2",
    );
    emitChange();
  }

  function saveSelection() {
    const selection = document.getSelection();
    if (
      selection &&
      selection.rangeCount > 0 &&
      editorRef.current?.contains(selection.anchorNode)
    ) {
      savedRangeRef.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function applyLink() {
    const validated = sanitizeStoreUrl(linkUrl);
    if (!validated) {
      setLinkError("Use a store path like /pages/returns or an https:// link.");
      return;
    }

    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const selection = document.getSelection();
    if (selection && savedRangeRef.current) {
      selection.removeAllRanges();
      selection.addRange(savedRangeRef.current);
    }

    if (selection && selection.isCollapsed) {
      const anchor = document.createElement("a");
      anchor.href = validated.href;
      anchor.textContent = validated.href;
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.insertNode(anchor);
        range.setStartAfter(anchor);
        range.collapse(true);
      } else {
        el.appendChild(anchor);
      }
    } else {
      document.execCommand("createLink", false, validated.href);
    }

    setLinkUrl("");
    setLinkError("");
    setIsLinkOpen(false);
    emitChange();
  }

  function onPaste(event: React.ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const html = event.clipboardData.getData("text/html");
    const text = event.clipboardData.getData("text/plain");
    if (html && html.length <= maxRawPageBody) {
      document.execCommand("insertHTML", false, sanitizeRichText(html));
    } else if (text) {
      document.execCommand("insertText", false, text.slice(0, maxRawPageBody));
    }
    emitChange();
  }

  const isEmpty = !value || value.replace(/<[^>]+>/g, "").trim() === "";

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-md bg-card shadow-[inset_0_0_0_1px_var(--input)] focus-within:ring-3 focus-within:ring-ring/50",
        ariaInvalid && "shadow-[inset_0_0_0_1px_var(--destructive)]",
      )}
    >
      <input type="hidden" name={name} value={value} />
      <div className="flex items-center border-b border-border p-1">
        <Toolbar aria-label="Formatting">
          <ToolbarButton
            type="button"
            aria-label="Bold"
            aria-pressed={isBold}
            data-pressed={isBold ? "" : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runCommand("bold")}
            className="font-semibold"
          >
            B
          </ToolbarButton>
          <ToolbarButton
            type="button"
            aria-label="Italic"
            aria-pressed={isItalic}
            data-pressed={isItalic ? "" : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runCommand("italic")}
            className="italic"
          >
            I
          </ToolbarButton>
          <ToolbarButton
            type="button"
            aria-label="Heading"
            aria-pressed={isHeading}
            data-pressed={isHeading ? "" : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={toggleHeading}
            className="font-medium"
          >
            H
          </ToolbarButton>
          <ToolbarButton
            type="button"
            aria-label="Bulleted list"
            aria-pressed={isBulletList}
            data-pressed={isBulletList ? "" : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runCommand("insertUnorderedList")}
          >
            •
          </ToolbarButton>
          <ToolbarButton
            type="button"
            aria-label="Numbered list"
            aria-pressed={isOrderedList}
            data-pressed={isOrderedList ? "" : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runCommand("insertOrderedList")}
          >
            1.
          </ToolbarButton>
          <Popover
            open={isLinkOpen}
            onOpenChange={(open) => {
              if (open) {
                saveSelection();
                setLinkError("");
              }
              setIsLinkOpen(open);
            }}
          >
            <PopoverTrigger
              render={
                <ToolbarButton
                  type="button"
                  aria-label="Insert link"
                  onMouseDown={(event) => event.preventDefault()}
                />
              }
            >
              <Link2Icon aria-hidden="true" className="size-3.5" />
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={6} className="w-72 p-3">
              <div className="flex flex-col gap-2">
                <label
                  htmlFor={linkInputId}
                  className="text-xs/4 font-medium text-foreground"
                >
                  Link URL
                </label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id={linkInputId}
                    dir="ltr"
                    spellCheck={false}
                    placeholder="/pages/about or https://"
                    value={linkUrl}
                    aria-invalid={linkError ? true : undefined}
                    onChange={(event) => {
                      setLinkUrl(event.target.value);
                      setLinkError("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        applyLink();
                      }
                    }}
                    className="h-8 flex-1 rounded-md px-2.5 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={applyLink}
                    className="h-8 rounded-md px-2.5 text-xs"
                  >
                    Add
                  </Button>
                </div>
                {linkError ? (
                  <p className="text-xs/4 text-destructive">{linkError}</p>
                ) : (
                  <p className="text-[11px]/4 text-muted-foreground">
                    Internal paths starting with / or https:// URLs only.
                  </p>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </Toolbar>
      </div>

      <div className="relative">
        {isEmpty && placeholder ? (
          <p
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-3 text-sm/5.5 text-muted-foreground"
          >
            {placeholder}
          </p>
        ) : null}
        <div
          ref={editorRef}
          id={id}
          role="textbox"
          aria-multiline="true"
          aria-labelledby={labelId}
          aria-invalid={ariaInvalid || undefined}
          aria-describedby={ariaDescribedBy}
          contentEditable
          suppressContentEditableWarning
          lang={lang}
          dir={dir}
          onFocus={setParagraphSeparator}
          onInput={emitChange}
          onKeyUp={syncFormats}
          onMouseUp={syncFormats}
          onBlur={emitChange}
          onPaste={onPaste}
          className="min-h-48 px-3 py-3 text-sm/5.5 text-foreground outline-none [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-2.5 [&_h2]:mb-1.5 [&_h2]:text-[15px]/5.5 [&_h2]:font-semibold [&_h3]:mt-2 [&_h3]:mb-1 [&_h3]:text-sm/5.5 [&_h3]:font-semibold [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:ps-5 [&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_table]:my-2 [&_table]:w-full [&_td]:py-1 [&_td]:pe-4 [&_th]:py-1 [&_th]:pe-4 [&_th]:text-start [&_ul]:my-2 [&_ul]:list-disc [&_ul]:ps-5"
        />
      </div>
    </div>
  );
}
