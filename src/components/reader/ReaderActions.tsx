import type { UiLang } from "../../lib/labels";
import { CopyMorphButton } from "../CopyMorphButton";

interface ReaderActionsProps {
  slug: string;
  blockKey: string;
  uiLang: UiLang;
  primaryIdleLabel: string;
  primaryCopiedLabel: string;
  onCopyShareLink: () => Promise<boolean>;
  onCopyPrimary: () => Promise<boolean>;
}

export function ReaderActions({
  slug,
  blockKey,
  uiLang,
  primaryIdleLabel,
  primaryCopiedLabel,
  onCopyShareLink,
  onCopyPrimary,
}: ReaderActionsProps) {
  return (
    <div className="reader-action-bar">
      <CopyMorphButton
        key={`${slug}-${uiLang}-share`}
        variant="secondary"
        icon="link"
        idleLabel={uiLang === "en" ? "Share Link" : "分享链接"}
        copiedLabel={uiLang === "en" ? "Link Copied" : "链接已复制"}
        ariaLabel={uiLang === "en" ? "Copy share link" : "复制分享链接"}
        onAction={onCopyShareLink}
      />
      <CopyMorphButton
        key={`${slug}-${blockKey}-${uiLang}-copy`}
        variant="primary"
        icon="copy"
        idleLabel={primaryIdleLabel}
        copiedLabel={primaryCopiedLabel}
        ariaLabel={primaryIdleLabel}
        onAction={onCopyPrimary}
      />
    </div>
  );
}
