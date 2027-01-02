import { Bookmark, ChevronLeft, ChevronRight, Heart, X } from "lucide-react";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { Drawer } from "vaul";
import {
  formatCompactCount,
  formatDomainLabel,
  formatPopularityTitle,
  formatPublishDate,
  formatPublishDateTitle,
  formatSectionLabel,
  formatTriggerLabel,
  getItemDescription,
  getItemTitle,
  getPrimaryPopularity,
  type UiLang,
} from "../../lib/labels";
import type { PromptItem, PromptLanguage } from "../../types/prompt";
import { AuthorAvatar } from "../AuthorAvatar";

interface ReaderHeaderProps {
  item: PromptItem;
  uiLang: UiLang;
  isDrawer: boolean;
  isSaved: boolean;
  currentIndex: number;
  totalCount: number;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
  onToggleBookmark: (slug: string) => void;
  onSelectAuthor: (handle: string) => void;
  onStep: (direction: "prev" | "next") => void;
  onClose: () => void;
}

export function ReaderHeader({
  item,
  uiLang,
  isDrawer,
  isSaved,
  currentIndex,
  totalCount,
  closeButtonRef,
  onToggleBookmark,
  onSelectAuthor,
  onStep,
  onClose,
}: ReaderHeaderProps) {
  const [headerHoverPeek, setHeaderHoverPeek] = useState(false);
  const [bookmarkPop, setBookmarkPop] = useState(false);
  const [prevSlug, setPrevSlug] = useState(item.slug);
  const headerOpenTimerRef = useRef<number | null>(null);
  const headerCloseTimerRef = useRef<number | null>(null);
  const bookmarkPopTimerRef = useRef<number | null>(null);

  if (prevSlug !== item.slug) {
    setPrevSlug(item.slug);
    setBookmarkPop(false);
  }

  useEffect(() => {
    return () => {
      if (headerOpenTimerRef.current !== null) window.clearTimeout(headerOpenTimerRef.current);
      if (headerCloseTimerRef.current !== null) window.clearTimeout(headerCloseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (bookmarkPopTimerRef.current !== null) {
        window.clearTimeout(bookmarkPopTimerRef.current);
        bookmarkPopTimerRef.current = null;
      }
    };
  }, [item.slug]);

  function handleBookmarkClick() {
    if (bookmarkPopTimerRef.current !== null) {
      window.clearTimeout(bookmarkPopTimerRef.current);
      bookmarkPopTimerRef.current = null;
    }
    if (!isSaved) {
      setBookmarkPop(true);
      bookmarkPopTimerRef.current = window.setTimeout(() => {
        setBookmarkPop(false);
        bookmarkPopTimerRef.current = null;
      }, 280);
    } else {
      setBookmarkPop(false);
    }
    onToggleBookmark(item.slug);
  }

  const headerCounterpartLang: PromptLanguage = uiLang === "zh" ? "en" : "zh";
  const displayTitle = getItemTitle(item, uiLang);
  const displayDescription = getItemDescription(item, uiLang);
  const counterpartTitle = getItemTitle(item, headerCounterpartLang);
  const counterpartDescription = getItemDescription(item, headerCounterpartLang);

  const triggerLabels = item.triggers.map((trigger) => formatTriggerLabel(trigger, uiLang));
  const domainLabels = item.domains.map((domain) => formatDomainLabel(domain, uiLang));
  const counterpartTriggerLabels = item.triggers.map((trigger) =>
    formatTriggerLabel(trigger, headerCounterpartLang),
  );
  const counterpartDomainLabels = item.domains.map((domain) =>
    formatDomainLabel(domain, headerCounterpartLang),
  );
  const publishDate = formatPublishDate(item.publishedAt);
  const publishDateTitle = formatPublishDateTitle(item.publishedAt, uiLang);
  const counterpartPublishDateTitle = formatPublishDateTitle(
    item.publishedAt,
    headerCounterpartLang,
  );
  const popularity = useMemo(() => getPrimaryPopularity(item), [item]);
  const popularityTitle = popularity
    ? formatPopularityTitle(popularity.likes, popularity.bookmarks, uiLang)
    : "";
  const primarySource = item.sources[0] ?? null;
  const showPager = totalCount > 1 && currentIndex >= 0;

  function openHeaderPeek(delayMs: number) {
    if (headerCloseTimerRef.current !== null) {
      window.clearTimeout(headerCloseTimerRef.current);
      headerCloseTimerRef.current = null;
    }
    if (headerOpenTimerRef.current !== null) {
      window.clearTimeout(headerOpenTimerRef.current);
      headerOpenTimerRef.current = null;
    }
    if (delayMs === 0) {
      setHeaderHoverPeek(true);
      return;
    }
    headerOpenTimerRef.current = window.setTimeout(() => {
      setHeaderHoverPeek(true);
      headerOpenTimerRef.current = null;
    }, delayMs);
  }

  function closeHeaderPeekSoon() {
    if (headerOpenTimerRef.current !== null) {
      window.clearTimeout(headerOpenTimerRef.current);
      headerOpenTimerRef.current = null;
    }
    if (headerCloseTimerRef.current !== null) {
      window.clearTimeout(headerCloseTimerRef.current);
    }
    headerCloseTimerRef.current = window.setTimeout(() => {
      setHeaderHoverPeek(false);
      headerCloseTimerRef.current = null;
    }, 130);
  }

  return (
    <div className="reader-header">
      <div
        className="reader-header-copy"
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") openHeaderPeek(150);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") closeHeaderPeekSoon();
        }}
      >
        {isDrawer ? (
          <Drawer.Title className="reader-title">{displayTitle}</Drawer.Title>
        ) : (
          <h2 id="prompt-reader-title" className="reader-title">
            {displayTitle}
          </h2>
        )}
        {isDrawer ? (
          <Drawer.Description className="reader-description">
            {displayDescription}
          </Drawer.Description>
        ) : (
          <p className="reader-description">{displayDescription}</p>
        )}
        <div className="reader-meta-row">
          {primarySource && (
            <button
              type="button"
              className="reader-author-chip"
              data-vaul-no-drag=""
              title={
                uiLang === "en"
                  ? `Filter prompts by @${primarySource.authorHandle}`
                  : `筛选 @${primarySource.authorHandle} 的提示词`
              }
              onClick={() => onSelectAuthor(primarySource.authorHandle)}
            >
              <AuthorAvatar
                src={primarySource.authorAvatar}
                name={primarySource.authorName}
                handle={primarySource.authorHandle}
                size={20}
                eager={true}
              />
              <span className="reader-author-name">{primarySource.authorName}</span>
              <span className="reader-author-handle">@{primarySource.authorHandle}</span>
            </button>
          )}
          {publishDate && (
            <time
              className="reader-meta-date tabular-nums"
              dateTime={item.publishedAt}
              title={publishDateTitle}
            >
              {publishDate}
            </time>
          )}
          {triggerLabels.length > 0 ? (
            triggerLabels.map((label) => <span key={`t-${label}`}>{label}</span>)
          ) : (
            <span>{formatSectionLabel(item.section, uiLang)}</span>
          )}
          {domainLabels.map((label) => (
            <span key={`d-${label}`}>{label}</span>
          ))}
          {popularity && (
            <span
              className="reader-heat-stats tabular-nums"
              data-hot={popularity.isHot ? "true" : "false"}
              data-heat-tier={popularity.tier}
              title={popularityTitle}
            >
              <span className="sr-only">{popularityTitle}</span>
              {popularity.likes > 0 && (
                <span className="heat-metric" aria-hidden="true">
                  <Heart size={12} strokeWidth={1.9} className="heat-icon" />
                  <span>{formatCompactCount(popularity.likes)}</span>
                </span>
              )}
              {popularity.bookmarks > 0 && (
                <span className="heat-metric" aria-hidden="true">
                  <Bookmark size={12} strokeWidth={1.9} className="heat-icon" />
                  <span>{formatCompactCount(popularity.bookmarks)}</span>
                </span>
              )}
            </span>
          )}
        </div>

        {headerHoverPeek && (
          <section
            className="reader-header-popover"
            aria-label={headerCounterpartLang === "en" ? "English meaning" : "中文释义"}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") openHeaderPeek(0);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") closeHeaderPeekSoon();
            }}
            data-vaul-no-drag=""
          >
            <div className="reader-popover-title">{counterpartTitle}</div>
            <p className="reader-popover-desc">{counterpartDescription}</p>
            <div className="reader-popover-meta">
              {publishDate && (
                <time
                  className="reader-meta-date tabular-nums"
                  dateTime={item.publishedAt}
                  title={counterpartPublishDateTitle}
                >
                  {publishDate}
                </time>
              )}
              {counterpartTriggerLabels.length > 0 ? (
                counterpartTriggerLabels.map((label) => <span key={`ct-${label}`}>{label}</span>)
              ) : (
                <span>{formatSectionLabel(item.section, headerCounterpartLang)}</span>
              )}
              {counterpartDomainLabels.map((label) => (
                <span key={`cd-${label}`}>{label}</span>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="reader-header-actions" data-vaul-no-drag="">
        {showPager && (
          <nav
            className="reader-pager"
            aria-label={uiLang === "en" ? "Browse prompts" : "切换提示词"}
          >
            <button
              type="button"
              className="reader-pager-btn"
              disabled={currentIndex <= 0}
              aria-label={uiLang === "en" ? "Previous prompt" : "上一条提示词"}
              onClick={() => onStep("prev")}
            >
              <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />
            </button>
            <span className="reader-pager-count tabular-nums">
              <span
                className="reader-pager-current"
                style={{ minWidth: `${String(totalCount).length}ch` }}
              >
                {currentIndex + 1}
              </span>
              {` / ${totalCount}`}
            </span>
            <button
              type="button"
              className="reader-pager-btn"
              disabled={currentIndex >= totalCount - 1}
              aria-label={uiLang === "en" ? "Next prompt" : "下一条提示词"}
              onClick={() => onStep("next")}
            >
              <ChevronRight size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </nav>
        )}
        <button
          type="button"
          className="icon-button reader-bookmark-btn"
          aria-pressed={isSaved}
          data-saved={isSaved ? "true" : "false"}
          data-pop={bookmarkPop && isSaved ? "true" : "false"}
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
        <button
          ref={closeButtonRef}
          type="button"
          className="icon-button"
          aria-label={uiLang === "en" ? "Close" : "关闭"}
          onClick={onClose}
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
