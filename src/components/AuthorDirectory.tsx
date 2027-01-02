import { ArrowUpRight, Bookmark, ChevronDown, Heart, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AuthorProfile } from "../lib/dataset";
import { formatCompactCount, formatPopularityTitle, type UiLang } from "../lib/labels";
import { AuthorAvatar } from "./AuthorAvatar";
import { PixelWalkerSprite } from "./PixelWalkerSprite";

const INITIAL_VISIBLE_AUTHORS = 8;

export function filterAuthors(
  authors: readonly AuthorProfile[],
  query: string,
): readonly AuthorProfile[] {
  const trimmed = query.trim().toLowerCase().replace(/^@/, "");
  if (trimmed.length === 0) return authors;
  return authors.filter(
    (author) =>
      author.handle.toLowerCase().includes(trimmed) || author.name.toLowerCase().includes(trimmed),
  );
}

interface AuthorListItemProps {
  author: AuthorProfile;
  selected: boolean;
  uiLang: UiLang;
  eager: boolean;
  onSelect: (handle: string) => void;
}

export function AuthorListItem({ author, selected, uiLang, eager, onSelect }: AuthorListItemProps) {
  const isHot = author.totalBookmarks >= 10_000 || author.totalLikes >= 10_000;
  const popTitle = formatPopularityTitle(author.totalLikes, author.totalBookmarks, uiLang);
  const countLabel =
    uiLang === "en"
      ? `${author.promptCount} ${author.promptCount === 1 ? "prompt" : "prompts"}`
      : `${author.promptCount} 条`;

  return (
    <button
      type="button"
      className="author-dir-item"
      aria-pressed={selected}
      data-active={selected ? "true" : "false"}
      title={popTitle ? `${author.name} (@${author.handle}) · ${popTitle}` : author.name}
      onClick={() => onSelect(selected ? "all" : author.handle)}
    >
      <AuthorAvatar
        src={author.avatar}
        name={author.name}
        handle={author.handle}
        size={24}
        eager={eager}
      />
      <span className="author-dir-body">
        <span className="author-dir-top">
          <span className="author-dir-name">{author.name}</span>
          <span className="author-dir-count tabular-nums">{countLabel}</span>
        </span>
        <span className="author-dir-sub">
          <span className="author-dir-handle">@{author.handle}</span>
          {(author.totalBookmarks > 0 || author.totalLikes > 0) && (
            <span
              className="author-dir-heat tabular-nums"
              data-hot={isHot ? "true" : "false"}
              aria-hidden="true"
            >
              {author.totalLikes > 0 && (
                <span className="heat-metric">
                  <Heart size={11} strokeWidth={1.9} className="heat-icon" />
                  <span>{formatCompactCount(author.totalLikes)}</span>
                </span>
              )}
              {author.totalBookmarks > 0 && (
                <span className="heat-metric">
                  <Bookmark size={11} strokeWidth={1.9} className="heat-icon" />
                  <span>{formatCompactCount(author.totalBookmarks)}</span>
                </span>
              )}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

interface AuthorDirectoryProps {
  open: boolean;
  authors: readonly AuthorProfile[];
  activeAuthor: string;
  uiLang: UiLang;
  onSelectAuthor: (handle: string) => void;
  onClose: (restoreFocus?: boolean) => void;
}

export function AuthorDirectory({
  open,
  authors,
  activeAuthor,
  uiLang,
  onSelectAuthor,
  onClose,
}: AuthorDirectoryProps) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const panelRef = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (panel) {
      panel.inert = !open;
    }
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    if (!open) {
      resetTimerRef.current = window.setTimeout(() => {
        setQuery("");
        setExpanded(false);
        resetTimerRef.current = null;
      }, 180);
      return;
    }
    const panelInput = inputRef.current;
    if (panelInput && window.matchMedia("(min-width: 768px) and (pointer: fine)").matches) {
      panelInput.focus();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const filteredAuthors = useMemo(() => filterAuthors(authors, query), [authors, query]);

  const isFiltered = query.trim().length > 0;
  const canToggleExpand = !isFiltered && filteredAuthors.length > INITIAL_VISIBLE_AUTHORS;

  const visibleAuthors = useMemo(() => {
    if (isFiltered || expanded || filteredAuthors.length <= INITIAL_VISIBLE_AUTHORS) {
      return filteredAuthors;
    }
    const initial = filteredAuthors.slice(0, INITIAL_VISIBLE_AUTHORS);
    if (activeAuthor === "all") return initial;
    const activeLower = activeAuthor.toLowerCase();
    if (initial.some((author) => author.handle.toLowerCase() === activeLower)) {
      return initial;
    }
    const activeMatch = filteredAuthors.find(
      (author) => author.handle.toLowerCase() === activeLower,
    );
    if (!activeMatch) return initial;
    return [...initial.slice(0, INITIAL_VISIBLE_AUTHORS - 1), activeMatch];
  }, [filteredAuthors, isFiltered, expanded, activeAuthor]);

  return (
    <section
      ref={panelRef}
      id="author-directory-panel"
      className="author-directory"
      data-open={open ? "true" : "false"}
      aria-hidden={!open}
      aria-label={uiLang === "en" ? "Creators directory" : "创作者目录"}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          event.stopPropagation();
          onClose(true);
        }
      }}
    >
      <div className="author-directory-collapse">
        <div className="author-directory-card">
          <div className="author-directory-header">
            <div className="author-directory-heading">
              <h2 className="author-directory-title">{uiLang === "en" ? "Creators" : "创作者"}</h2>
              <span className="author-directory-count tabular-nums">
                {isFiltered ? `${filteredAuthors.length} / ${authors.length}` : authors.length}
              </span>
            </div>

            <div className="author-directory-tools">
              <div className="author-search-wrap">
                <Search
                  size={14}
                  strokeWidth={1.9}
                  className="author-search-icon"
                  aria-hidden="true"
                />
                <input
                  ref={inputRef}
                  type="text"
                  className="author-search-input"
                  placeholder={uiLang === "en" ? "Filter creators..." : "搜索创作者..."}
                  aria-label={uiLang === "en" ? "Filter creators" : "搜索创作者"}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  enterKeyHint="search"
                  spellCheck={false}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {isFiltered && (
                  <button
                    type="button"
                    className="author-search-clear"
                    aria-label={uiLang === "en" ? "Clear creator search" : "清空创作者搜索"}
                    onClick={() => {
                      setQuery("");
                      inputRef.current?.focus();
                    }}
                  >
                    <X size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                className="author-directory-close"
                aria-label={uiLang === "en" ? "Close creators directory" : "收起创作者目录"}
                onClick={() => onClose(true)}
              >
                <X size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>

          {visibleAuthors.length > 0 ? (
            <>
              <div
                className="author-directory-grid"
                data-scrollable-grid={expanded || isFiltered ? "true" : "false"}
              >
                {visibleAuthors.map((author, index) => (
                  <AuthorListItem
                    key={author.handle}
                    author={author}
                    selected={activeAuthor.toLowerCase() === author.handle.toLowerCase()}
                    uiLang={uiLang}
                    eager={open && index < 24}
                    onSelect={onSelectAuthor}
                  />
                ))}
              </div>
              {canToggleExpand && (
                <div className="author-directory-footer">
                  <button
                    type="button"
                    className="author-directory-expand-btn"
                    aria-expanded={expanded}
                    onClick={() => setExpanded((prev) => !prev)}
                  >
                    <span>
                      {expanded
                        ? uiLang === "en"
                          ? "Show less"
                          : "收起"
                        : uiLang === "en"
                          ? `Show all ${authors.length} creators`
                          : `展开全部 ${authors.length} 位创作者`}
                    </span>
                    <ChevronDown
                      size={14}
                      strokeWidth={1.9}
                      className="author-directory-expand-chevron"
                      data-expanded={expanded ? "true" : "false"}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="author-directory-empty">
              <PixelWalkerSprite curious={true} className="empty-walker-sprite" />
              <span>{uiLang === "en" ? "No matching creators" : "未找到匹配的创作者"}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

interface AuthorSpotlightProps {
  author: AuthorProfile;
  visibleCount: number;
  uiLang: UiLang;
  onClear: () => void;
}

export function AuthorSpotlight({ author, visibleCount, uiLang, onClear }: AuthorSpotlightProps) {
  const isHot = author.totalBookmarks >= 10_000 || author.totalLikes >= 10_000;
  const heatTitle = formatPopularityTitle(author.totalLikes, author.totalBookmarks, uiLang);
  const countText =
    visibleCount !== author.promptCount
      ? uiLang === "en"
        ? `Showing ${visibleCount} of ${author.promptCount}`
        : `显示 ${visibleCount} / ${author.promptCount} 条`
      : uiLang === "en"
        ? `${author.promptCount} ${author.promptCount === 1 ? "prompt" : "prompts"}`
        : `${author.promptCount} 条提示词`;

  return (
    <section
      className="author-spotlight"
      aria-label={
        uiLang === "en" ? `Creator spotlight: ${author.name}` : `创作者聚焦：${author.name}`
      }
    >
      <div className="author-spotlight-main">
        <AuthorAvatar
          src={author.avatar}
          name={author.name}
          handle={author.handle}
          size={44}
          eager={true}
        />
        <div className="author-spotlight-copy">
          <div className="author-spotlight-identity">
            <h2 className="author-spotlight-name">{author.name}</h2>
            <span className="author-spotlight-handle">@{author.handle}</span>
          </div>
          <div className="author-spotlight-stats tabular-nums">
            <span>{countText}</span>
            {(author.totalLikes > 0 || author.totalBookmarks > 0) && (
              <span
                className="author-spotlight-heat"
                data-hot={isHot ? "true" : "false"}
                title={heatTitle}
              >
                <span className="sr-only">{heatTitle}</span>
                {author.totalLikes > 0 && (
                  <span className="heat-metric" aria-hidden="true">
                    <Heart size={13} strokeWidth={1.9} className="heat-icon" />
                    <span>{formatCompactCount(author.totalLikes)}</span>
                  </span>
                )}
                {author.totalBookmarks > 0 && (
                  <span className="heat-metric" aria-hidden="true">
                    <Bookmark size={13} strokeWidth={1.9} className="heat-icon" />
                    <span>{formatCompactCount(author.totalBookmarks)}</span>
                  </span>
                )}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="author-spotlight-actions">
        <a
          href={author.xProfileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary author-spotlight-link"
        >
          <span>{uiLang === "en" ? "X Profile" : "X 主页"}</span>
          <ArrowUpRight size={14} strokeWidth={1.9} aria-hidden="true" />
        </a>
        <button type="button" className="btn-secondary author-spotlight-clear" onClick={onClear}>
          {uiLang === "en" ? "All creators" : "全部创作者"}
        </button>
      </div>
    </section>
  );
}
