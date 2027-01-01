import { Fragment, type ReactNode } from "react";

interface MarkdownContentProps {
  markdown: string;
  onSelectSlug: (slug: string) => void;
}

interface KeyedText {
  id: string;
  text: string;
}

interface KeyedRow {
  id: string;
  cells: KeyedText[];
}

type BlockNode =
  | { id: string; type: "heading"; level: 2 | 3; text: string }
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "list"; ordered: boolean; items: KeyedText[] }
  | { id: string; type: "table"; headers: KeyedText[]; rows: KeyedRow[] }
  | { id: string; type: "code"; content: string };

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

function splitTableRow(line: string, rowId: string): KeyedText[] {
  let col = 0;
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => {
      col += 1;
      return { id: `${rowId}-c${col}`, text: cell.trim() };
    });
}

function parseBlocks(markdown: string): BlockNode[] {
  const lines = markdown.split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const startLine = i;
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
      blocks.push({ id: `code-${startLine}`, type: "code", content: codeLines.join("\n") });
      continue;
    }

    if (trimmed.startsWith("### ")) {
      blocks.push({
        id: `h3-${startLine}`,
        type: "heading",
        level: 3,
        text: trimmed.slice(4).trim(),
      });
      i += 1;
      continue;
    }

    if (trimmed.startsWith("## ")) {
      blocks.push({
        id: `h2-${startLine}`,
        type: "heading",
        level: 2,
        text: trimmed.slice(3).trim(),
      });
      i += 1;
      continue;
    }

    const nextLine = lines[i + 1] ?? "";
    if (trimmed.includes("|") && isTableSeparator(nextLine)) {
      const headers = splitTableRow(trimmed, `th-${startLine}`);
      i += 2;
      const rows: KeyedRow[] = [];
      while (i < lines.length) {
        const rowLine = (lines[i] ?? "").trim();
        if (!rowLine?.includes("|")) break;
        const rowId = `tr-${i}`;
        rows.push({ id: rowId, cells: splitTableRow(rowLine, rowId) });
        i += 1;
      }
      blocks.push({ id: `tbl-${startLine}`, type: "table", headers, rows });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: KeyedText[] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? "").trim())) {
        items.push({
          id: `ul-${i}`,
          text: (lines[i] ?? "").trim().replace(/^[-*]\s+/, ""),
        });
        i += 1;
      }
      blocks.push({ id: `list-${startLine}`, type: "list", ordered: false, items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: KeyedText[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? "").trim())) {
        items.push({
          id: `ol-${i}`,
          text: (lines[i] ?? "").trim().replace(/^\d+\.\s+/, ""),
        });
        i += 1;
      }
      blocks.push({ id: `olist-${startLine}`, type: "list", ordered: true, items });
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
    blocks.push({ id: `p-${startLine}`, type: "paragraph", text: paraLines.join(" ") });
  }

  return blocks;
}

const INLINE_PATTERN = /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;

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
      {blocks.map((block) => {
        if (block.type === "heading") {
          if (block.level === 2) {
            return <h2 key={block.id}>{renderInline(block.text, onSelectSlug, block.id)}</h2>;
          }
          return <h3 key={block.id}>{renderInline(block.text, onSelectSlug, block.id)}</h3>;
        }
        if (block.type === "paragraph") {
          return <p key={block.id}>{renderInline(block.text, onSelectSlug, block.id)}</p>;
        }
        if (block.type === "code") {
          return (
            <pre key={block.id} className="markdown-code-block" data-vaul-no-drag="">
              <code>{block.content}</code>
            </pre>
          );
        }
        if (block.type === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag key={block.id}>
              {block.items.map((item) => (
                <li key={item.id}>{renderInline(item.text, onSelectSlug, item.id)}</li>
              ))}
            </Tag>
          );
        }
        return (
          <div key={block.id} className="table-scroll" data-vaul-no-drag="">
            <table className="markdown-table">
              <thead>
                <tr>
                  {block.headers.map((header) => (
                    <th key={header.id}>{renderInline(header.text, onSelectSlug, header.id)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row) => (
                  <tr key={row.id}>
                    {row.cells.map((cell) => (
                      <td key={cell.id}>{renderInline(cell.text, onSelectSlug, cell.id)}</td>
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
