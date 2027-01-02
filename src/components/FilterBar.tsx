import { Bookmark, ChevronDown, LayoutGrid, List, Search, X } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { AuthorProfile } from "../lib/dataset";
import {
  formatSegmentedSortLabel,
  formatTriggerLabel,
  SEGMENTED_SORT_OPTIONS,
  type SortOrder,
  type UiLang,
} from "../lib/labels";
import { ALL_TRIGGER_OPTIONS, type ViewMode } from "../lib/urlState";
import { AuthorAvatar } from "./AuthorAvatar";
import { DomainPopover } from "./DomainPopover";
import { SlidingPillIndicator } from "./SlidingPillIndicator";

interface FilterBarProps {
  uiLang: UiLang;
  activeTrigger: string;
  activeDomain: string;
  activeSort: SortOrder;
  activeQuery: string;
  viewMode: ViewMode;
  filteredCount: number;
  triggerCounts: ReadonlyMap<string, number>;
  sortedDomains: readonly string[];
  domainCounts: ReadonlyMap<string, number>;
  domainTotalCount: number;
  directoryOpen: boolean;
  creatorsTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  activeAuthorProfile: AuthorProfile | null;
  topCreators: readonly AuthorProfile[];
  totalAuthorsCount: number;
  savedCount: number;
  savedOnly: boolean;
  hasActiveFilters: boolean;
  onSelectTrigger: (trigger: string) => void;
  onSelectDomain: (domain: string) => void;
  onSelectSort: (sort: SortOrder) => void;
  onToggleDirectory: () => void;
  onClearAuthor: () => void;
  onOpenPalette: (returnFocusEl: HTMLElement | null) => void;
  onClearQuery: () => void;
  onToggleSavedOnly: () => void;
  onResetFilters: () => void;
  onChangeViewMode: (view: ViewMode) => void;
}

export function FilterBar({
  uiLang,
  activeTrigger,
  activeDomain,
  activeSort,
  activeQuery,
  viewMode,
  filteredCount,
  triggerCounts,
  sortedDomains,
  domainCounts,
  domainTotalCount,
  directoryOpen,
  creatorsTriggerRef,
  activeAuthorProfile,
  topCreators,
  totalAuthorsCount,
  savedCount,
  savedOnly,
  hasActiveFilters,
  onSelectTrigger,
  onSelectDomain,
  onSelectSort,
  onToggleDirectory,
  onClearAuthor,
  onOpenPalette,
  onClearQuery,
  onToggleSavedOnly,
  onResetFilters,
  onChangeViewMode,
}: FilterBarProps) {
  const [triggerFadeRight, setTriggerFadeRight] = useState(false);
  const triggerStripRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const sortButtonRefs = useRef<Map<SortOrder, HTMLButtonElement>>(new Map());

  const orderedTriggerCounts = ALL_TRIGGER_OPTIONS.map((trigger) =>
    trigger === activeTrigger ? filteredCount : (triggerCounts.get(trigger) ?? 0),
  ).join(",");

  const updateTriggerFade = useCallback(() => {
    const el = triggerStripRef.current;
    if (!el) return;
    const next = el.scrollWidth - el.clientWidth - el.scrollLeft > 1;
    setTriggerFadeRight((prev) => (prev === next ? prev : next));
  }, []);

  useLayoutEffect(() => {
    const el = triggerStripRef.current;
    if (!el) return;
    updateTriggerFade();
    const observer = new ResizeObserver(updateTriggerFade);
    observer.observe(el);
    if (document.fonts) {
      void document.fonts.ready.then(updateTriggerFade);
    }
    return () => observer.disconnect();
  }, [uiLang, orderedTriggerCounts, updateTriggerFade]);

  function handleSortTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    let nextIndex = -1;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % SEGMENTED_SORT_OPTIONS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (currentIndex - 1 + SEGMENTED_SORT_OPTIONS.length) % SEGMENTED_SORT_OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = SEGMENTED_SORT_OPTIONS.length - 1;
    }
    if (nextIndex < 0) return;
    const nextSort = SEGMENTED_SORT_OPTIONS[nextIndex];
    if (!nextSort) return;
    event.preventDefault();
    onSelectSort(nextSort);
    sortButtonRefs.current.get(nextSort)?.focus();
  }

  function handleTriggerTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    let nextIndex = -1;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % ALL_TRIGGER_OPTIONS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + ALL_TRIGGER_OPTIONS.length) % ALL_TRIGGER_OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = ALL_TRIGGER_OPTIONS.length - 1;
    }
    if (nextIndex < 0) return;
    const nextTrigger = ALL_TRIGGER_OPTIONS[nextIndex];
    if (!nextTrigger) return;
    event.preventDefault();
    onSelectTrigger(nextTrigger);
    tabButtonRefs.current.get(nextTrigger)?.focus();
  }

  return (
    <section className="filter-bar" aria-label={uiLang === "en" ? "Filter prompts" : "筛选提示词"}>
      <div className="trigger-strip-wrap">
        <div
          ref={triggerStripRef}
          className="trigger-strip"
          role="tablist"
          aria-label={uiLang === "en" ? "Engineering moment" : "研发场景"}
          data-fade-right={triggerFadeRight ? "true" : "false"}
          onScroll={updateTriggerFade}
        >
          <SlidingPillIndicator
            activeKey={activeTrigger}
            measureKey={`${uiLang}:${orderedTriggerCounts}`}
            className="trigger-pill-bg"
          />
          {ALL_TRIGGER_OPTIONS.map((trigger, index) => {
            const selected = trigger === activeTrigger;
            const label = formatTriggerLabel(trigger, uiLang);
            const count = triggerCounts.get(trigger) ?? 0;
            const empty = trigger !== "all" && !selected && count === 0;
            return (
              <button
                key={trigger}
                ref={(node) => {
                  if (node) {
                    tabButtonRefs.current.set(trigger, node);
                  } else {
                    tabButtonRefs.current.delete(trigger);
                  }
                }}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                className="trigger-pill"
                data-empty={empty ? "true" : "false"}
                onClick={() => onSelectTrigger(trigger)}
                onKeyDown={(event) => handleTriggerTabKeyDown(event, index)}
              >
                <span className="trigger-pill-label">
                  {label}
                  <span className="trigger-pill-count tabular-nums">
                    {selected ? filteredCount : count}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="filter-controls">
        <div className="filter-controls-left">
          <div
            className="filter-pill-group"
            data-has-clear={activeAuthorProfile !== null ? "true" : "false"}
          >
            <button
              ref={creatorsTriggerRef}
              type="button"
              className="creators-filter-btn tabular-nums"
              aria-expanded={directoryOpen}
              aria-controls="author-directory-panel"
              data-active={activeAuthorProfile !== null || directoryOpen ? "true" : "false"}
              onClick={onToggleDirectory}
            >
              {activeAuthorProfile ? (
                <>
                  <AuthorAvatar
                    src={activeAuthorProfile.avatar}
                    name={activeAuthorProfile.name}
                    handle={activeAuthorProfile.handle}
                    size={18}
                    eager={true}
                  />
                  <span className="creators-filter-handle">@{activeAuthorProfile.handle}</span>
                </>
              ) : (
                <>
                  <span className="creators-avatar-stack" aria-hidden="true">
                    {topCreators.map((creator) => (
                      <AuthorAvatar
                        key={creator.handle}
                        src={creator.avatar}
                        name={creator.name}
                        handle={creator.handle}
                        size={18}
                        eager={true}
                        className="creators-stack-item"
                      />
                    ))}
                  </span>
                  <span>{uiLang === "en" ? "Creators" : "创作者"}</span>
                  <span className="creators-filter-count">{totalAuthorsCount}</span>
                </>
              )}
              {activeAuthorProfile === null && (
                <ChevronDown
                  size={13}
                  strokeWidth={1.9}
                  className="creators-filter-chevron"
                  data-open={directoryOpen ? "true" : "false"}
                  aria-hidden="true"
                />
              )}
            </button>
            {activeAuthorProfile && (
              <button
                type="button"
                className="filter-pill-clear"
                aria-label={uiLang === "en" ? "Clear creator filter" : "清除创作者筛选"}
                onClick={onClearAuthor}
              >
                <X size={12} strokeWidth={2.2} aria-hidden="true" />
              </button>
            )}
          </div>

          <DomainPopover
            domains={sortedDomains}
            activeDomain={activeDomain}
            counts={domainCounts}
            totalCount={domainTotalCount}
            uiLang={uiLang}
            onSelectDomain={onSelectDomain}
          />

          {activeQuery.length > 0 && (
            <div className="active-query-chip">
              <button
                type="button"
                className="active-query-edit"
                onClick={(event) => onOpenPalette(event.currentTarget)}
              >
                <Search size={13} strokeWidth={2} aria-hidden="true" />
                <span className="active-query-text">
                  {uiLang === "en" ? `Search: ${activeQuery}` : `搜索: ${activeQuery}`}
                </span>
                <span className="active-query-count tabular-nums">· {filteredCount}</span>
              </button>
              <button
                type="button"
                className="active-query-clear"
                aria-label={uiLang === "en" ? "Clear search filter" : "清除搜索筛选"}
                onClick={onClearQuery}
              >
                <X size={13} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          )}

          {savedCount > 0 && (
            <button
              type="button"
              className="saved-filter-btn tabular-nums"
              aria-pressed={savedOnly}
              data-active={savedOnly ? "true" : "false"}
              onClick={onToggleSavedOnly}
            >
              <Bookmark
                size={13}
                strokeWidth={2}
                fill={savedOnly ? "currentColor" : "none"}
                aria-hidden="true"
              />
              <span>{uiLang === "en" ? `Saved · ${savedCount}` : `已收藏 · ${savedCount}`}</span>
            </button>
          )}

          <button
            type="button"
            className={
              hasActiveFilters ? "reset-filter-btn" : "reset-filter-btn reset-filter-btn-hidden"
            }
            disabled={!hasActiveFilters}
            aria-hidden={!hasActiveFilters}
            tabIndex={hasActiveFilters ? 0 : -1}
            onClick={onResetFilters}
          >
            {uiLang === "en" ? "Reset" : "重置"}
          </button>
        </div>

        <div className="filter-controls-right">
          <div
            id="sort-filter"
            className="sort-segmented"
            role="tablist"
            aria-label={uiLang === "en" ? "Sort prompts" : "排序方式"}
          >
            <SlidingPillIndicator
              activeKey={activeSort}
              measureKey={uiLang}
              className="sort-pill-bg"
            />
            {SEGMENTED_SORT_OPTIONS.map((option, index) => {
              const selected = activeSort === option;
              const isFocusable =
                selected || (!SEGMENTED_SORT_OPTIONS.includes(activeSort) && index === 0);
              return (
                <button
                  key={option}
                  ref={(node) => {
                    if (node) {
                      sortButtonRefs.current.set(option, node);
                    } else {
                      sortButtonRefs.current.delete(option);
                    }
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={isFocusable ? 0 : -1}
                  className="sort-pill"
                  onClick={() => onSelectSort(option)}
                  onKeyDown={(event) => handleSortTabKeyDown(event, index)}
                >
                  <span className="sort-pill-label">
                    {formatSegmentedSortLabel(option, uiLang)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="view-mode-toggle">
            <button
              type="button"
              aria-pressed={viewMode === "grid"}
              aria-label={uiLang === "en" ? "Card grid view" : "卡片网格视图"}
              title={uiLang === "en" ? "Card grid" : "卡片视图"}
              className="view-mode-btn"
              data-active={viewMode === "grid" ? "true" : "false"}
              onClick={() => onChangeViewMode("grid")}
            >
              <LayoutGrid size={15} strokeWidth={1.85} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "compact"}
              aria-label={uiLang === "en" ? "Compact index view" : "紧凑索引视图"}
              title={uiLang === "en" ? "Compact index" : "紧凑索引"}
              className="view-mode-btn"
              data-active={viewMode === "compact" ? "true" : "false"}
              onClick={() => onChangeViewMode("compact")}
            >
              <List size={15} strokeWidth={1.85} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
