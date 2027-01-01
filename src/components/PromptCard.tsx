import { useEffect, useState } from "react";
import { toast } from "sonner";
import { copyText } from "../lib/clipboard";
import {
  getItemDescription,
  getItemTitle,
  getOriginLanguage,
  getPrimaryItemMeta,
  getProseExcerpt,
  hasBilingualBlocks,
  splitTemplateSegments,
  type UiLang,
} from "../lib/labels";
import type { PromptItem, PromptLanguage } from "../types/prompt";
import { CopyMorphButton } from "./CopyMorphButton";

interface PromptCardProps {
  item: PromptItem;
  index: number;
  animateInitial: boolean;
  uiLang: UiLang;
  onOpen: (slug: string, triggerEl: HTMLElement | null) => void;
}

export function PromptCard({
  item,
  index,
  animateInitial,
  uiLang,
  onOpen,
}: PromptCardProps) {
  const [overrideLang, setOverrideLang] = useState<PromptLanguage | null>(null);

  useEffect(() => {
    setOverrideLang(null);
  }, [uiLang]);

  const effectiveLang: PromptLanguage = overrideLang ?? uiLang;
  const originLang = getOriginLanguage(item);
  const displayTitle = getItemTitle(item, effectiveLang);
  const displayDescription = getItemDescription(item, effectiveLang);
  const activeBlock =
    item.promptBlocks.find((block) => block.language === effectiveLang) ??
    item.promptBlocks[0] ??
    null;

  const bilingual = hasBilingualBlocks(item.promptBlocks);
  const variableCount = item.variables.length;
  const primarySource = item.sources[0];
  const primaryMeta = getPrimaryItemMeta(item, effectiveLang);
  const staggerBucket = Math.min(index, 5);

  const inlineToggleLabel =
    effectiveLang === "zh"
      ? originLang === "en"
        ? "显示原文"
        : "English"
      : "查看中文";

  const inlineToggleAria =
    effectiveLang === "zh"
      ? originLang === "en"
        ? `显示「${item.title}」英文原文`
        : `切换「${item.title}」为英文`
      : `查看「${item.title}」中文`;

  async function handleQuickCopy(): Promise<boolean> {
    if (!activeBlock) return false;
    const ok = await copyText(activeBlock.content);
    if (ok) {
      const message =
        uiLang === "en"
          ? activeBlock.language === "en"
            ? "English prompt copied"
            : "Chinese prompt copied"
          : activeBlock.language === "en"
            ? "已复制 English 原文"
            : "已复制中文提示词";
      toast.success(message, { id: "copy-prompt" });
    } else {
      toast.error(
        uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板",
        { id: "copy-error" },
      );
    }
    return ok;
  }

  return (
    <article
      className={animateInitial ? "prompt-card prompt-card-enter" : "prompt-card"}
      data-stagger={animateInitial ? String(staggerBucket) : undefined}
      data-card-lang={effectiveLang}
    >
      <div className="card-top">
        <h3 className="card-title-heading">
          <button
            type="button"
            className="card-open-trigger"
            onClick={(event) => onOpen(item.slug, event.currentTarget)}
          >
            {displayTitle}
          </button>
        </h3>
        {activeBlock && (
          <CopyMorphButton
            variant="icon"
            icon="copy"
            idleLabel={uiLang === "en" ? "Copy" : "复制"}
            copiedLabel={uiLang === "en" ? "Copied" : "已复制"}
            ariaLabel={
              uiLang === "en" ? `Copy ${displayTitle}` : `复制「${displayTitle}」`
            }
            onAction={handleQuickCopy}
          />
        )}
      </div>

      <p className="card-description">{displayDescription}</p>

      <div className="card-preview">
        {activeBlock ? (
          <pre className="card-preview-mono">
            {splitTemplateSegments(activeBlock.content, {}).map((segment, segIndex) =>
              segment.kind === "variable" ? (
                <mark
                  key={`${activeBlock.id}-seg-${segIndex}`}
                  className="var-token var-token-empty"
                >
                  {segment.value}
                </mark>
              ) : (
                <span key={`${activeBlock.id}-seg-${segIndex}`}>{segment.value}</span>
              ),
            )}
          </pre>
        ) : (
          <p className="card-preview-prose">
            {effectiveLang === "en"
              ? item.descriptionEn
              : getProseExcerpt(item.bodyMarkdown)}
          </p>
        )}
      </div>

      <div className="card-footer">
        <span>{primaryMeta}</span>
        {bilingual && <span>{originLang === "zh" ? "中文 / EN" : "EN / 中文"}</span>}
        {variableCount > 0 && (
          <span className="tabular-nums">
            {effectiveLang === "en"
              ? `${variableCount} ${variableCount === 1 ? "var" : "vars"}`
              : `${variableCount} 个变量`}
          </span>
        )}
        {primarySource && (
          <span className="card-meta-mono">@{primarySource.authorHandle}</span>
        )}
        <button
          type="button"
          className="card-lang-toggle"
          aria-label={inlineToggleAria}
          onClick={(event) => {
            event.stopPropagation();
            setOverrideLang(effectiveLang === "zh" ? "en" : "zh");
          }}
        >
          {inlineToggleLabel}
        </button>
      </div>
    </article>
  );
}
