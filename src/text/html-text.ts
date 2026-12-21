import { parse } from "node-html-parser";

/**
 * An HTML article as plain text that keeps its paragraphs (one empty line between them). Longer than `max`, it stops
 * at the end of the last whole sentence that fits, followed by "…".
 */
export function articleText(html: string | null | undefined, max: number): string | null {
  const paragraphs = decodeEntities((html ?? "").replace(/<\/(p|div|h\d|li)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const text = paragraphs.join("\n\n");
  if (text.length === 0) return null;
  if (text.length <= max) return text;
  const room = text.slice(0, max - 1);
  const sentenceEnd = Math.max(room.lastIndexOf(". "), room.lastIndexOf(".\n"));
  return `${(sentenceEnd > max / 2 ? room.slice(0, sentenceEnd + 1) : room).trimEnd()}…`;
}

/** Strips HTML tags and extra whitespace, cut to `max` characters; null for empty text. */
export function plainText(text: string | null | undefined, max: number): string | null {
  const plain = (text ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (plain.length === 0) return null;
  return plain.length <= max ? plain : `${plain.slice(0, max - 1).trimEnd()}…`;
}

/** &egrave; &rsquo; &#8217; and all the others. The tags are already gone. */
function decodeEntities(text: string): string {
  return parse(text).text;
}
