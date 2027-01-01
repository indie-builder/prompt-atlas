import { useState } from "react";

interface AuthorAvatarProps {
  src: string | null;
  name: string;
  handle: string;
  size: number;
  className?: string;
  eager?: boolean;
}

const GRAPHEME_SEGMENTER =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

const LETTER_OR_NUMBER_RE = /\p{L}|\p{N}/u;

export function getInitialChar(name: string, handle: string): string {
  const candidates = [name.trim(), handle.trim().replace(/^@/, "")];
  for (const candidate of candidates) {
    if (candidate.length === 0) continue;
    const graphemes = GRAPHEME_SEGMENTER
      ? Array.from(GRAPHEME_SEGMENTER.segment(candidate), (part) => part.segment)
      : Array.from(candidate);
    const alnum = graphemes.find((grapheme) => LETTER_OR_NUMBER_RE.test(grapheme));
    if (alnum) return alnum.toLocaleUpperCase();
    const first = graphemes[0];
    if (first) return first;
  }
  return "?";
}

export function AuthorAvatar({
  src,
  name,
  handle,
  size,
  className,
  eager = false,
}: AuthorAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && src.length > 0 && failedSrc !== src;
  const mergedClass = className ? `author-avatar ${className}` : "author-avatar";
  const fontSize = Math.max(9, Math.round(size * 0.46));

  return (
    <span
      className={mergedClass}
      style={{ width: `${size}px`, height: `${size}px` }}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="author-avatar-img"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span className="author-avatar-fallback" style={{ fontSize: `${fontSize}px` }}>
          {getInitialChar(name, handle)}
        </span>
      )}
    </span>
  );
}
