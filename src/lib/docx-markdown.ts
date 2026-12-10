import mammoth from "mammoth";

const decodeHtmlEntities = (text: string): string =>
  text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

/**
 * Converts mammoth HTML output into clean Markdown while preserving bold,
 * italic, headings, links, and list structure.
 */
export const htmlToMarkdown = (html: string): string => {
  if (!html) return "";

  let md = html
    .replace(/\r\n/g, "\n")
    // Links
    .replace(
      /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
      (_m, href: string, inner: string) => {
        const cleanInner = inner.replace(/<[^>]+>/g, "").trim();
        return cleanInner ? `[${cleanInner}](${href})` : href;
      },
    )
    // Headings -> bold standalone lines (cleaner inside FAQ cards)
    .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, (_m, inner: string) => {
      const clean = inner.replace(/<[^>]+>/g, "").trim();
      return clean ? `\n\n**${clean}**\n\n` : "\n\n";
    })
    // Bold & Italic (wrap each line separately so ** never spans across blank lines)
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, (_m, _tag: string, inner: string) => {
      const cleaned = inner.replace(/<br\s*\/?>/gi, "\n").replace(/<\/?p[^>]*>/gi, "\n");
      if (!cleaned.trim()) return inner;
      return cleaned
        .split("\n")
        .map((part) => {
          const t = part.trim();
          if (!t) return "";
          const lead = part.match(/^\s*/)?.[0] ?? "";
          const trail = part.match(/\s*$/)?.[0] ?? "";
          return `${lead}**${t}**${trail}`;
        })
        .join("\n");
    })
    .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, (_m, _tag: string, inner: string) => {
      const cleaned = inner.replace(/<br\s*\/?>/gi, "\n").replace(/<\/?p[^>]*>/gi, "\n");
      if (!cleaned.trim()) return inner;
      return cleaned
        .split("\n")
        .map((part) => {
          const t = part.trim();
          if (!t) return "";
          const lead = part.match(/^\s*/)?.[0] ?? "";
          const trail = part.match(/\s*$/)?.[0] ?? "";
          return `${lead}*${t}*${trail}`;
        })
        .join("\n");
    })
    // Lists
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner: string) => {
      const clean = inner.replace(/<\/?p[^>]*>/gi, " ").trim();
      return clean ? `\n- ${clean}` : "";
    })
    .replace(/<\/?(ul|ol)[^>]*>/gi, "\n")
    // Line breaks, horizontal rules & paragraphs
    .replace(/<hr\s*\/?>/gi, "\n\n---\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<p[^>]*>/gi, "")
    // Strip any remaining HTML tags
    .replace(/<[^>]+>/g, "");

  md = decodeHtmlEntities(md)
    // Clean up trailing spaces on lines and excessive blank lines
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return md;
};

/**
 * Extracts clean Markdown from a .docx buffer while preserving bold, italic,
 * headings, and list formatting.
 */
export const docxToMarkdown = async (buffer: Buffer): Promise<string> => {
  const result = await mammoth.convertToHtml({ buffer });
  return htmlToMarkdown(result.value);
};
