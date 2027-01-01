import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  layoutMode: "rail" | "grid";
  onOpen: (slug: string, triggerEl: HTMLElement | null) => void;
}

export function PromptCard({
  item,
  index,
  animateInitial,
  uiLang,
  layoutMode,
  onOpen,
}: PromptCardProps) {
  const [overrideLang, setOverrideLang] = useState<PromptLanguage | null>(null);
  const [headerHoverPeek, setHeaderHoverPeek] = useState(false);
  const [previewHoverPeek, setPreviewHoverPeek] = useState(false);
  const headerTimerRef = useRef<number | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const openTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setOverrideLang(null);
    setHeaderHoverPeek(false);
    setPreviewHoverPeek(false);
  }, [uiLang]);

  useEffect(() => {
    return () => {
      if (headerTimerRef.current !== null) window.clearTimeout(headerTimerRef.current);
      if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current);
    };
  }, []);

  const effectiveLang: PromptLanguage = overrideLang ?? uiLang;
  const counterpartLang: PromptLanguage = effectiveLang === "zh" ? "en" : "zh";
  const originLang = getOriginLanguage(item);

  const displayTitle = getItemTitle(item, effectiveLang);
  const displayDescription = getItemDescription(item, effectiveLang);
  const counterpartTitle = getItemTitle(item, counterpartLang);
  const counterpartDescription = getItemDescription(item, counterpartLang);

  const activeBlock =
    item.promptBlocks.find((block) => block.language === effectiveLang) ??
    item.promptBlocks[0] ??
    null;
  const counterpartBlock =
    item.promptBlocks.find((block) => block.language === counterpartLang) ?? null;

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

  function scheduleHeaderPeek(next: boolean, delayMs: number) {
    if (headerTimerRef.current !== null) {
      window.clearTimeout(headerTimerRef.current);
      headerTimerRef.current = null;
    }
    if (delayMs === 0) {
      setHeaderHoverPeek(next);
      return;
    }
    headerTimerRef.current = window.setTimeout(() => {
      setHeaderHoverPeek(next);
      headerTimerRef.current = null;
    }, delayMs);
  }

  function schedulePreviewPeek(next: boolean, delayMs: number) {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (delayMs === 0) {
      setPreviewHoverPeek(next);
      return;
    }
    previewTimerRef.current = window.setTimeout(() => {
      setPreviewHoverPeek(next);
      previewTimerRef.current = null;
    }, delayMs);
  }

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

  const baseGuideExcerpt =
    effectiveLang === "en" ? item.descriptionEn : getProseExcerpt(item.bodyMarkdown);
  const counterpartGuideExcerpt =
    counterpartLang === "en" ? item.descriptionEn : getProseExcerpt(item.bodyMarkdown);

  const cardClass = [
    "prompt-card",
    layoutMode === "rail" ? "prompt-card-rail" : "prompt-card-grid",
    animateInitial ? "prompt-card-enter" : "",
  ]
    .filter((name) => name.length > 0)
    .join(" ");

  return (
    <article
      className={cardClass}
      data-stagger={animateInitial ? String(staggerBucket) : undefined}
      data-card-lang={effectiveLang}
      onClick={() => onOpen(item.slug, openTriggerRef.current)}
    >
      <div className="entry-meta-row">
        <div className="entry-meta-left">
          <span className="tabular-nums">{primaryMeta}</span>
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
        </div>

        <button
          type="button"
          className="card-lang-toggle"
          aria-label={inlineToggleAria}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") scheduleHeaderPeek(true, 0);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") scheduleHeaderPeek(false, 0);
          }}
          onClick={(event) => {
            event.stopPropagation();
            scheduleHeaderPeek(false, 0);
            schedulePreviewPeek(false, 0);
            setOverrideLang(effectiveLang === "zh" ? "en" : "zh");
          }}
        >
          {inlineToggleLabel}
        </button>
      </div>

      <div className="timeline-rule" aria-hidden="true">
        <span className="timeline-dot" />
      </div>

      <div className="entry-content">
        <div
          className="card-header-stage"
          data-hover-peek={headerHoverPeek ? "true" : "false"}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") scheduleHeaderPeek(true, 120);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") scheduleHeaderPeek(false, 0);
          }}
        >
          <div className="card-header-base">
            <div className="card-title-row">
              <h2 className="card-title-heading">
                <button
                  ref={openTriggerRef}
                  type="button"
                  className="card-open-trigger"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(item.slug, event.currentTarget);
                  }}
                >
                  {displayTitle}
                </button>
              </h2>
              <ArrowRight
                size={18}
                strokeWidth={1.6}
                className="entry-arrow"
                aria-hidden="true"
              />
            </div>
            <p className="card-description">{displayDescription}</p>
          </div>

          <div className="card-header-overlay" aria-hidden={!headerHoverPeek}>
            <div className="card-title-row">
              <div className="card-title-heading card-overlay-title">
                {counterpartTitle}
              </div>
              <ArrowRight
                size={18}
                strokeWidth={1.6}
                className="entry-arrow"
                aria-hidden="true"
              />
            </div>
            <p className="card-description">{counterpartDescription}</p>
          </div>
        </div>

        <div
          className="card-preview"
          data-hover-peek={previewHoverPeek ? "true" : "false"}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") schedulePreviewPeek(true, 120);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") schedulePreviewPeek(false, 0);
          }}
        >
          <div className="plate-top-bar">
            <span className="plate-lang-tag">
              {bilingual
                ? originLang === "zh"
                  ? "中文 / EN"
                  : "EN / 中文"
                : effectiveLang === "en"
                  ? "Guide"
                  : "参考指南"}
            </span>
            <div className="plate-top-actions">
              {(counterpartBlock || !activeBlock) && (
                <span
                  className="preview-hover-cue"
                  data-active={previewHoverPeek ? "true" : "false"}
                  aria-hidden="true"
                >
                  {counterpartLang === "en" ? "EN" : "中"}
                </span>
              )}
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
          </div>

          <div className="plate-body">
            <div className="card-preview-base">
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
                <p className="card-preview-prose">{baseGuideExcerpt}</p>
              )}
            </div>

            {(counterpartBlock || !activeBlock) && (
              <div className="card-preview-overlay" aria-hidden={!previewHoverPeek}>
                {counterpartBlock ? (
                  <pre className="card-preview-mono">
                    {splitTemplateSegments(counterpartBlock.content, {}).map(
                      (segment, segIndex) =>
                        segment.kind === "variable" ? (
                          <mark
                            key={`${counterpartBlock.id}-peek-${segIndex}`}
                            className="var-token var-token-empty"
                          >
                            {segment.value}
                          </mark>
                        ) : (
                          <span key={`${counterpartBlock.id}-peek-${segIndex}`}>
                            {segment.value}
                          </span>
                        ),
                    )}
                  </pre>
                ) : (
                  <p className="card-preview-prose">{counterpartGuideExcerpt}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
