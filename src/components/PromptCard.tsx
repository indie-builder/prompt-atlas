import { ArrowRight, Bookmark, Heart } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { copyText } from "../lib/clipboard";
import { getCopyComboEasterEgg } from "../lib/easterEggs";
import {
  formatCompactCount,
  formatPopularityTitle,
  formatPublishDate,
  formatPublishDateTitle,
  getGuidePreviewExcerpt,
  getItemDescription,
  getItemTitle,
  getOriginLanguage,
  getPrimaryItemMeta,
  getPrimaryPopularity,
  hasBilingualBlocks,
  type SortOrder,
  splitTemplateSegments,
  type UiLang,
} from "../lib/labels";
import { playCopy } from "../lib/sound";
import type { PromptIndexItem, PromptLanguage } from "../types/prompt";
import { AuthorAvatar } from "./AuthorAvatar";
import { CopyMorphButton } from "./CopyMorphButton";
import { PromptText } from "./PromptText";

interface PromptCardProps {
  item: PromptIndexItem;
  index: number;
  animateInitial: boolean;
  uiLang: UiLang;
  activeSort: SortOrder;
  hideMomentMeta: boolean;
  isSaved: boolean;
  isHearted: boolean;
  onToggleBookmark: (slug: string) => void;
  onToggleHeart: (slug: string) => void;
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
  hideMomentMeta,
  isSaved,
  isHearted,
  onToggleBookmark,
  onToggleHeart,
  onSelectAuthor,
  onOpen,
  onPreload,
}: PromptCardProps) {
  const [overrideLang, setOverrideLang] = useState<PromptLanguage | null>(null);
  const [headerHoverPeek, setHeaderHoverPeek] = useState(false);
  const [previewHoverPeek, setPreviewHoverPeek] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [bookmarkPop, setBookmarkPop] = useState(false);
  const [prevUiLang, setPrevUiLang] = useState(uiLang);
  const headerTimerRef = useRef<number | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const bookmarkPopTimerRef = useRef<number | null>(null);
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
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
      if (bookmarkPopTimerRef.current !== null) window.clearTimeout(bookmarkPopTimerRef.current);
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
  const variantPairCount = item.variantPairCount;

  const bilingual = hasBilingualBlocks(item.promptBlocks);
  const variableCount = item.variables.length;
  const primarySource = item.sources[0];
  const primaryMetaZh = getPrimaryItemMeta(item, "zh");
  const primaryMetaEn = getPrimaryItemMeta(item, "en");
  const publishDate = formatPublishDate(item.publishedAt);
  const publishDateTitle = formatPublishDateTitle(item.publishedAt, effectiveLang);
  const popularity = useMemo(() => getPrimaryPopularity(item), [item]);
  const displayLikes = (popularity?.likes ?? 0) + (isHearted ? 1 : 0);
  const popularityTitle = popularity
    ? formatPopularityTitle(displayLikes, popularity.bookmarks, effectiveLang)
    : "";
  const shouldEnter = animateInitial && index < 6;

  const zhToggleLabel = originLang === "en" ? "显示原文" : "English";
  const enToggleLabel = "查看中文";

  const inlineToggleAria =
    effectiveLang === "zh"
      ? originLang === "en"
        ? `${zhToggleLabel}，切换「${item.title}」为英文原文`
        : `${zhToggleLabel}，切换「${item.title}」为英文`
      : `${enToggleLabel}，切换「${item.title}」为中文`;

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
      playCopy();
      const combo = getCopyComboEasterEgg(item.slug, uiLang);
      if (combo) {
        toast.success(combo, { id: "copy-prompt" });
      }
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
        duration: 4000,
      });
    }
    return ok;
  }

  function handleHeartClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (burstTimerRef.current !== null) {
      window.clearTimeout(burstTimerRef.current);
      burstTimerRef.current = null;
    }
    if (!isHearted) {
      setBurstKey((prev) => prev + 1);
      burstTimerRef.current = window.setTimeout(() => {
        setBurstKey(0);
        burstTimerRef.current = null;
      }, 420);
    } else {
      setBurstKey(0);
    }
    onToggleHeart(item.slug);
  }

  function handleBookmarkClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (bookmarkPopTimerRef.current !== null) {
      window.clearTimeout(bookmarkPopTimerRef.current);
      bookmarkPopTimerRef.current = null;
    }
    if (!isSaved) {
      setBookmarkPop(true);
      bookmarkPopTimerRef.current = window.setTimeout(() => {
        setBookmarkPop(false);
        bookmarkPopTimerRef.current = null;
      }, 220);
    } else {
      setBookmarkPop(false);
    }
    onToggleBookmark(item.slug);
  }

  const baseGuideExcerpt = getGuidePreviewExcerpt(item, effectiveLang);
  const counterpartGuideExcerpt = getGuidePreviewExcerpt(item, counterpartLang);

  return (
    <article
      className={
        shouldEnter ? "prompt-entry prompt-card prompt-card-enter" : "prompt-entry prompt-card"
      }
      data-stagger={shouldEnter ? String(index) : undefined}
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
            {!bilingual && (
              <span className="plate-lang-tag">
                {effectiveLang === "en" ? "Guide" : "参考指南"}
              </span>
            )}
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
            <button
              type="button"
              className="card-bookmark-btn"
              aria-pressed={isSaved}
              data-saved={isSaved ? "true" : "false"}
              data-pop={bookmarkPop ? "true" : "false"}
              aria-label={
                uiLang === "en"
                  ? isSaved
                    ? `Remove ${displayTitle} from saved`
                    : `Save ${displayTitle}`
                  : isSaved
                    ? `取消收藏「${displayTitle}」`
                    : `收藏「${displayTitle}」`
              }
              onClick={handleBookmarkClick}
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
        <div className="card-footer-meta" data-moment-hidden={hideMomentMeta ? "true" : "false"}>
          {primarySource && (
            <button
              type="button"
              className="card-author-chip"
              title={
                effectiveLang === "en"
                  ? `Filter by ${primarySource.authorName} (@${primarySource.authorHandle})`
                  : `筛选 ${primarySource.authorName}（@${primarySource.authorHandle}）`
              }
              aria-label={
                effectiveLang === "en"
                  ? `Filter by ${primarySource.authorName} (@${primarySource.authorHandle})`
                  : `筛选 ${primarySource.authorName}（@${primarySource.authorHandle}）`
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
          {!hideMomentMeta && (
            <span className="card-meta-moment tabular-nums">
              <span className="stacked-label">
                <span
                  className={effectiveLang === "zh" ? undefined : "stacked-label-hidden"}
                  aria-hidden={effectiveLang !== "zh"}
                >
                  {primaryMetaZh}
                </span>
                <span
                  className={effectiveLang === "en" ? undefined : "stacked-label-hidden"}
                  aria-hidden={effectiveLang !== "en"}
                >
                  {primaryMetaEn}
                </span>
              </span>
            </span>
          )}
          {popularity && (
            <span
              className="card-heat-stats tabular-nums"
              data-hot={popularity.isHot ? "true" : "false"}
              data-heat-tier={popularity.tier}
              data-sort-emphasis={
                activeSort === "likes" || activeSort === "bookmarks" || activeSort === "popular"
                  ? activeSort
                  : "none"
              }
              title={popularityTitle}
            >
              {(popularity.likes > 0 || isHearted) && (
                <button
                  type="button"
                  className="heat-metric heat-heart-btn"
                  data-metric="likes"
                  data-hearted={isHearted ? "true" : "false"}
                  data-pop={burstKey > 0 ? "true" : "false"}
                  aria-pressed={isHearted}
                  aria-label={
                    uiLang === "en"
                      ? isHearted
                        ? `Unlike ${displayTitle} (${formatCompactCount(displayLikes)})`
                        : `Like ${displayTitle} (${formatCompactCount(displayLikes)})`
                      : isHearted
                        ? `取消点赞「${displayTitle}」（${formatCompactCount(displayLikes)}）`
                        : `点赞「${displayTitle}」（${formatCompactCount(displayLikes)}）`
                  }
                  onClick={handleHeartClick}
                >
                  <span className="heat-heart-icon-slot" aria-hidden="true">
                    <Heart
                      size={12}
                      strokeWidth={1.9}
                      fill={isHearted ? "currentColor" : "none"}
                      className="heat-icon heat-heart-svg"
                    />
                    {burstKey > 0 && (
                      <span key={burstKey} className="heart-burst">
                        <i className="heart-spark" />
                        <i className="heart-spark" />
                        <i className="heart-spark" />
                        <i className="heart-spark" />
                        <i className="heart-spark" />
                        <i className="heart-spark" />
                      </span>
                    )}
                  </span>
                  <span>{formatCompactCount(displayLikes)}</span>
                </button>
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
          <span className="stacked-label">
            <span
              className={effectiveLang === "zh" ? undefined : "stacked-label-hidden"}
              aria-hidden={effectiveLang !== "zh"}
            >
              {zhToggleLabel}
            </span>
            <span
              className={effectiveLang === "en" ? undefined : "stacked-label-hidden"}
              aria-hidden={effectiveLang !== "en"}
            >
              {enToggleLabel}
            </span>
          </span>
        </button>
      </div>
    </article>
  );
});
