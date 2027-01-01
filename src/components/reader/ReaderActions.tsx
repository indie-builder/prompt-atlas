import { ArrowUpRight, ChevronDown, ImageDown } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { buildAiLaunchLinks } from "../../lib/aiLauncher";
import { copyText } from "../../lib/clipboard";
import type { UiLang } from "../../lib/labels";
import type { PromptLanguage } from "../../types/prompt";
import { CopyMorphButton } from "../CopyMorphButton";

interface ReaderActionsProps {
  slug: string;
  blockKey: string;
  uiLang: UiLang;
  resolvedPayload: string;
  destinationLang: PromptLanguage | null;
  showDestinationBadge: boolean;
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
  resolvedPayload,
  destinationLang,
  showDestinationBadge,
  hasAnyFilledValue,
  primaryIdleLabel,
  primaryCopiedLabel,
  exportingPng,
  onCopyShareLink,
  onCopyParameterizedLink,
  onExportPng,
  onCopyPrimary,
}: ReaderActionsProps) {
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const aiMenuWrapRef = useRef<HTMLDivElement | null>(null);

  const aiLinks = useMemo(() => buildAiLaunchLinks(resolvedPayload), [resolvedPayload]);

  useEffect(() => {
    if (!aiMenuOpen) return;
    function handlePointerDown(event: PointerEvent) {
      const wrap = aiMenuWrapRef.current;
      if (wrap && event.target instanceof Node && !wrap.contains(event.target)) {
        setAiMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setAiMenuOpen(false);
      }
    }
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [aiMenuOpen]);

  return (
    <div className="reader-action-bar">
      <div className="reader-action-group">
        <CopyMorphButton
          key={`${slug}-${uiLang}-share`}
          variant="secondary"
          icon="link"
          idleLabel={uiLang === "en" ? "Share Link" : "分享链接"}
          copiedLabel={uiLang === "en" ? "Link Copied" : "链接已复制"}
          ariaLabel={uiLang === "en" ? "Copy share link" : "复制分享链接"}
          onAction={onCopyShareLink}
        />

        {hasAnyFilledValue && (
          <CopyMorphButton
            key={`${slug}-${uiLang}-param-share`}
            variant="secondary"
            icon="link"
            idleLabel={uiLang === "en" ? "Share w/ values" : "含参数分享"}
            copiedLabel={uiLang === "en" ? "Copied" : "已复制"}
            ariaLabel={
              uiLang === "en" ? "Copy parameterized share link" : "复制含已填参数的分享链接"
            }
            onAction={onCopyParameterizedLink}
          />
        )}

        <button
          type="button"
          className="btn-secondary reader-export-btn"
          disabled={exportingPng}
          title={uiLang === "en" ? "Save specimen PNG" : "保存提示词标本图片"}
          aria-label={uiLang === "en" ? "Save specimen PNG" : "保存提示词标本图片"}
          onClick={() => {
            void onExportPng();
          }}
        >
          <ImageDown size={15} strokeWidth={1.9} aria-hidden="true" />
          <span>PNG</span>
        </button>
      </div>

      <div className="reader-action-group reader-action-group-end">
        <div ref={aiMenuWrapRef} className="ai-launch-wrap">
          <button
            type="button"
            className="btn-secondary ai-launch-trigger"
            aria-haspopup="menu"
            aria-expanded={aiMenuOpen}
            onClick={() => setAiMenuOpen((prev) => !prev)}
          >
            <span>{uiLang === "en" ? "Open in AI" : "在 AI 中打开"}</span>
            <ChevronDown
              size={14}
              strokeWidth={1.9}
              className={
                aiMenuOpen ? "ai-launch-chevron ai-launch-chevron-open" : "ai-launch-chevron"
              }
              aria-hidden="true"
            />
          </button>

          {aiMenuOpen && (
            <div
              role="menu"
              className="ai-launch-menu"
              aria-label={uiLang === "en" ? "Open prompt in AI" : "选择 AI 平台打开"}
            >
              <div className="ai-launch-menu-header">
                <span>{uiLang === "en" ? "Launch with prompt" : "带入提示词打开"}</span>
                {showDestinationBadge && destinationLang && (
                  <span className="ai-launch-lang-badge">
                    {destinationLang === "en" ? "EN" : "中文"}
                  </span>
                )}
              </div>
              {aiLinks.map((link) => (
                <a
                  key={link.id}
                  role="menuitem"
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ai-launch-item"
                  onClick={() => {
                    void copyText(resolvedPayload);
                    if (!link.withinBudget) {
                      toast.success(
                        uiLang === "en"
                          ? "Long prompt copied in full — paste with ⌘V"
                          : "提示词较长，已复制全文，打开后直接 ⌘V 粘贴",
                        { id: "ai-launch-copy" },
                      );
                    }
                    setAiMenuOpen(false);
                  }}
                >
                  <span className="ai-launch-item-copy">
                    <span className="ai-launch-item-name">{link.label}</span>
                    {!link.withinBudget && (
                      <span className="ai-launch-item-note">
                        {uiLang === "en"
                          ? "Copies full text · Paste on open"
                          : "全文已复制 · 打开后粘贴"}
                      </span>
                    )}
                  </span>
                  <ArrowUpRight size={14} strokeWidth={1.9} aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </div>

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
