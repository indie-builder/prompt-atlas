import { Bookmark, Heart, X } from "lucide-react";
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
  originLang: PromptLanguage;
  isDrawer: boolean;
  isSaved: boolean;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
  onToggleBookmark: (slug: string) => void;
  onSelectAuthor: (handle: string) => void;
  onClose: () => void;
}

export function ReaderHeader({
  item,
  uiLang,
  originLang,
  isDrawer,
  isSaved,
  closeButtonRef,
  onToggleBookmark,
  onSelectAuthor,
  onClose,
}: ReaderHeaderProps) {
  const [headerLangOverride, setHeaderLangOverride] = useState<PromptLanguage | null>(null);
  const [headerHoverPeek, setHeaderHoverPeek] = useState(false);
  const [prevUiLang, setPrevUiLang] = useState(uiLang);
  const headerOpenTimerRef = useRef<number | null>(null);
  const headerCloseTimerRef = useRef<number | null>(null);

  if (prevUiLang !== uiLang) {
    setPrevUiLang(uiLang);
    setHeaderLangOverride(null);
    setHeaderHoverPeek(false);
  }

  useEffect(() => {
    return () => {
      if (headerOpenTimerRef.current !== null) window.clearTimeout(headerOpenTimerRef.current);
      if (headerCloseTimerRef.current !== null) window.clearTimeout(headerCloseTimerRef.current);
    };
  }, []);

  const headerLang: PromptLanguage = headerLangOverride ?? uiLang;
  const headerCounterpartLang: PromptLanguage = headerLang === "zh" ? "en" : "zh";
  const displayTitle = getItemTitle(item, headerLang);
  const displayDescription = getItemDescription(item, headerLang);
  const counterpartTitle = getItemTitle(item, headerCounterpartLang);
  const counterpartDescription = getItemDescription(item, headerCounterpartLang);

  const triggerLabels = item.triggers.map((trigger) => formatTriggerLabel(trigger, headerLang));
  const domainLabels = item.domains.map((domain) => formatDomainLabel(domain, headerLang));
  const counterpartTriggerLabels = item.triggers.map((trigger) =>
    formatTriggerLabel(trigger, headerCounterpartLang),
  );
  const counterpartDomainLabels = item.domains.map((domain) =>
    formatDomainLabel(domain, headerCounterpartLang),
  );
  const publishDate = formatPublishDate(item.publishedAt);
  const publishDateTitle = formatPublishDateTitle(item.publishedAt, headerLang);
  const counterpartPublishDateTitle = formatPublishDateTitle(
    item.publishedAt,
    headerCounterpartLang,
  );
  const popularity = useMemo(() => getPrimaryPopularity(item), [item]);
  const popularityTitle = popularity
    ? formatPopularityTitle(popularity.likes, popularity.bookmarks, headerLang)
    : "";
  const primarySource = item.sources[0] ?? null;

  const headerToggleLabel =
    headerLang === "zh" ? (originLang === "en" ? "显示原文" : "English") : "查看中文";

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
              title={
                headerLang === "en"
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
            <span>{formatSectionLabel(item.section, headerLang)}</span>
          )}
          {domainLabels.map((label) => (
            <span key={`d-${label}`}>{label}</span>
          ))}
          {popularity && (
            <span
              className="reader-heat-stats tabular-nums"
              data-hot={popularity.isHot ? "true" : "false"}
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
          <button
            type="button"
            className="reader-lang-toggle"
            aria-label={
              headerLang === "zh"
                ? originLang === "en"
                  ? "显示标题与简介英文原文"
                  : "切换标题与简介为英文"
                : "查看标题与简介中文"
            }
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") openHeaderPeek(0);
            }}
            onClick={() => {
              setHeaderHoverPeek(false);
              setHeaderLangOverride(headerLang === "zh" ? "en" : "zh");
            }}
          >
            {headerToggleLabel}
          </button>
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
      <div className="reader-header-actions">
        <button
          type="button"
          className="icon-button reader-bookmark-btn"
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
          onClick={() => onToggleBookmark(item.slug)}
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
