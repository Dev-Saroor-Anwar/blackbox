/** The few kinds of Markdown our reports use. Anything else is shown as plain text. */
export type Block =
  | { kind: "title" | "heading" | "paragraph"; text: string }
  | { kind: "list"; items: string[] };

export function parseReport(markdown: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of markdown.split(/\n{2,}/)) {
    const text = chunk.trim();
    if (text === "") continue;
    const lines = text.split("\n");
    if (text.startsWith("## ")) blocks.push({ kind: "heading", text: text.slice(3) });
    else if (text.startsWith("# ")) blocks.push({ kind: "title", text: text.slice(2) });
    else if (lines.every((line) => line.startsWith("- ")))
      blocks.push({ kind: "list", items: lines.map((line) => line.slice(2)) });
    else blocks.push({ kind: "paragraph", text });
  }
  return blocks;
}

/** Splits "It failed. [1] [2]" into text and source numbers. */
export function splitCitations(text: string): (string | number)[] {
  return text
    .split(/\s?\[(\d+)\]/)
    .map((part, index) => (index % 2 === 1 ? Number(part) : part))
    .filter((part) => part !== "");
}
