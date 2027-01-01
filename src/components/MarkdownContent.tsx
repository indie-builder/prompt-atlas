import { Fragment, type ReactNode } from "react";

interface MarkdownContentProps {
  markdown: string;
  onSelectSlug: (slug: string) => void;
}

type BlockNode =
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "code"; content: string };

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = trimmed
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function parseBlocks(markdown: string): BlockNode[] {
  const lines = markdown.split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", content: codeLines.join("\n") });
      continue;
    }

    if (trimmed.startsWith("### ")) {
      blocks.push({ type: "heading", level: 3, text: trimmed.slice(4).trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith("## ")) {
      blocks.push({ type: "heading", level: 2, text: trimmed.slice(3).trim() });
      i += 1;
      continue;
    }

    const nextLine = lines[i + 1] ?? "";
    if (trimmed.includes("|") && isTableSeparator(nextLine)) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = (lines[i] ?? "").trim();
        if (!rowLine || !rowLine.includes("|")) break;
        rows.push(splitTableRow(rowLine));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = (lines[i] ?? "").trim();
      if (
        !next ||
        next.startsWith("## ") ||
        next.startsWith("### ") ||
        next.startsWith("```") ||
        /^[-*]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        (next.includes("|") && isTableSeparator(lines[i + 1] ?? ""))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return blocks;
}

const INLINE_PATTERN =
  /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;

function renderInline(
  text: string,
  onSelectSlug: (slug: string) => void,
  keyPrefix: string,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIndex = 0;

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      nodes.push(text.slice(lastIndex, index));
    }

    const linkLabel = match[1];
    const linkHref = match[2];
    const codeText = match[3];
    const boldText = match[4];
    const italicText = match[5];
    const key = `${keyPrefix}-${tokenIndex}`;
    tokenIndex += 1;

    if (linkLabel !== undefined && linkHref !== undefined) {
      if (linkHref.startsWith("?prompt=")) {
        const slug = decodeURIComponent(linkHref.slice("?prompt=".length));
        nodes.push(
          <button
            key={key}
            type="button"
            className="md-prompt-link"
            onClick={() => onSelectSlug(slug)}
          >
            {linkLabel}
          </button>,
        );
      } else if (linkHref.startsWith("https://") || linkHref.startsWith("http://")) {
        nodes.push(
          <a
            key={key}
            href={linkHref}
            target="_blank"
            rel="noopener noreferrer"
            className="md-external-link"
          >
            {linkLabel}
          </a>,
        );
      } else {
        nodes.push(<Fragment key={key}>{linkLabel}</Fragment>);
      }
    } else if (codeText !== undefined) {
      nodes.push(<code key={key}>{codeText}</code>);
    } else if (boldText !== undefined) {
      nodes.push(<strong key={key}>{boldText}</strong>);
    } else if (italicText !== undefined) {
      nodes.push(<em key={key}>{italicText}</em>);
    }

    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function MarkdownContent({ markdown, onSelectSlug }: MarkdownContentProps) {
  const blocks = parseBlocks(markdown);

  return (
    <div className="markdown-body">
      {blocks.map((block, index) => {
        const key = `md-${index}`;
        if (block.type === "heading") {
          if (block.level === 2) {
            return <h2 key={key}>{renderInline(block.text, onSelectSlug, key)}</h2>;
          }
          return <h3 key={key}>{renderInline(block.text, onSelectSlug, key)}</h3>;
        }
        if (block.type === "paragraph") {
          return <p key={key}>{renderInline(block.text, onSelectSlug, key)}</p>;
        }
        if (block.type === "code") {
          return (
            <pre key={key} className="markdown-code-block" data-vaul-no-drag="">
              <code>{block.content}</code>
            </pre>
          );
        }
        if (block.type === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag key={key}>
              {block.items.map((itemText, itemIndex) => (
                <li key={`${key}-${itemIndex}`}>
                  {renderInline(itemText, onSelectSlug, `${key}-${itemIndex}`)}
                </li>
              ))}
            </Tag>
          );
        }
        return (
          <div key={key} className="table-scroll" data-vaul-no-drag="">
            <table className="markdown-table">
              <thead>
                <tr>
                  {block.headers.map((header, cellIndex) => (
                    <th key={`${key}-h-${cellIndex}`}>
                      {renderInline(header, onSelectSlug, `${key}-h-${cellIndex}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={`${key}-r-${rowIndex}`}>
                    {row.map((cell, cellIndex) => (
                      <td key={`${key}-r-${rowIndex}-c-${cellIndex}`}>
                        {renderInline(
                          cell,
                          onSelectSlug,
                          `${key}-r-${rowIndex}-c-${cellIndex}`,
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
