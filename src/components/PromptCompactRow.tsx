import { Bookmark, Heart } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { copyText } from "../lib/clipboard";
import { getCopyComboEasterEgg } from "../lib/easterEggs";
import {
  formatCompactCount,
  formatPopularityTitle,
  formatPublishDate,
  formatPublishDateTitle,
  getItemTitle,
  getPrimaryItemMeta,
  getPrimaryPopularity,
  hasBilingualBlocks,
  type SortOrder,
  type UiLang,
} from "../lib/labels";
import { playCopy } from "../lib/sound";
import type { PromptIndexItem, PromptLanguage } from "../types/prompt";
import { AuthorAvatar } from "./AuthorAvatar";
import { CopyMorphButton } from "./CopyMorphButton";

interface PromptCompactRowProps {
  item: PromptIndexItem;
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

export const PromptCompactRow = memo(function PromptCompactRow({
  item,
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
}: PromptCompactRowProps) {
  const [hoverPeek, setHoverPeek] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [bookmarkPop, setBookmarkPop] = useState(false);
  const peekTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const bookmarkPopTimerRef = useRef<number | null>(null);
  const openTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    return () => {
      if (peekTimerRef.current !== null) window.clearTimeout(peekTimerRef.current);
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
      if (bookmarkPopTimerRef.current !== null) window.clearTimeout(bookmarkPopTimerRef.current);
    };
  }, []);

  const counterpartLang: PromptLanguage = uiLang === "zh" ? "en" : "zh";
  const displayTitle = getItemTitle(item, uiLang);
  const counterpartTitle = getItemTitle(item, counterpartLang);

  const activeBlock = useMemo(
    () =>
      item.promptBlocks.find((block) => block.language === uiLang) ?? item.promptBlocks[0] ?? null,
    [item.promptBlocks, uiLang],
  );
  const variantPairCount = item.variantPairCount;
  const bilingual = hasBilingualBlocks(item.promptBlocks);
  const variableCount = item.variables.length;
  const primarySource = item.sources[0];
  const primaryMeta = getPrimaryItemMeta(item, uiLang);
  const publishDate = formatPublishDate(item.publishedAt);
  const publishDateTitle = formatPublishDateTitle(item.publishedAt, uiLang);
  const popularity = useMemo(() => getPrimaryPopularity(item), [item]);
  const displayLikes = (popularity?.likes ?? 0) + (isHearted ? 1 : 0);
  const popularityTitle = popularity
    ? formatPopularityTitle(displayLikes, popularity.bookmarks, uiLang)
    : "";

  function schedulePeek(next: boolean, delayMs: number) {
    if (peekTimerRef.current !== null) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
    if (delayMs === 0) {
      setHoverPeek(next);
      return;
    }
    peekTimerRef.current = window.setTimeout(() => {
      setHoverPeek(next);
      peekTimerRef.current = null;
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

  return (
    <article
      className="prompt-entry prompt-compact-row"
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
        className="compact-title-cell"
        data-hover-peek={hoverPeek ? "true" : "false"}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") schedulePeek(true, 120);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") schedulePeek(false, 0);
        }}
      >
        <div className="compact-title-stage">
          <button
            ref={openTriggerRef}
            type="button"
            className="card-open-trigger compact-title-base"
            onClick={(event) => {
              event.stopPropagation();
              onOpen(item.slug, event.currentTarget);
            }}
          >
            {displayTitle}
          </button>
          <span className="compact-title-overlay" aria-hidden={!hoverPeek}>
            {counterpartTitle}
          </span>
        </div>

        <div className="compact-badges">
          {!bilingual && (
            <span className="compact-badge">{uiLang === "en" ? "Guide" : "参考指南"}</span>
          )}
          {variantPairCount > 1 && (
            <span
              className="compact-badge tabular-nums"
              title={
                uiLang === "en" ? `${variantPairCount} variants` : `${variantPairCount} 组模板`
              }
            >
              {uiLang === "en" ? `${variantPairCount}×` : `${variantPairCount}组`}
            </span>
          )}
          {variableCount > 0 && (
            <span className="compact-badge tabular-nums">
              {uiLang === "en"
                ? `${variableCount} ${variableCount === 1 ? "var" : "vars"}`
                : `${variableCount}参`}
            </span>
          )}
        </div>
      </div>

      <div className="compact-meta-cell">
        {!hideMomentMeta && <span className="compact-moment">{primaryMeta}</span>}

        {primarySource && (
          <button
            type="button"
            className="card-author-chip compact-author-chip"
            title={
              uiLang === "en"
                ? `Filter by ${primarySource.authorName} (@${primarySource.authorHandle})`
                : `筛选 ${primarySource.authorName}（@${primarySource.authorHandle}）`
            }
            aria-label={
              uiLang === "en"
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
            <span className="card-author-handle compact-author-handle">
              @{primarySource.authorHandle}
            </span>
          </button>
        )}

        {popularity && (
          <span
            className="card-heat-stats compact-heat-stats tabular-nums"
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
            className="card-meta-date compact-date tabular-nums"
            dateTime={item.publishedAt}
            title={publishDateTitle}
          >
            {publishDate}
          </time>
        )}
      </div>

      <div className="compact-actions">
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

        {activeBlock ? (
          <CopyMorphButton
            variant="icon"
            icon="copy"
            idleLabel={uiLang === "en" ? "Copy" : "复制"}
            copiedLabel={uiLang === "en" ? "Copied" : "已复制"}
            ariaLabel={uiLang === "en" ? `Copy ${displayTitle}` : `复制「${displayTitle}」`}
            onAction={handleQuickCopy}
          />
        ) : (
          <span className="compact-copy-placeholder" aria-hidden="true" />
        )}
      </div>
    </article>
  );
});
