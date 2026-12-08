import { sanitizeStoreUrl } from "./store-links.ts";

export interface SanitizeRichTextOptions {
  resolveHref?: (path: string) => string;
}

const allowedTags = new Set([
  "p",
  "h2",
  "h3",
  "ul",
  "ol",
  "li",
  "blockquote",
  "br",
  "hr",
  "strong",
  "em",
  "a",
  "code",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
]);

const voidTags = new Set(["br", "hr"]);

const blockTags = new Set([
  "p",
  "h2",
  "h3",
  "ul",
  "ol",
  "blockquote",
  "hr",
  "table",
]);

const tagAliases: Record<string, string> = {
  b: "strong",
  i: "em",
  h1: "h2",
  h4: "h3",
  h5: "h3",
  h6: "h3",
  div: "p",
};

const droppedContainerTags = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "svg",
  "math",
  "template",
  "noscript",
  "textarea",
  "title",
  "xmp",
]);

const namedEntities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00A0",
};

function decodeEntities(value: string) {
  return value.replace(
    /&(?:#x([0-9a-f]+)|#([0-9]+)|([a-z]+));?/gi,
    (
      match,
      hex: string | undefined,
      dec: string | undefined,
      name: string | undefined,
    ) => {
      if (hex) {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : "";
      }
      if (dec) {
        const code = Number.parseInt(dec, 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : "";
      }
      if (name) {
        return namedEntities[name.toLowerCase()] ?? match;
      }
      return match;
    },
  );
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value: string) {
  return escapeHtml(value).replaceAll("'", "&#39;");
}

function isWhitespace(char: string) {
  return (
    char === " " ||
    char === "\t" ||
    char === "\n" ||
    char === "\r" ||
    char === "\f"
  );
}

function isAsciiLetter(char: string | undefined) {
  if (!char) return false;
  const code = char.charCodeAt(0);
  return (code >= 97 && code <= 122) || (code >= 65 && code <= 90);
}

function isTagNameChar(char: string) {
  const code = char.charCodeAt(0);
  return (
    (code >= 97 && code <= 122) ||
    (code >= 65 && code <= 90) ||
    (code >= 48 && code <= 57) ||
    char === "-" ||
    char === ":"
  );
}

function parseAttributes(source: string, start: number) {
  const attrs = new Map<string, string>();
  let index = start;
  const length = source.length;

  while (index < length) {
    while (index < length && isWhitespace(source[index]!)) index++;
    if (index >= length) break;
    const ch = source[index]!;
    if (ch === ">") return { attrs, nextIndex: index + 1 };
    if (ch === "/" && source[index + 1] === ">") {
      return { attrs, nextIndex: index + 2 };
    }

    const nameStart = index;
    while (
      index < length &&
      !isWhitespace(source[index]!) &&
      source[index] !== "=" &&
      source[index] !== ">" &&
      source[index] !== "/"
    ) {
      index++;
    }
    const name = source.slice(nameStart, index).toLowerCase();

    while (index < length && isWhitespace(source[index]!)) index++;
    let value = "";
    if (source[index] === "=") {
      index++;
      while (index < length && isWhitespace(source[index]!)) index++;
      const quote = source[index];
      if (quote === '"' || quote === "'") {
        index++;
        const valueStart = index;
        while (index < length && source[index] !== quote) index++;
        value = source.slice(valueStart, index);
        if (source[index] === quote) index++;
      } else {
        const valueStart = index;
        while (
          index < length &&
          !isWhitespace(source[index]!) &&
          source[index] !== ">"
        ) {
          index++;
        }
        value = source.slice(valueStart, index);
      }
    }

    if (name && !attrs.has(name)) {
      attrs.set(name, decodeEntities(value));
    }
  }

  return { attrs, nextIndex: length };
}

export function sanitizeRichText(
  html: string,
  options: SanitizeRichTextOptions = {},
): string {
  const output: string[] = [];
  const openStack: string[] = [];
  let droppedContainer: string | null = null;
  let droppedDepth = 0;
  let index = 0;
  const length = html.length;

  while (index < length) {
    const lt = html.indexOf("<", index);
    if (lt === -1) {
      if (!droppedContainer) {
        output.push(escapeHtml(decodeEntities(html.slice(index))));
      }
      break;
    }

    if (lt > index && !droppedContainer) {
      output.push(escapeHtml(decodeEntities(html.slice(index, lt))));
    }

    if (html.startsWith("<!--", lt)) {
      const endComment = html.indexOf("-->", lt + 4);
      index = endComment === -1 ? length : endComment + 3;
      continue;
    }

    if (html[lt + 1] === "!" || html[lt + 1] === "?") {
      const gt = html.indexOf(">", lt + 2);
      index = gt === -1 ? length : gt + 1;
      continue;
    }

    const isClosing = html[lt + 1] === "/";
    const nameStart = lt + (isClosing ? 2 : 1);
    if (!isAsciiLetter(html[nameStart])) {
      if (!droppedContainer) output.push("&lt;");
      index = lt + 1;
      continue;
    }
    let nameEnd = nameStart;
    while (nameEnd < length && isTagNameChar(html[nameEnd]!)) nameEnd++;

    const rawTag = html.slice(nameStart, nameEnd).toLowerCase();
    const { attrs, nextIndex } = parseAttributes(html, nameEnd);
    index = nextIndex;

    if (droppedContainer) {
      if (rawTag === droppedContainer) {
        if (isClosing) {
          droppedDepth--;
          if (droppedDepth <= 0) {
            droppedContainer = null;
            droppedDepth = 0;
          }
        } else {
          droppedDepth++;
        }
      }
      continue;
    }

    if (!isClosing && droppedContainerTags.has(rawTag)) {
      droppedContainer = rawTag;
      droppedDepth = 1;
      continue;
    }

    const tag = tagAliases[rawTag] ?? rawTag;
    if (!allowedTags.has(tag)) continue;

    if (voidTags.has(tag)) {
      if (!isClosing) {
        if (blockTags.has(tag)) {
          const pIndex = openStack.lastIndexOf("p");
          if (pIndex !== -1) {
            while (openStack.length > pIndex) {
              output.push(`</${openStack.pop()!}>`);
            }
          }
        }
        output.push(`<${tag}>`);
      }
      continue;
    }

    if (isClosing) {
      const stackIndex = openStack.lastIndexOf(tag);
      if (stackIndex === -1) continue;
      while (openStack.length > stackIndex) {
        const closed = openStack.pop()!;
        output.push(`</${closed}>`);
      }
      continue;
    }

    if (tag === "a") {
      if (openStack.includes("a")) continue;
      const rawHref = attrs.get("href");
      const validated = rawHref ? sanitizeStoreUrl(rawHref) : null;
      if (!validated) continue;
      const href =
        validated.kind === "path" && options.resolveHref
          ? options.resolveHref(validated.href)
          : validated.href;
      if (validated.kind === "url") {
        output.push(
          `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">`,
        );
      } else {
        output.push(`<a href="${escapeAttr(href)}">`);
      }
      openStack.push("a");
      continue;
    }

    if (blockTags.has(tag)) {
      const pIndex = openStack.lastIndexOf("p");
      if (pIndex !== -1) {
        while (openStack.length > pIndex) {
          output.push(`</${openStack.pop()!}>`);
        }
      }
    }

    output.push(`<${tag}>`);
    openStack.push(tag);
  }

  while (openStack.length > 0) {
    output.push(`</${openStack.pop()!}>`);
  }

  return output.join("").replace(/<p>(?:\s|<br>)*<\/p>/g, "");
}

export function richTextToPlainText(html: string, maxLength = 160): string {
  const sanitized = sanitizeRichText(html);
  const plain = decodeEntities(
    sanitized
      .replace(
        /<\/?(?:p|h2|h3|li|tr|td|th|blockquote|ul|ol|table|thead|tbody)>/g,
        " ",
      )
      .replace(/<br>/g, " ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength - 1).trimEnd()}…`;
}
