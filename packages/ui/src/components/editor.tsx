"use client";

import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { useIsoLayoutEffect } from "@base-ui/utils/useIsoLayoutEffect";
import { useMergedRefs } from "@base-ui/utils/useMergedRefs";
import { useValueAsRef } from "@base-ui/utils/useValueAsRef";
import {
  autoUpdate,
  flip,
  hide,
  offset,
  shift,
  useFloating,
} from "@floating-ui/react-dom";
import { Button } from "@skateshop/ui/components/button";
import { Input } from "@skateshop/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@skateshop/ui/components/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { Separator } from "@skateshop/ui/components/separator";
import {
  type AnyExtension,
  type ChainedCommands,
  Extension,
  type JSONContent,
  posToDOMRect,
  type Range,
  type Editor as TiptapEditor,
} from "@tiptap/core";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type Transaction,
} from "@tiptap/pm/state";
import {
  EditorContent as EditorContentPrimitive,
  useEditor,
  useEditorState,
} from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { exitSuggestion, Suggestion } from "@tiptap/suggestion";
import { cn } from "cn";
import {
  BoldIcon,
  CodeIcon,
  CornerDownLeftIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  MinusIcon,
  PilcrowIcon,
  Redo2Icon,
  SquareCodeIcon,
  StrikethroughIcon,
  TextQuoteIcon,
  UnderlineIcon,
  Undo2Icon,
  UnlinkIcon,
} from "lucide-react";
import * as React from "react";
import * as ReactDOM from "react-dom";

const ROOT_NAME = "Editor";
const CONTENT_NAME = "EditorContent";
const TOOLBAR_NAME = "EditorToolbar";
const MARK_NAME = "EditorMark";
const BLOCK_NAME = "EditorBlock";
const BLOCK_SELECT_NAME = "EditorBlockSelect";
const LINK_NAME = "EditorLink";
const UNDO_NAME = "EditorUndo";
const REDO_NAME = "EditorRedo";
const BUBBLE_MENU_NAME = "EditorBubbleMenu";
const SLASH_MENU_NAME = "EditorSlashMenu";
const SLASH_MENU_ITEM_NAME = "EditorSlashMenuItem";
const CHARACTER_COUNT_NAME = "EditorCharacterCount";

const MARKS = ["bold", "italic", "underline", "strike", "code"] as const;
const BLOCKS = [
  "paragraph",
  "heading1",
  "heading2",
  "heading3",
  "bulletList",
  "orderedList",
  "taskList",
  "blockquote",
  "codeBlock",
] as const;

type EditorMarkType = (typeof MARKS)[number];
type EditorBlockType = (typeof BLOCKS)[number];
interface EditorValueMap {
  html: string;
  markdown: string;
  json: JSONContent;
}

type EditorFormat = keyof EditorValueMap;
type EditorValue = EditorValueMap[EditorFormat];
type Side = "top" | "right" | "bottom" | "left";
type Align = "start" | "center" | "end";

interface DivProps
  extends React.ComponentProps<"div">, useRender.ComponentProps<"div"> {}

const DEFAULT_LABELS = {
  content: "Editor",
  toolbar: "Formatting",
  bold: "Bold",
  italic: "Italic",
  underline: "Underline",
  strike: "Strikethrough",
  code: "Code",
  paragraph: "Text",
  heading1: "Heading 1",
  heading2: "Heading 2",
  heading3: "Heading 3",
  bulletList: "Bullet list",
  orderedList: "Numbered list",
  taskList: "Task list",
  blockquote: "Quote",
  codeBlock: "Code block",
  horizontalRule: "Divider",
  blockType: "Block type",
  link: "Link",
  linkUrl: "URL",
  linkPlaceholder: "Paste a link",
  applyLink: "Apply link",
  removeLink: "Remove link",
  undo: "Undo",
  redo: "Redo",
  commands: "Commands",
  noResults: "No results",
};

type EditorLabels = typeof DEFAULT_LABELS;

const BLOCK_COMMANDS: Record<
  EditorBlockType,
  {
    isActive: (editor: TiptapEditor) => boolean;
    toggle: (chain: ChainedCommands) => ChainedCommands;
    set: (chain: ChainedCommands) => ChainedCommands;
  }
> = {
  paragraph: {
    isActive: (editor) => editor.isActive("paragraph"),
    toggle: (chain) => chain.clearNodes(),
    set: (chain) => chain.clearNodes(),
  },
  heading1: {
    isActive: (editor) => editor.isActive("heading", { level: 1 }),
    toggle: (chain) => chain.toggleHeading({ level: 1 }),
    set: (chain) => chain.clearNodes().setHeading({ level: 1 }),
  },
  heading2: {
    isActive: (editor) => editor.isActive("heading", { level: 2 }),
    toggle: (chain) => chain.toggleHeading({ level: 2 }),
    set: (chain) => chain.clearNodes().setHeading({ level: 2 }),
  },
  heading3: {
    isActive: (editor) => editor.isActive("heading", { level: 3 }),
    toggle: (chain) => chain.toggleHeading({ level: 3 }),
    set: (chain) => chain.clearNodes().setHeading({ level: 3 }),
  },
  bulletList: {
    isActive: (editor) => editor.isActive("bulletList"),
    toggle: (chain) => chain.toggleBulletList(),
    set: (chain) => chain.clearNodes().toggleBulletList(),
  },
  orderedList: {
    isActive: (editor) => editor.isActive("orderedList"),
    toggle: (chain) => chain.toggleOrderedList(),
    set: (chain) => chain.clearNodes().toggleOrderedList(),
  },
  taskList: {
    isActive: (editor) => editor.isActive("taskList"),
    toggle: (chain) => chain.toggleTaskList(),
    set: (chain) => chain.clearNodes().toggleTaskList(),
  },
  blockquote: {
    isActive: (editor) => editor.isActive("blockquote"),
    toggle: (chain) => chain.toggleBlockquote(),
    set: (chain) => chain.clearNodes().setBlockquote(),
  },
  codeBlock: {
    isActive: (editor) => editor.isActive("codeBlock"),
    toggle: (chain) => chain.toggleCodeBlock(),
    set: (chain) => chain.clearNodes().setCodeBlock(),
  },
};

const BLOCK_PRIORITY: EditorBlockType[] = [
  "codeBlock",
  "taskList",
  "orderedList",
  "bulletList",
  "blockquote",
  "heading1",
  "heading2",
  "heading3",
  "paragraph",
];

const BYPASS_LIMIT_META = "editorBypassLimit";

type LinkOpenResult = "opened" | "disabled" | "absent";

function trimPasteOverflow(transaction: Transaction, overflow: number) {
  const to = transaction.selection.$head.pos;
  const ranges: [number, number][] = [];
  transaction.doc.nodesBetween(0, to, (node, pos) => {
    if (node.isText) ranges.push([pos, Math.min(pos + node.nodeSize, to)]);
    else if (node.isLeaf) ranges.push([pos, pos + node.nodeSize]);
  });
  let from = to;
  let remaining = overflow;
  for (let i = ranges.length - 1; i >= 0 && remaining > 0; i--) {
    const [start, end] = ranges[i] ?? [to, to];
    const size = end - start;
    from = size >= remaining ? end - remaining : start;
    remaining -= Math.min(size, remaining);
  }
  transaction.deleteRange(from, to);
}

const LimitedCharacterCount = CharacterCount.extend({
  addProseMirrorPlugins() {
    const getSize = (node: ProseMirrorNode) =>
      this.storage.characters({ node });
    return (this.parent?.() ?? []).map(
      (plugin) =>
        new Plugin({
          ...plugin.spec,
          filterTransaction: (transaction, state) => {
            const limit = this.options.limit;
            if (
              transaction.getMeta(BYPASS_LIMIT_META) ||
              !transaction.docChanged ||
              !limit
            ) {
              return true;
            }
            const oldSize = getSize(state.doc);
            const newSize = getSize(transaction.doc);
            if (newSize <= limit) return true;
            if (oldSize > limit) return newSize <= oldSize;
            if (!transaction.getMeta("paste")) return false;
            trimPasteOverflow(transaction, newSize - limit);
            return getSize(transaction.doc) <= limit;
          },
        }),
    );
  },
});

function relaxEntities(markdown: string) {
  return markdown.replace(
    /&(amp|lt|gt);/g,
    (match, name: string, offset: number) => {
      const rest = markdown.slice(offset + match.length);
      if (name === "amp") return /^#?\w+;/.test(rest) ? match : "&";
      if (name === "lt") return /^[a-z/!?]/i.test(rest) ? match : "<";
      return markdown.slice(0, offset).trim() ? ">" : match;
    },
  );
}

interface MarkdownTextEncoder {
  encodeTextForMarkdown: (
    text: string,
    node: unknown,
    parentNode: unknown,
  ) => string;
}

const EditorMarkdown = Markdown.extend({
  onBeforeCreate(event) {
    this.parent?.(event);
    // Tiptap encodes every `<`, `>` and `&` outside code; only the ones Markdown would misread need it.
    const manager = this.storage.manager as unknown as MarkdownTextEncoder;
    const encode = manager.encodeTextForMarkdown.bind(manager);
    manager.encodeTextForMarkdown = (text, node, parentNode) => {
      const encoded = encode(text, node, parentNode);
      const isCode = encode("&", node, parentNode) === "&";
      return isCode ? encoded : relaxEntities(encoded);
    };
  },
});

function moveCaretPastLink({ tr }: { tr: Transaction }) {
  tr.setSelection(TextSelection.create(tr.doc, tr.selection.to));
  const link = tr.doc.type.schema.marks.link;
  if (link) tr.removeStoredMark(link);
  return true;
}

function getCurrentBlock(editor: TiptapEditor) {
  return BLOCK_PRIORITY.find((block) => BLOCK_COMMANDS[block].isActive(editor));
}

function getValue(editor: TiptapEditor, format: EditorFormat): EditorValue {
  if (format === "json") return editor.getJSON();
  if (format === "markdown") return editor.getMarkdown().replace(/\n+$/, "");
  return editor.isEmpty ? "" : editor.getHTML();
}

function getIsSameValue(a: EditorValue | undefined, b: EditorValue) {
  if (a === b) return true;
  if (typeof a === "object" && typeof b === "object") {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

function normalizeHref(href: string) {
  if (/^[^\s/:@]+@[^\s/:@]+\.[^\s/:@]+$/.test(href)) return `mailto:${href}`;
  if (/^(localhost|[\w-]+(\.[\w-]+)+):\d/i.test(href)) return `https://${href}`;
  return /^([a-z][\w+.-]*:|[/#?])/i.test(href) ? href : `https://${href}`;
}

function EditorIcon({
  name,
  ...props
}: { name: EditorMarkType | EditorBlockType | "horizontalRule" } & Omit<
  React.ComponentProps<typeof BoldIcon>,
  "lucide"
>) {
  switch (name) {
    case "bold":
      return <BoldIcon {...props} />;
    case "italic":
      return <ItalicIcon {...props} />;
    case "underline":
      return <UnderlineIcon {...props} />;
    case "strike":
      return <StrikethroughIcon {...props} />;
    case "code":
      return <CodeIcon {...props} />;
    case "paragraph":
      return <PilcrowIcon {...props} />;
    case "heading1":
      return <Heading1Icon {...props} />;
    case "heading2":
      return <Heading2Icon {...props} />;
    case "heading3":
      return <Heading3Icon {...props} />;
    case "bulletList":
      return <ListIcon {...props} />;
    case "orderedList":
      return <ListOrderedIcon {...props} />;
    case "taskList":
      return <ListTodoIcon {...props} />;
    case "blockquote":
      return <TextQuoteIcon {...props} />;
    case "codeBlock":
      return <SquareCodeIcon {...props} />;
    case "horizontalRule":
      return <MinusIcon {...props} />;
  }
}

interface EditorContextValue {
  editor: TiptapEditor | null;
  instance: TiptapEditor | null;
  labels: EditorLabels;
  editable: boolean;
  limit?: number;
  linkOpeners: Set<() => LinkOpenResult>;
}

const EditorContext = React.createContext<EditorContextValue | null>(null);

function useEditorContext(consumerName: string) {
  const context = React.useContext(EditorContext);
  if (!context) {
    throw new Error(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``);
  }
  return context;
}

function useEditorInstance() {
  return useEditorContext("useEditorInstance").editor;
}

interface EditorProps<TFormat extends EditorFormat = "html"> extends Omit<
  DivProps,
  "defaultValue"
> {
  format?: TFormat;
  value?: EditorValueMap[TFormat];
  defaultValue?: EditorValueMap[TFormat];
  onValueChange?: (value: EditorValueMap[TFormat]) => void;
  extensions?: AnyExtension[];
  placeholder?: string;
  limit?: number;
  isAllowedLink?: (href: string) => boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  labels?: Partial<EditorLabels>;
}

function Editor<TFormat extends EditorFormat = "html">({
  format: formatProp,
  value: valueProp,
  defaultValue,
  onValueChange,
  extensions = [],
  placeholder,
  limit,
  isAllowedLink,
  autoFocus = false,
  disabled = false,
  readOnly = false,
  labels: labelsProp,
  render,
  className,
  ...props
}: EditorProps<TFormat>) {
  const format: EditorFormat = formatProp ?? "html";
  const editable = !disabled && !readOnly;
  const [initialValue] = React.useState(() => valueProp ?? defaultValue);
  const [isControlled] = React.useState(valueProp !== undefined);
  const [revision, setRevision] = React.useState(0);
  const valueRef = React.useRef<EditorValue | undefined>(initialValue);
  const linkOpeners = React.useMemo(() => new Set<() => LinkOpenResult>(), []);
  const [initialLimit] = React.useState(limit);
  const propsRef = useValueAsRef({
    format,
    onValueChange,
    placeholder,
    isControlled,
    isAllowedLink,
  });

  const editor = useEditor(
    {
      extensions: [
        // oxlint-disable-next-line react/refs -- read when tiptap checks a link, not during render
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          trailingNode: false,
          link: {
            openOnClick: false,
            autolink: true,
            defaultProtocol: "https",
            isAllowedUri: (href, { defaultValidate }) =>
              defaultValidate(href) &&
              (propsRef.current.isAllowedLink?.(normalizeHref(href)) ?? true),
            shouldAutoLink: (url) =>
              propsRef.current.isAllowedLink?.(normalizeHref(url)) ?? true,
          },
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        // oxlint-disable-next-line react/refs -- read when tiptap draws the placeholder, not during render
        Placeholder.configure({
          placeholder: () => propsRef.current.placeholder ?? "",
        }),
        LimitedCharacterCount.configure({ limit: initialLimit }),
        EditorMarkdown,
        Extension.create({
          name: "editorLinkShortcut",
          addProseMirrorPlugins() {
            return [
              new Plugin({
                props: {
                  handleKeyDown: (view, event) => {
                    if (
                      !view.editable ||
                      !(event.metaKey || event.ctrlKey) ||
                      event.shiftKey ||
                      event.altKey ||
                      event.key.toLowerCase() !== "k"
                    ) {
                      return false;
                    }
                    let hasLink = false;
                    const openers = [...linkOpeners];
                    for (let index = openers.length - 1; index >= 0; index--) {
                      const result = openers[index]?.();
                      if (result === "absent") continue;
                      hasLink = true;
                      if (result === "opened") break;
                    }
                    if (hasLink) event.stopPropagation();
                    return hasLink;
                  },
                },
              }),
            ];
          },
        }),
        ...extensions,
      ],
      content: initialValue,
      contentType: format,
      editable,
      autofocus: autoFocus,
      immediatelyRender: false,
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-multiline": "true",
        },
      },
      onUpdate: ({ editor }) => {
        const { format, onValueChange, isControlled } = propsRef.current;
        if (!onValueChange && !isControlled) return;
        const value = getValue(editor, format);
        valueRef.current = value;
        onValueChange?.(value as EditorValueMap[TFormat]);
        if (isControlled) setRevision((prev) => prev + 1);
      },
    },
    [],
  );

  React.useEffect(() => {
    if (!editor || !isControlled || valueProp === undefined) return;
    if (getIsSameValue(valueRef.current, valueProp)) return;
    valueRef.current = valueProp;
    const { from, to } = editor.state.selection;
    editor
      .chain()
      .setMeta(BYPASS_LIMIT_META, true)
      .setContent(valueProp, { emitUpdate: false, contentType: format })
      .setTextSelection({ from, to })
      .run();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- restores the controlled value after an update the parent didn't accept
  }, [editor, isControlled, valueProp, format, revision]);

  const [createdEditor, setCreatedEditor] = React.useState<TiptapEditor | null>(
    null,
  );
  React.useEffect(() => {
    if (!editor) return;
    const onCreate = () => setCreatedEditor(editor);
    editor.on("create", onCreate);
    return () => {
      editor.off("create", onCreate);
    };
  }, [editor]);
  const isCreated =
    !!editor && (createdEditor === editor || editor.isInitialized);

  React.useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dispatch(editor.state.tr);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- redraws the placeholder when it changes
  }, [editor, placeholder]);

  React.useEffect(() => {
    if (!editor || editor.isEditable === editable) return;
    editor.setEditable(editable, false);
  }, [editor, editable]);

  const labels = React.useMemo<EditorLabels>(
    () => ({
      ...DEFAULT_LABELS,
      ...Object.fromEntries(
        Object.entries(labelsProp ?? {}).filter(
          ([, label]) => label !== undefined,
        ),
      ),
    }),
    [labelsProp],
  );

  const contextValue = React.useMemo<EditorContextValue>(
    () => ({
      editor: isCreated ? editor : null,
      instance: editor,
      labels,
      editable,
      limit: initialLimit,
      linkOpeners,
    }),
    [editor, isCreated, labels, editable, initialLimit, linkOpeners],
  );

  const element = useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          "flex flex-col overflow-hidden rounded-lg border border-input bg-transparent outline-transparent transition-[color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-destructive/20 has-[[contenteditable]:focus]:outline-2 dark:bg-input/30 dark:has-aria-invalid:ring-destructive/40 data-disabled:cursor-not-allowed data-disabled:opacity-50",
          className,
        ),
      },
      props,
    ),
    render,
    state: {
      slot: "editor",
      pending: !isCreated,
      disabled,
      readonly: readOnly,
    },
  });

  return (
    <EditorContext.Provider value={contextValue}>
      {element}
    </EditorContext.Provider>
  );
}

function EditorContent({
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: React.ComponentProps<"div">) {
  const {
    editor: readyEditor,
    instance: editor,
    labels,
    editable,
  } = useEditorContext(CONTENT_NAME);

  useIsoLayoutEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const attributes: Record<string, string | undefined> = {
      "aria-label": ariaLabelledBy ? ariaLabel : (ariaLabel ?? labels.content),
      "aria-labelledby": ariaLabelledBy,
      "aria-describedby": ariaDescribedBy,
      "aria-invalid":
        ariaInvalid === undefined || ariaInvalid === false
          ? undefined
          : String(ariaInvalid),
      "aria-readonly": editable ? undefined : "true",
    };
    for (const [name, value] of Object.entries(attributes)) {
      if (value === undefined) dom.removeAttribute(name);
      else dom.setAttribute(name, value);
    }
  }, [
    editor,
    editable,
    labels.content,
    ariaLabel,
    ariaLabelledBy,
    ariaDescribedBy,
    ariaInvalid,
  ]);

  return (
    <EditorContentPrimitive
      editor={editor}
      data-slot="editor-content"
      data-pending={readyEditor ? undefined : ""}
      {...props}
      className={cn(
        "min-h-0 flex-1 overflow-y-auto text-base *:min-h-24 *:px-3 *:py-2 *:outline-none! md:text-sm [&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-muted-foreground [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)] [&_.tiptap>*:first-child]:mt-0 [&_.tiptap>*:last-child]:mb-0 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_blockquote]:italic [&_code]:rounded-md [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_h1]:mt-6 [&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-medium [&_h1]:tracking-tight [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-medium [&_h2]:tracking-tight [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-medium [&_hr]:my-4 [&_hr]:border-border [&_hr.ProseMirror-selectednode]:border-ring [&_input[type=checkbox]]:size-4 [&_input[type=checkbox]]:accent-primary [&_li]:my-1 [&_li>div>p]:my-0 [&_li>p]:my-0 [&_li[data-checked=true]>div]:text-muted-foreground [&_li[data-checked=true]>div]:line-through [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_p]:leading-6 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-2 [&_pre]:font-mono [&_pre]:text-xs [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[1em] [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-1 [&_ul[data-type=taskList]>li]:flex [&_ul[data-type=taskList]>li]:items-start [&_ul[data-type=taskList]>li]:gap-1.5 [&_ul[data-type=taskList]>li>div]:flex-1 [&_ul[data-type=taskList]>li>label]:mt-1",
        className,
      )}
    />
  );
}

const TOOLBAR_ITEM_SELECTOR = "button, [role='combobox'], a[href]";

function getToolbarItems(toolbar: HTMLElement | null) {
  if (!toolbar) return [];
  return [
    ...toolbar.querySelectorAll<HTMLElement>(TOOLBAR_ITEM_SELECTOR),
  ].filter((item) => !item.matches(":disabled, [aria-disabled='true']"));
}

function useRovingFocus(
  ref: React.RefObject<HTMLElement | null>,
  orientation: "horizontal" | "vertical",
  mounted = true,
) {
  const activeRef = React.useRef<HTMLElement | null>(null);

  const sync = React.useCallback(() => {
    const items = getToolbarItems(ref.current);
    const active =
      activeRef.current && items.includes(activeRef.current)
        ? activeRef.current
        : items[0];
    for (const item of items) item.tabIndex = item === active ? 0 : -1;
  }, [ref]);

  useIsoLayoutEffect(() => {
    const toolbar = ref.current;
    if (!toolbar) return;
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(toolbar, {
      subtree: true,
      childList: true,
      attributeFilter: ["disabled", "aria-disabled"],
    });
    return () => observer.disconnect();
  }, [ref, sync, mounted]);

  const onFocus = React.useCallback(
    (event: React.FocusEvent<HTMLElement>) => {
      const items = getToolbarItems(ref.current);
      if (!items.includes(event.target)) return;
      activeRef.current = event.target;
      sync();
    },
    [ref, sync],
  );

  const onKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      const items = getToolbarItems(ref.current);
      const index = items.indexOf(event.target as HTMLElement);
      if (index === -1) return;

      const isRtl = getComputedStyle(event.currentTarget).direction === "rtl";
      const prevKey =
        orientation === "vertical"
          ? "ArrowUp"
          : isRtl
            ? "ArrowRight"
            : "ArrowLeft";
      const nextKey =
        orientation === "vertical"
          ? "ArrowDown"
          : isRtl
            ? "ArrowLeft"
            : "ArrowRight";

      let next: HTMLElement | undefined;
      if (event.key === nextKey) next = items[(index + 1) % items.length];
      else if (event.key === prevKey) {
        next = items[(index - 1 + items.length) % items.length];
      } else if (event.key === "Home") next = items[0];
      else if (event.key === "End") next = items[items.length - 1];
      if (!next) return;

      event.preventDefault();
      next.focus();
    },
    [ref, orientation],
  );

  return { onFocus, onKeyDown };
}

interface EditorToolbarProps extends DivProps {
  orientation?: "horizontal" | "vertical";
}

function EditorToolbar({
  orientation = "horizontal",
  render,
  className,
  ref,
  ...props
}: EditorToolbarProps) {
  const { editor, labels } = useEditorContext(TOOLBAR_NAME);
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const composedRef = useMergedRefs(ref, toolbarRef);
  const { onFocus, onKeyDown } = useRovingFocus(toolbarRef, orientation);

  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        role: "toolbar",
        "aria-label": labels.toolbar,
        "aria-orientation": orientation,
        className: cn(
          "flex flex-wrap items-center gap-0.5 p-1 not-last:border-b last:not-first:border-t data-[orientation=vertical]:flex-col",
          className,
        ),
        onFocus: (event) => {
          if (!event.defaultPrevented) onFocus(event);
        },
        onKeyDown: (event) => {
          if (event.defaultPrevented) return;
          if (
            event.key === "Escape" &&
            event.currentTarget.contains(event.target as Node)
          ) {
            event.preventDefault();
            editor?.commands.focus();
            return;
          }
          onKeyDown(event);
        },
      },
      props,
    ),
    render,
    ref: composedRef,
    state: {
      slot: "editor-toolbar",
      orientation,
    },
  });
}

function EditorToolbarSeparator({
  orientation = "vertical",
  className,
  ...props
}: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="editor-toolbar-separator"
      orientation={orientation}
      {...props}
      className={cn(
        "mx-0.5 data-vertical:h-5 data-vertical:self-center",
        className,
      )}
    />
  );
}

interface EditorButtonProps extends React.ComponentProps<typeof Button> {
  pressed?: boolean;
}

function EditorButton({
  pressed,
  variant = "ghost",
  size = "icon-sm",
  className,
  onMouseDown,
  ...props
}: EditorButtonProps) {
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      aria-pressed={pressed}
      {...props}
      className={cn(
        "aria-pressed:bg-accent aria-pressed:text-accent-foreground",
        className,
      )}
      onMouseDown={(event) => {
        onMouseDown?.(event);
        if (!event.defaultPrevented) event.preventDefault();
      }}
    />
  );
}

interface EditorMarkProps extends React.ComponentProps<typeof Button> {
  mark: EditorMarkType;
}

function EditorMark({
  mark,
  disabled,
  children,
  onClick,
  ...props
}: EditorMarkProps) {
  const { editor, labels, editable } = useEditorContext(MARK_NAME);
  const state = useEditorState({
    editor,
    selector: () =>
      editor
        ? {
            active: editor.isActive(mark),
            can: editor.can().chain().toggleMark(mark).run(),
          }
        : null,
  });

  return (
    <EditorButton
      aria-label={labels[mark]}
      pressed={state?.active ?? false}
      data-mark={mark}
      disabled={disabled || !editable || !state?.can}
      {...props}
      onClick={(event, details) => {
        onClick?.(event, details);
        if (event.defaultPrevented) return;
        editor?.chain().focus().toggleMark(mark).run();
      }}
    >
      {children ?? <EditorIcon name={mark} />}
    </EditorButton>
  );
}

interface EditorBlockProps extends React.ComponentProps<typeof Button> {
  block: EditorBlockType;
}

function EditorBlock({
  block,
  disabled,
  children,
  onClick,
  ...props
}: EditorBlockProps) {
  const { editor, labels, editable } = useEditorContext(BLOCK_NAME);
  const state = useEditorState({
    editor,
    selector: () =>
      editor
        ? {
            active: getCurrentBlock(editor) === block,
            can: BLOCK_COMMANDS[block].toggle(editor.can().chain()).run(),
          }
        : null,
  });

  return (
    <EditorButton
      aria-label={labels[block]}
      pressed={state?.active ?? false}
      data-block={block}
      disabled={disabled || !editable || !state?.can}
      {...props}
      onClick={(event, details) => {
        onClick?.(event, details);
        if (event.defaultPrevented || !editor) return;
        BLOCK_COMMANDS[block].toggle(editor.chain().focus()).run();
      }}
    >
      {children ?? <EditorIcon name={block} />}
    </EditorButton>
  );
}

interface EditorBlockSelectProps extends React.ComponentProps<
  typeof SelectTrigger
> {
  blocks?: EditorBlockType[];
}

function EditorBlockSelect({
  blocks = [...BLOCKS],
  disabled,
  size = "sm",
  className,
  ...props
}: EditorBlockSelectProps) {
  const { editor, labels, editable } = useEditorContext(BLOCK_SELECT_NAME);
  const current = useEditorState({
    editor,
    selector: () => (editor ? getCurrentBlock(editor) : undefined),
  });
  const focusEditorOnCloseRef = React.useRef(false);

  return (
    <Select
      items={blocks.map((block) => ({ value: block, label: labels[block] }))}
      value={current && blocks.includes(current) ? current : null}
      onValueChange={(value) => {
        if (!editor || !value) return;
        focusEditorOnCloseRef.current = true;
        BLOCK_COMMANDS[value].set(editor.chain()).run();
      }}
      onOpenChange={(open, details) => {
        if (!open && details.reason === "escape-key") {
          focusEditorOnCloseRef.current = true;
        }
      }}
      onOpenChangeComplete={(open) => {
        if (open || !focusEditorOnCloseRef.current) return;
        focusEditorOnCloseRef.current = false;
        editor?.view.focus();
      }}
      disabled={disabled || !editable || !editor}
    >
      <SelectTrigger
        size={size}
        aria-label={labels.blockType}
        data-slot="editor-block-select"
        {...props}
        className={cn(
          "w-36 border-transparent bg-transparent shadow-none hover:bg-accent dark:bg-transparent dark:hover:bg-accent/50",
          className,
        )}
      >
        <SelectValue placeholder={labels.blockType} />
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {blocks.map((block) => (
          <SelectItem key={block} value={block}>
            {labels[block]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface EditorLinkProps extends Omit<
  React.ComponentProps<typeof Button>,
  "children"
> {
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function EditorLink({
  open: openProp,
  onOpenChange,
  disabled,
  children,
  ...props
}: EditorLinkProps) {
  const { editor, labels, editable, linkOpeners } = useEditorContext(LINK_NAME);
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const open = openProp ?? uncontrolledOpen;
  const [url, setUrl] = React.useState("");
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const focusEditorOnCloseRef = React.useRef(false);
  const outsidePressRef = React.useRef(false);
  const [invalid, setInvalid] = React.useState(false);
  const inputId = React.useId();

  const state = useEditorState({
    editor,
    selector: () =>
      editor
        ? {
            active: editor.isActive("link"),
            can: editor.can().chain().setLink({ href: "/" }).run(),
          }
        : null,
  });
  const isDisabled = disabled || !editable || !state?.can;

  const [prevSync, setPrevSync] = React.useState<{
    open: boolean;
    editor: TiptapEditor | null;
  }>({ open: false, editor: null });
  if (open !== prevSync.open || editor !== prevSync.editor) {
    setPrevSync({ open, editor });
    if (open) {
      setUrl((editor?.getAttributes("link").href as string | undefined) ?? "");
      setInvalid(false);
    }
  }

  const onOpenChangeRef = useValueAsRef(onOpenChange);
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (next) focusEditorOnCloseRef.current = false;
      if (openProp === undefined) setUncontrolledOpen(next);
      onOpenChangeRef.current?.(next);
    },
    [openProp, onOpenChangeRef],
  );

  const isDisabledRef = useValueAsRef(isDisabled);
  React.useEffect(() => {
    const opener = (): LinkOpenResult => {
      if (!triggerRef.current?.isConnected) return "absent";
      if (isDisabledRef.current) return "disabled";
      setOpen(true);
      focusEditorOnCloseRef.current = true;
      return "opened";
    };
    linkOpeners.add(opener);
    return () => {
      linkOpeners.delete(opener);
    };
  }, [isDisabledRef, linkOpeners, setOpen]);

  const onApply = React.useCallback(
    (href: string) => {
      if (!editor) return;
      const trimmed = href.trim();
      const normalized = normalizeHref(trimmed);
      if (
        trimmed &&
        (/\s/.test(trimmed) || !editor.can().setLink({ href: normalized }))
      ) {
        setInvalid(true);
        return;
      }
      const chain = editor.chain().focus().extendMarkRange("link");
      if (!trimmed) {
        chain.unsetLink().run();
      } else if (editor.state.selection.empty && !editor.isActive("link")) {
        chain
          .insertContent({
            type: "text",
            text: trimmed,
            marks: [{ type: "link", attrs: { href: normalized } }],
          })
          .command(moveCaretPastLink)
          .run();
      } else {
        chain.setLink({ href: normalized }).command(moveCaretPastLink).run();
      }
      focusEditorOnCloseRef.current = true;
      setOpen(false);
    },
    [editor, setOpen],
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        outsidePressRef.current = !next && details.reason === "outside-press";
        setOpen(next);
        if (!next && details.reason === "escape-key") {
          focusEditorOnCloseRef.current = true;
        }
      }}
    >
      <PopoverTrigger
        ref={triggerRef}
        render={
          <EditorButton
            aria-label={labels.link}
            pressed={state?.active ?? false}
            disabled={isDisabled}
            data-slot="editor-link"
            {...props}
          />
        }
      >
        {children ?? <LinkIcon />}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        data-slot="editor-link-content"
        className="w-80 p-1"
        initialFocus={() => inputRef.current}
        finalFocus={() => {
          const focusEditor = focusEditorOnCloseRef.current;
          focusEditorOnCloseRef.current = false;
          if (outsidePressRef.current) return null;
          return focusEditor ? editor?.view.dom : undefined;
        }}
      >
        <div className="flex items-center gap-1">
          <label htmlFor={inputId} className="sr-only">
            {labels.linkUrl}
          </label>
          <Input
            ref={inputRef}
            id={inputId}
            inputMode="url"
            autoComplete="off"
            placeholder={labels.linkPlaceholder}
            value={url}
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              setUrl(event.target.value);
              setInvalid(false);
            }}
            onKeyDown={(event) => {
              if (
                event.key !== "Enter" ||
                event.nativeEvent.isComposing ||
                event.keyCode === 229
              ) {
                return;
              }
              event.preventDefault();
              onApply(url);
            }}
            className="h-7 flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={labels.applyLink}
            onClick={() => onApply(url)}
          >
            <CornerDownLeftIcon />
          </Button>
          {state?.active && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={labels.removeLink}
              onClick={() => onApply("")}
            >
              <UnlinkIcon />
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function EditorUndo({
  disabled,
  children,
  onClick,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { editor, labels, editable } = useEditorContext(UNDO_NAME);
  const can = useEditorState({
    editor,
    selector: () => editor?.can().undo() ?? false,
  });

  return (
    <EditorButton
      aria-label={labels.undo}
      disabled={disabled || !editable || !can}
      data-slot="editor-undo"
      {...props}
      onClick={(event, details) => {
        onClick?.(event, details);
        if (event.defaultPrevented) return;
        editor?.chain().focus().undo().run();
      }}
    >
      {children ?? <Undo2Icon className="cn-rtl-flip" />}
    </EditorButton>
  );
}

function EditorRedo({
  disabled,
  children,
  onClick,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { editor, labels, editable } = useEditorContext(REDO_NAME);
  const can = useEditorState({
    editor,
    selector: () => editor?.can().redo() ?? false,
  });

  return (
    <EditorButton
      aria-label={labels.redo}
      disabled={disabled || !editable || !can}
      data-slot="editor-redo"
      {...props}
      onClick={(event, details) => {
        onClick?.(event, details);
        if (event.defaultPrevented) return;
        editor?.chain().focus().redo().run();
      }}
    >
      {children ?? <Redo2Icon className="cn-rtl-flip" />}
    </EditorButton>
  );
}

interface FloatingOptions {
  side?: Side;
  sideOffset?: number;
  align?: Align;
  alignOffset?: number;
  avoidCollisions?: boolean;
  collisionPadding?: number;
  portalContainer?: Element | DocumentFragment | null;
}

function useEditorFloating(
  open: boolean,
  editor: TiptapEditor | null,
  getRect: () => DOMRect | null,
  boundary: Element | null,
  {
    side = "top",
    sideOffset = 8,
    align = "center",
    alignOffset = 0,
    avoidCollisions = true,
    collisionPadding = 8,
  }: FloatingOptions,
) {
  const reference = React.useMemo(
    () =>
      open && editor
        ? {
            getBoundingClientRect: () =>
              getRect() ?? new DOMRect(-9999, -9999, 0, 0),
            contextElement: editor.view.dom,
          }
        : null,
    [open, editor, getRect],
  );

  const {
    refs: { setFloating },
    placement,
    floatingStyles,
    isPositioned,
    middlewareData,
    update,
  } = useFloating({
    open: !!reference,
    placement: align === "center" ? side : `${side}-${align}`,
    strategy: "fixed",
    middleware: [
      offset({ mainAxis: sideOffset, alignmentAxis: alignOffset }),
      avoidCollisions &&
        flip({ padding: collisionPadding, boundary: boundary ?? undefined }),
      avoidCollisions &&
        shift({ padding: collisionPadding, boundary: boundary ?? undefined }),
      hide({ strategy: "referenceHidden", boundary: boundary ?? undefined }),
    ],
    whileElementsMounted: autoUpdate,
    elements: { reference },
  });

  const placedSide = placement.split("-")[0] as Side;
  const hidden = !isPositioned || middlewareData.hide?.referenceHidden;

  return {
    setFloating,
    update,
    side: placedSide,
    style: {
      ...floatingStyles,
      visibility: hidden ? "hidden" : undefined,
    } satisfies React.CSSProperties,
  };
}

interface EditorBubbleMenuProps extends DivProps, FloatingOptions {}

function EditorBubbleMenu({
  side,
  sideOffset,
  align,
  alignOffset,
  avoidCollisions,
  collisionPadding,
  portalContainer,
  render,
  className,
  ref,
  ...props
}: EditorBubbleMenuProps) {
  const { editor, labels, editable } = useEditorContext(BUBBLE_MENU_NAME);
  const [hasFocus, setHasFocus] = React.useState(false);
  const state = useEditorState({
    editor,
    selector: () => {
      if (!editor) return null;
      const { selection, doc } = editor.state;
      const { from, to, empty } = selection;
      return {
        from,
        to,
        focused: editor.isFocused,
        visible:
          !empty &&
          !(selection instanceof NodeSelection) &&
          !editor.isActive("codeBlock") &&
          doc.textBetween(from, to, " ").trim().length > 0,
      };
    },
  });

  const open = editable && !!state?.visible && (state.focused || hasFocus);
  const contentElement = editor?.view.dom.parentElement ?? null;
  const getSelectionRect = React.useCallback(() => {
    if (!editor) return null;
    const { from, to, head } = editor.state.selection;
    const rect = posToDOMRect(editor.view, from, to);
    const headRect = posToDOMRect(editor.view, head, head);
    return rect.height > headRect.height * 1.5 ? headRect : rect;
  }, [editor]);
  const blurTimeoutRef = React.useRef<number | null>(null);

  if (!state?.visible && hasFocus) setHasFocus(false);

  React.useEffect(
    () => () => {
      if (blurTimeoutRef.current) window.clearTimeout(blurTimeoutRef.current);
    },
    [],
  );

  const {
    setFloating,
    update,
    side: placedSide,
    style,
  } = useEditorFloating(open, editor, getSelectionRect, contentElement, {
    side,
    sideOffset,
    align,
    alignOffset,
    avoidCollisions,
    collisionPadding,
  });

  React.useEffect(() => {
    if (open) update();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the menu follows the selection as it moves
  }, [open, update, state?.from, state?.to]);

  const menuRef = React.useRef<HTMLDivElement>(null);
  const composedRef = useMergedRefs(ref, menuRef);
  const { onFocus, onKeyDown } = useRovingFocus(menuRef, "horizontal", open);

  const onMenuFocus = React.useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      if (blurTimeoutRef.current) window.clearTimeout(blurTimeoutRef.current);
      setHasFocus(true);
      if (!event.defaultPrevented) onFocus(event);
    },
    [onFocus],
  );

  const onMenuBlur = React.useCallback(() => {
    blurTimeoutRef.current = window.setTimeout(() => setHasFocus(false));
  }, []);

  const element = useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      // oxlint-disable-next-line react/refs -- the focus handlers read the timeout ref in events, not during render
      {
        role: "toolbar",
        "aria-label": labels.toolbar,
        "aria-orientation": "horizontal",
        className: cn(
          "cn-menu-target cn-menu-translucent flex items-center gap-0.5 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          className,
        ),
        onMouseDown: (event) => {
          if (!(event.target instanceof HTMLInputElement)) {
            event.preventDefault();
          }
        },
        onFocus: onMenuFocus,
        onBlur: onMenuBlur,
        onKeyDown: (event) => {
          if (event.defaultPrevented) return;
          if (event.key === "Escape") {
            event.preventDefault();
            editor?.commands.focus();
            return;
          }
          onKeyDown(event);
        },
      },
      props,
    ),
    render,
    ref: composedRef,
    state: {
      slot: "editor-bubble-menu",
      side: placedSide,
      state: "open",
    },
  });

  if (!open || typeof document === "undefined") return null;

  return ReactDOM.createPortal(
    <div
      ref={setFloating}
      data-slot="editor-bubble-menu-positioner"
      style={style}
      className="z-50"
    >
      {element}
    </div>,
    portalContainer ?? document.body,
  );
}

interface EditorSlashMenuItemData {
  value: string;
  label: string;
  description?: string;
  keywords?: string[];
  icon?: React.ReactNode;
  onSelect: (props: { editor: TiptapEditor; range: Range }) => void;
}

function getDefaultSlashMenuItems(
  labels: EditorLabels,
): EditorSlashMenuItemData[] {
  return [
    ...BLOCKS.map((block) => ({
      value: block,
      label: labels[block],
      icon: <EditorIcon name={block} />,
      onSelect: ({ editor, range }: { editor: TiptapEditor; range: Range }) => {
        BLOCK_COMMANDS[block]
          .set(editor.chain().focus().deleteRange(range))
          .run();
      },
    })),
    {
      value: "horizontalRule",
      label: labels.horizontalRule,
      keywords: ["hr", "separator", "line"],
      icon: <EditorIcon name="horizontalRule" />,
      onSelect: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHorizontalRule().run();
      },
    },
  ];
}

function filterSlashMenuItems(items: EditorSlashMenuItemData[], query: string) {
  const search = query.trim().toLowerCase();
  if (!search) return items;
  return items.filter((item) =>
    [item.label, item.value, ...(item.keywords ?? [])].some((text) =>
      text.toLowerCase().includes(search),
    ),
  );
}

interface SlashMenuContextValue {
  listboxId: string;
  highlightedValue?: string;
  getOptionId: (value: string) => string;
  onHighlight: (value: string) => void;
  onSelect: (item: EditorSlashMenuItemData) => void;
}

const SlashMenuContext = React.createContext<SlashMenuContextValue | null>(
  null,
);

interface SlashMenuState {
  open: boolean;
  query: string;
  highlightedIndex: number;
  clientRect: (() => DOMRect | null) | null;
}

interface EditorSlashMenuProps
  extends Omit<DivProps, "children">, Omit<FloatingOptions, "side"> {
  items?:
    | EditorSlashMenuItemData[]
    | ((defaultItems: EditorSlashMenuItemData[]) => EditorSlashMenuItemData[]);
  char?: string;
  side?: "top" | "bottom";
  children?: (item: EditorSlashMenuItemData) => React.ReactNode;
}

function EditorSlashMenu({
  items: itemsProp,
  char = "/",
  side = "bottom",
  sideOffset = 4,
  align = "start",
  alignOffset,
  avoidCollisions,
  collisionPadding,
  portalContainer,
  render,
  className,
  children,
  ...props
}: EditorSlashMenuProps) {
  const { editor, labels } = useEditorContext(SLASH_MENU_NAME);
  const [state, setState] = React.useState<SlashMenuState>({
    open: false,
    query: "",
    highlightedIndex: 0,
    clientRect: null,
  });
  const listboxId = React.useId();

  const allItems = React.useMemo(() => {
    const defaults = getDefaultSlashMenuItems(labels);
    if (!itemsProp) return defaults;
    return typeof itemsProp === "function" ? itemsProp(defaults) : itemsProp;
  }, [itemsProp, labels]);
  const items = React.useMemo(
    () => filterSlashMenuItems(allItems, state.query),
    [allItems, state.query],
  );
  const highlightedIndex = Math.min(
    state.highlightedIndex,
    Math.max(items.length - 1, 0),
  );
  const highlightedItem = items[highlightedIndex];

  const commandRef = React.useRef<
    ((item: EditorSlashMenuItemData) => void) | null
  >(null);
  const pluginKey = React.useMemo(
    () => new PluginKey(`editorSlashMenu${listboxId.replace(/[^\w]/g, "")}`),
    [listboxId],
  );

  const onSelect = React.useCallback((item: EditorSlashMenuItemData) => {
    commandRef.current?.(item);
  }, []);

  const keyDownRef = useValueAsRef((event: KeyboardEvent) => {
    if (!editor) return false;
    if (event.key === "Escape") {
      exitSuggestion(editor.view, pluginKey);
      return true;
    }
    if (!items.length) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setState((prev) => ({
        ...prev,
        highlightedIndex:
          (highlightedIndex + delta + items.length) % items.length,
      }));
      return true;
    }
    if (event.key === "Enter" || event.key === "Tab") {
      if (highlightedItem) onSelect(highlightedItem);
      return true;
    }
    return false;
  });

  React.useEffect(() => {
    if (!editor || editor.isDestroyed) return;

    const plugin = Suggestion<EditorSlashMenuItemData, EditorSlashMenuItemData>(
      {
        editor,
        pluginKey,
        char,
        allow: ({ state, range }) =>
          state.doc.resolve(range.from).parent.type.name !== "codeBlock",
        command: ({ editor, range, props: item }) => {
          item.onSelect({ editor, range });
        },
        render: () => ({
          onStart: (props) => {
            commandRef.current = props.command;
            setState({
              open: true,
              query: props.query,
              highlightedIndex: 0,
              clientRect: props.clientRect ?? null,
            });
          },
          onUpdate: (props) => {
            commandRef.current = props.command;
            setState((prev) =>
              prev.query === props.query
                ? prev
                : { ...prev, query: props.query, highlightedIndex: 0 },
            );
          },
          onExit: () => {
            commandRef.current = null;
            setState({
              open: false,
              query: "",
              highlightedIndex: 0,
              clientRect: null,
            });
          },
          onKeyDown: ({ event }) => keyDownRef.current(event),
        }),
      },
    );

    editor.registerPlugin(plugin, (plugin, plugins) => [plugin, ...plugins]);
    return () => {
      if (!editor.isDestroyed) editor.unregisterPlugin(pluginKey);
    };
  }, [editor, char, pluginKey, keyDownRef]);

  const { clientRect } = state;
  const getTriggerRect = React.useCallback(
    () => clientRect?.() ?? null,
    [clientRect],
  );

  const getOptionId = React.useCallback(
    (value: string) => `${listboxId}-${value}`,
    [listboxId],
  );

  useIsoLayoutEffect(() => {
    if (!editor || !state.open) return;
    const dom = editor.view.dom;
    dom.setAttribute("aria-controls", listboxId);
    dom.setAttribute("aria-autocomplete", "list");
    if (highlightedItem) {
      dom.setAttribute(
        "aria-activedescendant",
        getOptionId(highlightedItem.value),
      );
    } else {
      dom.removeAttribute("aria-activedescendant");
    }
    return () => {
      for (const name of [
        "aria-controls",
        "aria-autocomplete",
        "aria-activedescendant",
      ]) {
        dom.removeAttribute(name);
      }
    };
  }, [editor, state.open, listboxId, highlightedItem, getOptionId]);

  const {
    setFloating,
    update,
    side: placedSide,
    style,
  } = useEditorFloating(state.open, editor, getTriggerRect, null, {
    side,
    sideOffset,
    align,
    alignOffset,
    avoidCollisions,
    collisionPadding,
  });

  React.useEffect(() => {
    if (state.open) update();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the menu follows the trigger as the query grows
  }, [state.open, state.query, update]);

  const contextValue = React.useMemo<SlashMenuContextValue>(
    () => ({
      listboxId,
      highlightedValue: highlightedItem?.value,
      getOptionId,
      onHighlight: (value) =>
        setState((prev) => ({
          ...prev,
          highlightedIndex: Math.max(
            items.findIndex((item) => item.value === value),
            0,
          ),
        })),
      onSelect,
    }),
    [listboxId, highlightedItem, getOptionId, items, onSelect],
  );

  const element = useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        id: listboxId,
        role: "listbox",
        "aria-label": labels.commands,
        className: cn(
          "cn-menu-target cn-menu-translucent flex max-h-80 w-64 flex-col overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-md data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          className,
        ),
        onMouseDown: (event) => event.preventDefault(),
        children: items.length ? (
          items.map((item) => (
            <React.Fragment key={item.value}>
              {children ? children(item) : <EditorSlashMenuItem item={item} />}
            </React.Fragment>
          ))
        ) : (
          <div
            data-slot="editor-slash-menu-empty"
            className="px-1.5 py-1 text-xs text-muted-foreground"
          >
            {labels.noResults}
          </div>
        ),
      },
      props,
    ),
    render,
    state: {
      slot: "editor-slash-menu",
      side: placedSide,
      state: "open",
    },
  });

  if (!state.open || typeof document === "undefined") return null;

  return ReactDOM.createPortal(
    <div
      ref={setFloating}
      data-slot="editor-slash-menu-positioner"
      style={style}
      className="z-50"
    >
      <SlashMenuContext.Provider value={contextValue}>
        {element}
      </SlashMenuContext.Provider>
    </div>,
    portalContainer ?? document.body,
  );
}

interface EditorSlashMenuItemProps extends DivProps {
  item: EditorSlashMenuItemData;
}

function EditorSlashMenuItem({
  item,
  render,
  className,
  children,
  ref,
  ...props
}: EditorSlashMenuItemProps) {
  const context = React.useContext(SlashMenuContext);
  if (!context) {
    throw new Error(
      `\`${SLASH_MENU_ITEM_NAME}\` must be used within \`${SLASH_MENU_NAME}\``,
    );
  }
  const { highlightedValue, getOptionId, onHighlight, onSelect } = context;
  const highlighted = highlightedValue === item.value;
  const itemRef = React.useRef<HTMLDivElement>(null);
  const composedRef = useMergedRefs(ref, itemRef);

  useIsoLayoutEffect(() => {
    if (highlighted) itemRef.current?.scrollIntoView({ block: "nearest" });
  }, [highlighted]);

  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        id: getOptionId(item.value),
        role: "option",
        "aria-selected": highlighted,
        className: cn(
          "flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
          className,
        ),
        onPointerMove: (event) => {
          if (!event.defaultPrevented && !highlighted) onHighlight(item.value);
        },
        onClick: (event) => {
          if (!event.defaultPrevented) onSelect(item);
        },
        children: children ?? (
          <>
            {item.icon && (
              <span
                data-slot="editor-slash-menu-item-icon"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background"
              >
                {item.icon}
              </span>
            )}
            <span className="flex min-w-0 flex-col">
              <span className="truncate">{item.label}</span>
              {item.description && (
                <span
                  data-slot="editor-slash-menu-item-description"
                  className="truncate text-xs text-muted-foreground"
                >
                  {item.description}
                </span>
              )}
            </span>
          </>
        ),
      },
      props,
    ),
    render,
    ref: composedRef,
    state: {
      slot: "editor-slash-menu-item",
      highlighted,
    },
  });
}

interface EditorCharacterCountProps
  extends
    Omit<React.ComponentProps<"div">, "children">,
    Omit<useRender.ComponentProps<"div">, "children"> {
  mode?: "characters" | "words";
  children?: (count: {
    characters: number;
    words: number;
    limit?: number;
  }) => React.ReactNode;
}

function EditorCharacterCount({
  mode = "characters",
  render,
  className,
  children,
  ...props
}: EditorCharacterCountProps) {
  const { editor, limit } = useEditorContext(CHARACTER_COUNT_NAME);
  const count = useEditorState({
    editor,
    selector: () => ({
      characters: editor?.storage.characterCount.characters() ?? 0,
      words: editor?.storage.characterCount.words() ?? 0,
    }),
  }) ?? { characters: 0, words: 0 };
  const isLimit =
    mode === "characters" && limit !== undefined && count.characters >= limit;

  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          "text-xs text-muted-foreground tabular-nums data-limit:text-destructive",
          className,
        ),
        children: children
          ? children({ ...count, limit })
          : mode === "words"
            ? count.words
            : limit !== undefined
              ? `${count.characters}/${limit}`
              : count.characters,
      },
      props,
    ),
    render,
    state: {
      slot: "editor-character-count",
      limit: isLimit,
    },
  });
}

export {
  Editor,
  EditorContent,
  EditorToolbar,
  EditorToolbarSeparator,
  EditorMark,
  EditorBlock,
  EditorBlockSelect,
  EditorLink,
  EditorUndo,
  EditorRedo,
  EditorBubbleMenu,
  EditorSlashMenu,
  EditorSlashMenuItem,
  EditorCharacterCount,
  useEditorInstance,
  getDefaultSlashMenuItems,
  type EditorSlashMenuItemData,
};
