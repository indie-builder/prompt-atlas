import type { TemplateSegment } from "../lib/labels";

interface PromptTextProps {
  blockId: string;
  segments: readonly TemplateSegment[];
}

export function PromptText({ blockId, segments }: PromptTextProps) {
  return (
    <>
      {segments.map((segment) => {
        const key = `${blockId}-${segment.id}`;
        if (segment.kind === "variable") {
          return (
            <mark
              key={key}
              className={
                segment.filled ? "var-token var-token-filled" : "var-token var-token-empty"
              }
            >
              {segment.value}
            </mark>
          );
        }
        if (segment.kind === "tag") {
          return (
            <span key={key} className="syn-tag">
              {segment.value}
            </span>
          );
        }
        if (segment.kind === "heading") {
          return (
            <span key={key} className="syn-heading">
              {segment.value}
            </span>
          );
        }
        if (segment.kind === "command") {
          return (
            <span key={key} className="syn-cmd">
              {segment.value}
            </span>
          );
        }
        return <span key={key}>{segment.value}</span>;
      })}
    </>
  );
}
