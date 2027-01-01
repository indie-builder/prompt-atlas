import { useState } from "react";

interface AuthorAvatarProps {
  src: string | null;
  name: string;
  handle: string;
  size: number;
  className?: string;
  eager?: boolean;
}

function getInitialChar(name: string, handle: string): string {
  const candidate = (name.trim() || handle.trim()).replace(/^@/, "");
  const match = candidate.match(/[A-Za-z0-9\u4e00-\u9fff]/);
  return (match?.[0] ?? candidate.charAt(0) ?? "?").toUpperCase();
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
