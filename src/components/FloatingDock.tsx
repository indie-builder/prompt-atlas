import { ArrowUp, Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AuthorProfile } from "../lib/dataset";
import { formatTriggerLabel, type UiLang } from "../lib/labels";
import { ALL_TRIGGER_OPTIONS } from "../lib/urlState";
import { AuthorAvatar } from "./AuthorAvatar";
import { AuthorListItem, filterAuthors } from "./AuthorDirectory";
import { PixelWalkerSprite } from "./PixelWalkerSprite";

type DockPopoverKind = "category" | "creators" | null;

function focusCategoryOption(popover: HTMLDivElement | null) {
  if (!popover) return;
  const target =
    popover.querySelector<HTMLButtonElement>(
      '.domain-option[data-selected="true"]:not(:disabled)',
    ) ?? popover.querySelector<HTMLButtonElement>(".domain-option:not(:disabled)");
  target?.focus();
}

interface FloatingDockProps {
  visible: boolean;
  uiLang: UiLang;
  activeTrigger: string;
  filteredCount: number;
  triggerCounts: ReadonlyMap<string, number>;
  authors: readonly AuthorProfile[];
  activeAuthor: string;
  activeAuthorProfile: AuthorProfile | null;
  topCreators: readonly AuthorProfile[];
  onSelectTrigger: (trigger: string) => void;
  onSelectAuthor: (handle: string) => void;
  onOpenPalette: (returnFocusEl: HTMLElement | null) => void;
  onPreloadPalette: () => void;
  onScrollTop: () => void;
}

export function FloatingDock({
  visible,
  uiLang,
  activeTrigger,
  filteredCount,
  triggerCounts,
  authors,
  activeAuthor,
  activeAuthorProfile,
  topCreators,
  onSelectTrigger,
  onSelectAuthor,
  onOpenPalette,
  onPreloadPalette,
  onScrollTop,
}: FloatingDockProps) {
  const [openPopover, setOpenPopover] = useState<DockPopoverKind>(null);
  const [authorQuery, setAuthorQuery] = useState("");
  const [prevVisible, setPrevVisible] = useState(visible);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const categoryPopoverPosRef = useRef<HTMLDivElement | null>(null);
  const creatorsPopoverPosRef = useRef<HTMLDivElement | null>(null);
  const categoryTriggerRef = useRef<HTMLButtonElement | null>(null);
  const creatorsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const authorInputRef = useRef<HTMLInputElement | null>(null);
  const clearQueryTimerRef = useRef<number | null>(null);
  const focusCategoryOnOpenRef = useRef(false);

  if (prevVisible !== visible) {
    setPrevVisible(visible);
    if (!visible && openPopover !== null) {
      setOpenPopover(null);
    }
  }

  const categoryOpen = visible && openPopover === "category";
  const creatorsOpen = visible && openPopover === "creators";

  useEffect(() => {
    const container = containerRef.current;
    if (container) {
      container.inert = !visible;
    }
  }, [visible]);

  useEffect(() => {
    const categoryPos = categoryPopoverPosRef.current;
    if (categoryPos) {
      categoryPos.inert = !categoryOpen;
    }
    if (!categoryOpen) {
      focusCategoryOnOpenRef.current = false;
      return;
    }
    if (!focusCategoryOnOpenRef.current) return;
    focusCategoryOnOpenRef.current = false;
    const frame = window.requestAnimationFrame(() => focusCategoryOption(categoryPos));
    return () => window.cancelAnimationFrame(frame);
  }, [categoryOpen]);

  useEffect(() => {
    const creatorsPos = creatorsPopoverPosRef.current;
    if (creatorsPos) {
      creatorsPos.inert = !creatorsOpen;
    }
    if (clearQueryTimerRef.current !== null) {
      window.clearTimeout(clearQueryTimerRef.current);
      clearQueryTimerRef.current = null;
    }
    if (!creatorsOpen) {
      clearQueryTimerRef.current = window.setTimeout(() => {
        setAuthorQuery("");
        clearQueryTimerRef.current = null;
      }, 130);
      return;
    }
    const input = authorInputRef.current;
    if (input && window.matchMedia("(min-width: 768px) and (pointer: fine)").matches) {
      window.requestAnimationFrame(() => input.focus());
    }
  }, [creatorsOpen]);

  useEffect(() => {
    return () => {
      if (clearQueryTimerRef.current !== null) {
        window.clearTimeout(clearQueryTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!visible || openPopover === null) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && containerRef.current?.contains(target)) return;
      setOpenPopover(null);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        const triggerToFocus =
          openPopover === "category" ? categoryTriggerRef.current : creatorsTriggerRef.current;
        setOpenPopover(null);
        triggerToFocus?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [visible, openPopover]);

  const filteredAuthors = useMemo(
    () => filterAuthors(authors, authorQuery),
    [authors, authorQuery],
  );
  const isAuthorFiltered = authorQuery.trim().length > 0;
  const activeCategoryLabel = formatTriggerLabel(activeTrigger, uiLang);
  const compactAvatarPreview = topCreators.slice(0, 2);

  function handlePickTrigger(trigger: string) {
    categoryTriggerRef.current?.focus();
    setOpenPopover(null);
    onSelectTrigger(trigger);
  }

  function handlePickAuthor(handle: string) {
    creatorsTriggerRef.current?.focus();
    setOpenPopover(null);
    onSelectAuthor(handle);
  }

  return (
    <div
      ref={containerRef}
      className="floating-dock-anchor"
      data-visible={visible ? "true" : "false"}
      aria-hidden={!visible}
    >
      <nav
        className="floating-dock"
        aria-label={uiLang === "en" ? "Quick filter dock" : "底部快捷筛选栏"}
      >
        <div
          className="dock-segment-group"
          data-has-clear={activeTrigger !== "all" ? "true" : "false"}
        >
          <button
            ref={categoryTriggerRef}
            type="button"
            className="dock-segment dock-segment-category tabular-nums"
            aria-haspopup="listbox"
            aria-expanded={categoryOpen}
            aria-controls="dock-category-popover"
            aria-label={
              uiLang === "en"
                ? `Moment: ${activeCategoryLabel} (${filteredCount})`
                : `场景：${activeCategoryLabel}（${filteredCount}）`
            }
            data-active={activeTrigger !== "all" || categoryOpen ? "true" : "false"}
            onClick={(event) => {
              const nextOpen = openPopover !== "category";
              if (nextOpen && event.detail === 0) {
                focusCategoryOnOpenRef.current = true;
              }
              setOpenPopover(nextOpen ? "category" : null);
            }}
            onKeyDown={(event) => {
              if (event.key !== "ArrowDown") return;
              event.preventDefault();
              if (categoryOpen) {
                focusCategoryOption(categoryPopoverPosRef.current);
              } else {
                focusCategoryOnOpenRef.current = true;
                setOpenPopover("category");
              }
            }}
          >
            <span className="dock-segment-label">{activeCategoryLabel}</span>
            <span className="dock-segment-count">{filteredCount}</span>
            {activeTrigger === "all" && (
              <ChevronDown
                size={13}
                strokeWidth={1.9}
                className="dock-chevron"
                data-open={categoryOpen ? "true" : "false"}
                aria-hidden="true"
              />
            )}
          </button>
          {activeTrigger !== "all" && (
            <button
              type="button"
              className="dock-segment-clear"
              aria-label={uiLang === "en" ? "Clear moment filter" : "清除场景筛选"}
              onClick={() => handlePickTrigger("all")}
            >
              <X size={12} strokeWidth={2.2} aria-hidden="true" />
            </button>
          )}
        </div>

        <span className="dock-divider" aria-hidden="true" />

        <div
          className="dock-segment-group"
          data-has-clear={activeAuthorProfile !== null ? "true" : "false"}
        >
          <button
            ref={creatorsTriggerRef}
            type="button"
            className="dock-segment dock-segment-creators tabular-nums"
            aria-haspopup="dialog"
            aria-expanded={creatorsOpen}
            aria-controls="dock-creators-popover"
            aria-label={
              activeAuthorProfile
                ? uiLang === "en"
                  ? `Creator: @${activeAuthorProfile.handle}`
                  : `创作者：@${activeAuthorProfile.handle}`
                : uiLang === "en"
                  ? `Creators (${authors.length})`
                  : `创作者（${authors.length}）`
            }
            data-active={activeAuthorProfile !== null || creatorsOpen ? "true" : "false"}
            onClick={() => setOpenPopover((prev) => (prev === "creators" ? null : "creators"))}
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
                <span className="dock-segment-handle">@{activeAuthorProfile.handle}</span>
              </>
            ) : (
              <>
                <span className="dock-avatar-stack" aria-hidden="true">
                  {compactAvatarPreview.map((creator) => (
                    <AuthorAvatar
                      key={creator.handle}
                      src={creator.avatar}
                      name={creator.name}
                      handle={creator.handle}
                      size={16}
                      eager={true}
                      className="creators-stack-item"
                    />
                  ))}
                </span>
                <span className="dock-segment-label">
                  {uiLang === "en" ? "Creators" : "创作者"}
                </span>
                <span className="dock-segment-count">{authors.length}</span>
              </>
            )}
            {activeAuthorProfile === null && (
              <ChevronDown
                size={13}
                strokeWidth={1.9}
                className="dock-chevron"
                data-open={creatorsOpen ? "true" : "false"}
                aria-hidden="true"
              />
            )}
          </button>
          {activeAuthorProfile && (
            <button
              type="button"
              className="dock-segment-clear"
              aria-label={uiLang === "en" ? "Clear creator filter" : "清除创作者筛选"}
              onClick={() => handlePickAuthor("all")}
            >
              <X size={12} strokeWidth={2.2} aria-hidden="true" />
            </button>
          )}
        </div>

        <span className="dock-divider" aria-hidden="true" />

        <button
          type="button"
          className="dock-segment dock-segment-search"
          aria-label={uiLang === "en" ? "Search prompts" : "搜索提示词"}
          onPointerEnter={onPreloadPalette}
          onFocus={onPreloadPalette}
          onClick={(event) => {
            setOpenPopover(null);
            onOpenPalette(event.currentTarget);
          }}
        >
          <Search size={15} strokeWidth={1.85} aria-hidden="true" />
          <kbd className="dock-kbd">⌘K</kbd>
        </button>

        <span className="dock-divider" aria-hidden="true" />

        <button
          type="button"
          className="dock-segment dock-segment-top"
          aria-label={uiLang === "en" ? "Back to top" : "返回顶部"}
          title={uiLang === "en" ? "Back to top" : "返回顶部"}
          onClick={() => {
            setOpenPopover(null);
            onScrollTop();
          }}
        >
          <ArrowUp size={15} strokeWidth={1.95} aria-hidden="true" />
        </button>
      </nav>

      <div
        ref={categoryPopoverPosRef}
        className="dock-popover-pos dock-category-pos"
        data-open={categoryOpen ? "true" : "false"}
        aria-hidden={!categoryOpen}
      >
        <div
          id="dock-category-popover"
          role="listbox"
          aria-label={uiLang === "en" ? "Filter by moment" : "按场景筛选"}
          className="dock-popover dock-category-popover"
          onKeyDown={(event) => {
            if (
              event.key !== "ArrowDown" &&
              event.key !== "ArrowUp" &&
              event.key !== "Home" &&
              event.key !== "End"
            ) {
              return;
            }
            const options = Array.from(
              event.currentTarget.querySelectorAll<HTMLButtonElement>(
                ".domain-option:not(:disabled)",
              ),
            );
            if (options.length === 0) return;
            event.preventDefault();
            const currentIndex =
              document.activeElement instanceof HTMLButtonElement
                ? options.indexOf(document.activeElement)
                : -1;
            const nextIndex =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? options.length - 1
                  : event.key === "ArrowDown"
                    ? currentIndex < 0
                      ? 0
                      : (currentIndex + 1) % options.length
                    : currentIndex < 0
                      ? options.length - 1
                      : (currentIndex - 1 + options.length) % options.length;
            options[nextIndex]?.focus();
          }}
        >
          {ALL_TRIGGER_OPTIONS.map((trigger) => {
            const selected = trigger === activeTrigger;
            const count = triggerCounts.get(trigger) ?? 0;
            const empty = trigger !== "all" && !selected && count === 0;
            return (
              <button
                key={trigger}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={empty}
                className="domain-option"
                data-selected={selected ? "true" : "false"}
                data-empty={empty ? "true" : "false"}
                onClick={() => handlePickTrigger(trigger)}
              >
                <span className="domain-option-left">
                  <span className="domain-option-check" aria-hidden="true">
                    {selected && <Check size={13} strokeWidth={2.2} />}
                  </span>
                  <span className="domain-option-label">{formatTriggerLabel(trigger, uiLang)}</span>
                </span>
                <span className="domain-option-count tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={creatorsPopoverPosRef}
        className="dock-popover-pos dock-creators-pos"
        data-open={creatorsOpen ? "true" : "false"}
        aria-hidden={!creatorsOpen}
      >
        <div
          id="dock-creators-popover"
          role="dialog"
          aria-label={uiLang === "en" ? "Filter by creator" : "按创作者筛选"}
          className="dock-popover dock-creators-popover"
        >
          <div className="dock-creators-header">
            <div className="dock-creators-search">
              <Search
                size={14}
                strokeWidth={1.9}
                className="author-search-icon"
                aria-hidden="true"
              />
              <input
                ref={authorInputRef}
                type="text"
                className="author-search-input"
                placeholder={uiLang === "en" ? "Filter creators..." : "搜索创作者..."}
                aria-label={uiLang === "en" ? "Filter creators" : "搜索创作者"}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="search"
                spellCheck={false}
                value={authorQuery}
                onChange={(event) => setAuthorQuery(event.target.value)}
              />
              {isAuthorFiltered && (
                <button
                  type="button"
                  className="author-search-clear"
                  aria-label={uiLang === "en" ? "Clear creator search" : "清空创作者搜索"}
                  onClick={() => {
                    setAuthorQuery("");
                    authorInputRef.current?.focus();
                  }}
                >
                  <X size={13} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>

            {activeAuthorProfile ? (
              <button
                type="button"
                className="dock-creators-clear"
                onClick={() => handlePickAuthor("all")}
              >
                {uiLang === "en" ? "All" : "全部"}
              </button>
            ) : (
              <span className="author-directory-count tabular-nums">
                {isAuthorFiltered
                  ? `${filteredAuthors.length} / ${authors.length}`
                  : authors.length}
              </span>
            )}
          </div>

          {filteredAuthors.length > 0 ? (
            <div className="dock-creators-list">
              {filteredAuthors.map((author, index) => (
                <AuthorListItem
                  key={author.handle}
                  author={author}
                  selected={activeAuthor.toLowerCase() === author.handle.toLowerCase()}
                  uiLang={uiLang}
                  eager={creatorsOpen && index < 18}
                  onSelect={handlePickAuthor}
                />
              ))}
            </div>
          ) : (
            <div className="author-directory-empty">
              <PixelWalkerSprite curious={true} className="empty-walker-sprite" />
              <span>{uiLang === "en" ? "No matching creators" : "未找到匹配的创作者"}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
