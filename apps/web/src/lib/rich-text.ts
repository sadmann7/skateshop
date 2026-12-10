import sanitizeHtml, {
  type IOptions,
  type Tag,
  type Transformer,
} from "sanitize-html";

import { sanitizeStoreUrl } from "./store-links.ts";

export interface SanitizeRichTextOptions {
  resolveHref?: (path: string) => string;
  imageOrigin?: string | null;
}

const allowedTags = [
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
  "img",
];

const nonTextTags = [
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
];

const baseOptions: IOptions = {
  allowedTags,
  allowedAttributes: {
    a: ["href", "target", "rel"],
    img: ["src", "alt", "width", "height"],
  },
  allowedSchemes: ["https"],
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  nestingLimit: 20,
  nonTextTags,
};

const tagAliases: Record<string, string> = {
  b: "strong",
  i: "em",
  h1: "h2",
  h4: "h3",
  h5: "h3",
  h6: "h3",
  div: "p",
};

function createAnchorTransformer(
  resolveHref?: (path: string) => string,
): Transformer {
  return (_tagName, attribs): Tag => {
    const validated = attribs.href ? sanitizeStoreUrl(attribs.href) : null;
    if (!validated) return { tagName: "", attribs: {} };
    if (validated.kind === "url") {
      return {
        tagName: "a",
        attribs: {
          href: validated.href,
          target: "_blank",
          rel: "noopener noreferrer",
        },
      };
    }
    const href = resolveHref ? resolveHref(validated.href) : validated.href;
    return { tagName: "a", attribs: { href } };
  };
}

const passOneOptions: IOptions = {
  ...baseOptions,
  transformTags: {
    ...tagAliases,
    a: createAnchorTransformer(),
  },
};

const namedEntities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeBasicEntities(value: string) {
  return value.replace(
    /&(?:#x([0-9a-f]+)|#([0-9]+)|([a-z]+));/gi,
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

export function isAllowedRichTextImage(
  attribs: Record<string, string | undefined>,
  imageOrigin: string | null | undefined,
) {
  if (!imageOrigin || !attribs.alt?.trim()) return false;
  return attribs.src?.startsWith(`${imageOrigin}/f/`) ?? false;
}

function createImageFilter(imageOrigin: string | null | undefined) {
  return (frame: sanitizeHtml.IFrame) =>
    frame.tag === "img" && !isAllowedRichTextImage(frame.attribs, imageOrigin);
}

function normalizeEditorMarkup(html: string) {
  return html
    .replace(
      /<(li|th|td)><p>((?:(?!<\/?p>)[\s\S])*?)<\/p>(?=<\/\1>|<ul>|<ol>)/g,
      "<$1>$2",
    )
    .replace(
      /<table><tbody>((?:<tr>(?:<th>(?:(?!<\/?t[hdr]>)[\s\S])*?<\/th>)+<\/tr>)+)/g,
      "<table><thead>$1</thead><tbody>",
    )
    .replace(/<tbody><\/tbody>/g, "");
}

export function sanitizeRichText(
  html: string,
  options: SanitizeRichTextOptions = {},
): string {
  const exclusiveFilter = createImageFilter(options.imageOrigin);
  const firstPass = sanitizeHtml(html, {
    ...passOneOptions,
    exclusiveFilter,
  });
  const resolveHref = options.resolveHref;
  const secondPassOptions: IOptions = resolveHref
    ? {
        ...baseOptions,
        exclusiveFilter,
        transformTags: {
          a: createAnchorTransformer(resolveHref),
        },
      }
    : { ...baseOptions, exclusiveFilter };

  return normalizeEditorMarkup(
    sanitizeHtml(firstPass, secondPassOptions).replace(
      /<p>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/g,
      "",
    ),
  );
}

export function richTextToPlainText(html: string, maxLength = 160): string {
  const sanitized = sanitizeRichText(html);
  const plain = decodeBasicEntities(
    sanitized
      .replace(
        /<\/?(?:p|h2|h3|li|tr|td|th|blockquote|ul|ol|table|thead|tbody)>/g,
        " ",
      )
      .replace(/<br\s*\/?>/g, " ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength - 1).trimEnd()}…`;
}
