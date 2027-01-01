import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AuthorProfile } from "../lib/dataset";
import { formatTriggerLabel, type UiLang } from "../lib/labels";
import { ALL_TRIGGER_OPTIONS } from "../lib/urlState";
import { AuthorAvatar } from "./AuthorAvatar";
import { AuthorListItem, filterAuthors } from "./AuthorDirectory";
import { PixelWalkerSprite } from "./PixelWalkerSprite";

type MastheadPopoverKind = "category" | "creators" | null;

interface MastheadScrollNavProps {
  uiLang: UiLang;
  isModalOpen: boolean;
  activeTrigger: string;
  filteredCount: number;
  triggerCounts: ReadonlyMap<string, number>;
  authors: readonly AuthorProfile[];
  activeAuthor: string;
  activeAuthorProfile: AuthorProfile | null;
  topCreators: readonly AuthorProfile[];
  onSelectTrigger: (trigger: string) => void;
  onSelectAuthor: (handle: string) => void;
}

export function MastheadScrollNav({
  uiLang,
  isModalOpen,
  activeTrigger,
  filteredCount,
  triggerCounts,
  authors,
  activeAuthor,
  activeAuthorProfile,
  topCreators,
  onSelectTrigger,
  onSelectAuthor,
}: MastheadScrollNavProps) {
  const [openPopover, setOpenPopover] = useState<MastheadPopoverKind>(null);
  const [authorQuery, setAuthorQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const categoryTriggerRef = useRef<HTMLButtonElement | null>(null);
  const creatorsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const authorInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isModalOpen) {
      setOpenPopover(null);
    }
  }, [isModalOpen]);

  useEffect(() => {
    if (openPopover !== "creators") {
      setAuthorQuery("");
      return;
    }
    const input = authorInputRef.current;
    if (input && window.matchMedia("(min-width: 768px) and (pointer: fine)").matches) {
      window.requestAnimationFrame(() => input.focus());
    }
  }, [openPopover]);

  useEffect(() => {
    if (openPopover === null) return;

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
  }, [openPopover]);

  const filteredAuthors = useMemo(
    () => filterAuthors(authors, authorQuery),
    [authors, authorQuery],
  );
  const isAuthorFiltered = authorQuery.trim().length > 0;
  const activeCategoryLabel = formatTriggerLabel(activeTrigger, uiLang);
  const compactAvatarPreview = topCreators.slice(0, 2);

  function handlePickTrigger(trigger: string) {
    setOpenPopover(null);
    onSelectTrigger(trigger);
  }

  function handlePickAuthor(handle: string) {
    setOpenPopover(null);
    onSelectAuthor(handle);
  }

  return (
    <nav
      ref={containerRef}
      className="masthead-scroll-nav"
      aria-label={uiLang === "en" ? "Quick filter navigation" : "快速筛选导航"}
    >
      <div className="masthead-nav-slot">
        <button
          ref={categoryTriggerRef}
          type="button"
          className="masthead-nav-pill tabular-nums"
          aria-haspopup="listbox"
          aria-expanded={openPopover === "category"}
          aria-controls="masthead-category-popover"
          aria-label={
            uiLang === "en"
              ? `Category: ${activeCategoryLabel} (${filteredCount})`
              : `类别：${activeCategoryLabel}（${filteredCount}）`
          }
          data-active={activeTrigger !== "all" || openPopover === "category" ? "true" : "false"}
          onClick={() => setOpenPopover((prev) => (prev === "category" ? null : "category"))}
        >
          <span className="masthead-nav-label">{activeCategoryLabel}</span>
          <span className="masthead-nav-count">{filteredCount}</span>
          <ChevronDown
            size={13}
            strokeWidth={1.9}
            className="masthead-nav-chevron"
            data-open={openPopover === "category" ? "true" : "false"}
            aria-hidden="true"
          />
        </button>

        {openPopover === "category" && (
          <div
            id="masthead-category-popover"
            role="listbox"
            aria-label={uiLang === "en" ? "Filter by category" : "按类别筛选"}
            className="masthead-popover masthead-category-popover"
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
                    <span className="domain-option-label">
                      {formatTriggerLabel(trigger, uiLang)}
                    </span>
                  </span>
                  <span className="domain-option-count tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="masthead-nav-slot">
        <button
          ref={creatorsTriggerRef}
          type="button"
          className="masthead-nav-pill masthead-creators-pill tabular-nums"
          aria-haspopup="dialog"
          aria-expanded={openPopover === "creators"}
          aria-controls="masthead-creators-popover"
          aria-label={
            activeAuthorProfile
              ? uiLang === "en"
                ? `Creator: @${activeAuthorProfile.handle}`
                : `用户：@${activeAuthorProfile.handle}`
              : uiLang === "en"
                ? `Creators (${authors.length})`
                : `用户（${authors.length}）`
          }
          data-active={
            activeAuthorProfile !== null || openPopover === "creators" ? "true" : "false"
          }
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
              <span className="masthead-nav-handle">@{activeAuthorProfile.handle}</span>
            </>
          ) : (
            <>
              <span className="masthead-avatar-stack" aria-hidden="true">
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
              <span className="masthead-nav-label">{uiLang === "en" ? "Creators" : "创作者"}</span>
              <span className="masthead-nav-count">{authors.length}</span>
            </>
          )}
          <ChevronDown
            size={13}
            strokeWidth={1.9}
            className="masthead-nav-chevron"
            data-open={openPopover === "creators" ? "true" : "false"}
            aria-hidden="true"
          />
        </button>

        {openPopover === "creators" && (
          <div
            id="masthead-creators-popover"
            role="dialog"
            aria-label={uiLang === "en" ? "Filter by creator" : "按创作者筛选"}
            className="masthead-popover masthead-creators-popover"
          >
            <div className="masthead-creators-header">
              <div className="masthead-creators-search">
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
                  className="masthead-creators-clear"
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
              <div className="masthead-creators-list">
                {filteredAuthors.map((author, index) => (
                  <AuthorListItem
                    key={author.handle}
                    author={author}
                    selected={activeAuthor.toLowerCase() === author.handle.toLowerCase()}
                    uiLang={uiLang}
                    eager={index < 18}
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
        )}
      </div>
    </nav>
  );
}
