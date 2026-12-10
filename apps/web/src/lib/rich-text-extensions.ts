import { Image } from "@tiptap/extension-image";
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@tiptap/extension-table";

import { isAllowedRichTextImage } from "./rich-text.ts";

export function createRichTextExtensions(imageOrigin: string | null) {
  return [
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    Image.extend({
      parseHTML() {
        return [
          {
            tag: "img[src][alt]",
            getAttrs: (element) =>
              isAllowedRichTextImage(
                {
                  src: element.getAttribute("src") ?? "",
                  alt: element.getAttribute("alt") ?? "",
                },
                imageOrigin,
              )
                ? null
                : false,
          },
        ];
      },
    }).configure({ inline: false, allowBase64: false }),
  ];
}

export const richTextBlocks = [
  "paragraph",
  "heading2",
  "heading3",
  "bulletList",
  "orderedList",
  "blockquote",
] as const;

export const richTextSlashBlocks = new Set<string>([
  ...richTextBlocks,
  "horizontalRule",
]);
