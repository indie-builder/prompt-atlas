import { ArrowRight, Bookmark, Heart } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { copyText } from "../lib/clipboard";
import { formatCopyToastMessage } from "../lib/easterEggs";
import {
  buildBilingualPairs,
  formatCompactCount,
  formatPopularityTitle,
  formatPublishDate,
  formatPublishDateTitle,
  getItemDescription,
  getItemTitle,
  getOriginLanguage,
  getPrimaryItemMeta,
  getPrimaryMomentKey,
  getPrimaryPopularity,
  getProseExcerpt,
  hasBilingualBlocks,
  type SortOrder,
  splitTemplateSegments,
  type UiLang,
} from "../lib/labels";
import type { PromptItem, PromptLanguage } from "../types/prompt";
import { AuthorAvatar } from "./AuthorAvatar";
import { CopyMorphButton } from "./CopyMorphButton";
import { PromptText } from "./PromptText";

interface PromptCardProps {
  item: PromptItem;
  index: number;
  animateInitial: boolean;
  uiLang: UiLang;
  activeSort: SortOrder;
  isSaved: boolean;
  onToggleBookmark: (slug: string) => void;
  onSelectAuthor: (handle: string) => void;
  onOpen: (slug: string, triggerEl: HTMLElement | null) => void;
  onPreload: () => void;
}

const EMPTY_VARIABLES: Readonly<Record<string, string>> = {};

export const PromptCard = memo(function PromptCard({
  item,
  index,
  animateInitial,
  uiLang,
  activeSort,
  isSaved,
  onToggleBookmark,
  onSelectAuthor,
  onOpen,
  onPreload,
}: PromptCardProps) {
  const [overrideLang, setOverrideLang] = useState<PromptLanguage | null>(null);
  const [headerHoverPeek, setHeaderHoverPeek] = useState(false);
  const [previewHoverPeek, setPreviewHoverPeek] = useState(false);
  const [prevUiLang, setPrevUiLang] = useState(uiLang);
  const headerTimerRef = useRef<number | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const openTriggerRef = useRef<HTMLButtonElement | null>(null);

  if (prevUiLang !== uiLang) {
    setPrevUiLang(uiLang);
    setOverrideLang(null);
    setHeaderHoverPeek(false);
    setPreviewHoverPeek(false);
  }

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

  const activeBlock = useMemo(
    () =>
      item.promptBlocks.find((block) => block.language === effectiveLang) ??
      item.promptBlocks[0] ??
      null,
    [item.promptBlocks, effectiveLang],
  );
  const counterpartBlock = useMemo(
    () => item.promptBlocks.find((block) => block.language === counterpartLang) ?? null,
    [item.promptBlocks, counterpartLang],
  );

  const activeSegments = useMemo(
    () => (activeBlock ? splitTemplateSegments(activeBlock.content, EMPTY_VARIABLES) : []),
    [activeBlock],
  );
  const counterpartSegments = useMemo(
    () =>
      counterpartBlock ? splitTemplateSegments(counterpartBlock.content, EMPTY_VARIABLES) : [],
    [counterpartBlock],
  );
  const variantPairCount = useMemo(
    () => buildBilingualPairs(item.promptBlocks).length,
    [item.promptBlocks],
  );
  const proseExcerpt = useMemo(() => getProseExcerpt(item.bodyMarkdown), [item.bodyMarkdown]);

  const bilingual = hasBilingualBlocks(item.promptBlocks);
  const variableCount = item.variables.length;
  const primarySource = item.sources[0];
  const primaryMeta = getPrimaryItemMeta(item, effectiveLang);
  const momentKey = getPrimaryMomentKey(item);
  const publishDate = formatPublishDate(item.publishedAt);
  const publishDateTitle = formatPublishDateTitle(item.publishedAt, effectiveLang);
  const popularity = useMemo(() => getPrimaryPopularity(item), [item]);
  const popularityTitle = popularity
    ? formatPopularityTitle(popularity.likes, popularity.bookmarks, effectiveLang)
    : "";
  const staggerBucket = Math.min(index, 5);

  const inlineToggleLabel =
    effectiveLang === "zh" ? (originLang === "en" ? "显示原文" : "English") : "查看中文";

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
      const baseMessage =
        uiLang === "en"
          ? activeBlock.language === "en"
            ? "English prompt copied"
            : "Chinese prompt copied"
          : activeBlock.language === "en"
            ? "已复制 English 原文"
            : "已复制中文提示词";
      toast.success(formatCopyToastMessage(item.slug, baseMessage, uiLang), {
        id: "copy-prompt",
      });
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
      });
    }
    return ok;
  }

  const baseGuideExcerpt = effectiveLang === "en" ? item.descriptionEn : proseExcerpt;
  const counterpartGuideExcerpt = counterpartLang === "en" ? item.descriptionEn : proseExcerpt;

  return (
    <article
      className={animateInitial ? "prompt-card prompt-card-enter" : "prompt-card"}
      data-stagger={animateInitial ? String(staggerBucket) : undefined}
      data-card-lang={effectiveLang}
      data-card-slug={item.slug}
      onPointerEnter={onPreload}
      onFocus={onPreload}
      onClick={() => onOpen(item.slug, openTriggerRef.current)}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onOpen(item.slug, openTriggerRef.current);
        }
      }}
    >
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
            <ArrowRight size={17} strokeWidth={1.6} className="entry-arrow" aria-hidden="true" />
          </div>
          <p className="card-description">{displayDescription}</p>
        </div>

        <div className="card-header-overlay" aria-hidden={!headerHoverPeek}>
          <div className="card-title-row">
            <div className="card-title-heading card-overlay-title">{counterpartTitle}</div>
            <ArrowRight size={17} strokeWidth={1.6} className="entry-arrow" aria-hidden="true" />
          </div>
          <p className="card-description">{counterpartDescription}</p>
        </div>
      </div>

      <div className="card-preview" data-hover-peek={previewHoverPeek ? "true" : "false"}>
        <div className="plate-top-bar">
          <div className="plate-top-meta">
            <span className="plate-lang-tag">
              {bilingual
                ? originLang === "zh"
                  ? "中文 / EN"
                  : "EN / 中文"
                : effectiveLang === "en"
                  ? "Guide"
                  : "参考指南"}
            </span>
            {variantPairCount > 1 && (
              <span className="plate-meta-detail tabular-nums">
                {effectiveLang === "en"
                  ? `${variantPairCount} variants`
                  : `${variantPairCount} 组模板`}
              </span>
            )}
            {variableCount > 0 && (
              <span className="plate-meta-detail tabular-nums">
                {effectiveLang === "en"
                  ? `${variableCount} ${variableCount === 1 ? "var" : "vars"}`
                  : `${variableCount} 个变量`}
              </span>
            )}
          </div>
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
            <button
              type="button"
              className="card-bookmark-btn"
              aria-pressed={isSaved}
              data-saved={isSaved ? "true" : "false"}
              aria-label={
                uiLang === "en"
                  ? isSaved
                    ? `Remove ${displayTitle} from saved`
                    : `Save ${displayTitle}`
                  : isSaved
                    ? `取消收藏「${displayTitle}」`
                    : `收藏「${displayTitle}」`
              }
              onClick={(event) => {
                event.stopPropagation();
                onToggleBookmark(item.slug);
              }}
            >
              <Bookmark
                size={15}
                strokeWidth={1.9}
                fill={isSaved ? "currentColor" : "none"}
                aria-hidden="true"
              />
            </button>
            {activeBlock && (
              <CopyMorphButton
                variant="icon"
                icon="copy"
                idleLabel={uiLang === "en" ? "Copy" : "复制"}
                copiedLabel={uiLang === "en" ? "Copied" : "已复制"}
                ariaLabel={uiLang === "en" ? `Copy ${displayTitle}` : `复制「${displayTitle}」`}
                onAction={handleQuickCopy}
              />
            )}
          </div>
        </div>

        <div
          className="plate-body"
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") schedulePreviewPeek(true, 120);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") schedulePreviewPeek(false, 0);
          }}
        >
          <div className="card-preview-base">
            {activeBlock ? (
              <pre className="card-preview-mono">
                <PromptText blockId={activeBlock.id} segments={activeSegments} />
              </pre>
            ) : (
              <p className="card-preview-prose">{baseGuideExcerpt}</p>
            )}
          </div>

          {(counterpartBlock || !activeBlock) && (
            <div className="card-preview-overlay" aria-hidden={!previewHoverPeek}>
              {counterpartBlock ? (
                <pre className="card-preview-mono">
                  <PromptText blockId={counterpartBlock.id} segments={counterpartSegments} />
                </pre>
              ) : (
                <p className="card-preview-prose">{counterpartGuideExcerpt}</p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="card-footer">
        <div className="card-footer-meta">
          {primarySource && (
            <button
              type="button"
              className="card-author-chip"
              title={
                effectiveLang === "en"
                  ? `${primarySource.authorName} — Filter by @${primarySource.authorHandle}`
                  : `${primarySource.authorName} — 筛选 @${primarySource.authorHandle} 的提示词`
              }
              aria-label={
                effectiveLang === "en"
                  ? `Filter prompts by ${primarySource.authorName} (@${primarySource.authorHandle})`
                  : `筛选 ${primarySource.authorName}（@${primarySource.authorHandle}）的提示词`
              }
              onClick={(event) => {
                event.stopPropagation();
                onSelectAuthor(primarySource.authorHandle);
              }}
            >
              <AuthorAvatar
                src={primarySource.authorAvatar}
                name={primarySource.authorName}
                handle={primarySource.authorHandle}
                size={18}
              />
              <span className="card-author-handle">@{primarySource.authorHandle}</span>
            </button>
          )}
          <span className="card-meta-moment tabular-nums">
            <span className="moment-dot" data-moment={momentKey} aria-hidden="true" />
            {primaryMeta}
          </span>
          {popularity && (
            <span
              className="card-heat-stats tabular-nums"
              data-hot={popularity.isHot ? "true" : "false"}
              data-sort-emphasis={
                activeSort === "likes" || activeSort === "bookmarks" || activeSort === "popular"
                  ? activeSort
                  : "none"
              }
              title={popularityTitle}
            >
              <span className="sr-only">{popularityTitle}</span>
              {popularity.likes > 0 && (
                <span className="heat-metric" data-metric="likes" aria-hidden="true">
                  <Heart size={12} strokeWidth={1.9} className="heat-icon" />
                  <span>{formatCompactCount(popularity.likes)}</span>
                </span>
              )}
              {popularity.bookmarks > 0 && (
                <span className="heat-metric" data-metric="bookmarks" aria-hidden="true">
                  <Bookmark size={12} strokeWidth={1.9} className="heat-icon" />
                  <span>{formatCompactCount(popularity.bookmarks)}</span>
                </span>
              )}
            </span>
          )}
          {publishDate && (
            <time
              className="card-meta-date tabular-nums"
              dateTime={item.publishedAt}
              title={publishDateTitle}
            >
              {publishDate}
            </time>
          )}
        </div>

        <button
          type="button"
          className="card-lang-toggle"
          aria-label={inlineToggleAria}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") {
              scheduleHeaderPeek(true, 0);
              schedulePreviewPeek(true, 0);
            }
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") {
              scheduleHeaderPeek(false, 0);
              schedulePreviewPeek(false, 0);
            }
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
    </article>
  );
});
