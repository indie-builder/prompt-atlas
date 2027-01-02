import { ImageDown } from "lucide-react";
import type { UiLang } from "../../lib/labels";
import { CopyMorphButton } from "../CopyMorphButton";

interface ReaderActionsProps {
  slug: string;
  blockKey: string;
  uiLang: UiLang;
  hasActiveVariables: boolean;
  hasAnyFilledValue: boolean;
  primaryIdleLabel: string;
  primaryCopiedLabel: string;
  exportingPng: boolean;
  onCopyShareLink: () => Promise<boolean>;
  onCopyParameterizedLink: () => Promise<boolean>;
  onExportPng: () => Promise<void>;
  onCopyPrimary: () => Promise<boolean>;
}

export function ReaderActions({
  slug,
  blockKey,
  uiLang,
  hasActiveVariables,
  hasAnyFilledValue,
  primaryIdleLabel,
  primaryCopiedLabel,
  exportingPng,
  onCopyShareLink,
  onCopyParameterizedLink,
  onExportPng,
  onCopyPrimary,
}: ReaderActionsProps) {
  return (
    <div className="reader-action-bar" data-vaul-no-drag="">
      <div className="reader-action-group">
        <CopyMorphButton
          key={`${slug}-${uiLang}-share`}
          variant="secondary"
          icon="link"
          idleLabel={uiLang === "en" ? "Share" : "分享链接"}
          copiedLabel={uiLang === "en" ? "Copied" : "链接已复制"}
          ariaLabel={uiLang === "en" ? "Copy share link" : "复制分享链接"}
          onAction={onCopyShareLink}
        />

        {hasActiveVariables && (
          <CopyMorphButton
            key={`${slug}-${blockKey}-${uiLang}-param-share`}
            variant="secondary"
            icon="link"
            disabled={!hasAnyFilledValue}
            idleLabel={uiLang === "en" ? "With values" : "含参数分享"}
            copiedLabel={uiLang === "en" ? "Copied" : "已复制"}
            ariaLabel={uiLang === "en" ? "Share link — With values" : "含参数分享当前提示词链接"}
            onAction={onCopyParameterizedLink}
          />
        )}

        <button
          type="button"
          className="btn-secondary reader-export-btn"
          disabled={exportingPng}
          title={uiLang === "en" ? "Save specimen PNG" : "保存提示词标本 PNG 图片"}
          aria-label={uiLang === "en" ? "Save specimen PNG" : "保存提示词标本 PNG 图片"}
          onClick={() => {
            void onExportPng();
          }}
        >
          <ImageDown size={15} strokeWidth={1.9} aria-hidden="true" />
          <span>PNG</span>
        </button>
      </div>

      <div className="reader-action-group reader-action-group-end">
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
    </div>
  );
}
