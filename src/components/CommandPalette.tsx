import { Bookmark, Heart, ListFilter, Search } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { searchPrompts } from "../lib/dataset";
import { filterSlashCommands, type SlashCommandId } from "../lib/easterEggs";
import {
  formatCompactCount,
  formatPopularityTitle,
  formatPublishDate,
  getItemDescription,
  getItemTitle,
  getPrimaryItemMeta,
  getPrimaryPopularity,
  type UiLang,
} from "../lib/labels";
import type { PromptIndexItem } from "../types/prompt";
import { AuthorAvatar } from "./AuthorAvatar";
import { PixelWalkerSprite } from "./PixelWalkerSprite";

interface CommandPaletteProps {
  open: boolean;
  items: readonly PromptIndexItem[];
  uiLang: UiLang;
  initialQuery: string;
  onClose: () => void;
  onSelect: (slug: string) => void;
  onCommitQuery: (query: string) => void;
  onSlashCommand: (commandId: SlashCommandId) => void;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlighted(text: string, tokens: readonly string[], keyPrefix: string): ReactNode {
  if (tokens.length === 0 || text.length === 0) return text;
  const unique = [...new Set(tokens)].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(unique.map(escapeRegExp).join("|"), "gi");
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start));
    }
    nodes.push(
      <mark key={`${keyPrefix}-m-${matchIndex}`} className="palette-highlight">
        {match[0]}
      </mark>,
    );
    lastIndex = start + match[0].length;
    matchIndex += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes.length > 0 ? nodes : text;
}

export function CommandPalette({
  open,
  items,
  uiLang,
  initialQuery,
  onClose,
  onSelect,
  onCommitQuery,
  onSlashCommand,
}: CommandPaletteProps) {
  const [query, setQuery] = useState(initialQuery);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const isSlashMode = query.trim().startsWith("/");
  const trimmedQuery = query.trim();

  const highlightTokens = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const cleaned = trimmed.startsWith("/") ? trimmed.slice(1).trim() : trimmed;
    return cleaned.split(/\s+/).filter((token) => token.length > 0);
  }, [query]);

  const slashResults = useMemo(
    () => (isSlashMode ? filterSlashCommands(query) : []),
    [isSlashMode, query],
  );

  const promptResults = useMemo(
    () => (isSlashMode ? [] : searchPrompts(items, query, uiLang)),
    [isSlashMode, items, query, uiLang],
  );

  const canCommitToMainList = !isSlashMode && trimmedQuery.length > 0 && promptResults.length > 0;
  const resultCount = isSlashMode ? slashResults.length : promptResults.length;
  const safeActiveIndex = resultCount > 0 ? Math.min(activeIndex, resultCount - 1) : -1;

  useLayoutEffect(() => {
    if (!open) return;
    const inputEl = inputRef.current;
    if (!inputEl) return;
    inputEl.focus({ preventScroll: true });
    if (initialQuery.length > 0) {
      inputEl.select();
    }
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    setActiveIndex(0);
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => (resultCount === 0 ? 0 : (prev + 1) % resultCount));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) => (resultCount === 0 ? 0 : (prev - 1 + resultCount) % resultCount));
        return;
      }
      if (event.key === "Enter") {
        if (document.activeElement !== inputRef.current) return;
        if (event.shiftKey && canCommitToMainList) {
          event.preventDefault();
          onCommitQuery(trimmedQuery);
          return;
        }
        if (safeActiveIndex >= 0) {
          if (isSlashMode) {
            const chosen = slashResults[safeActiveIndex];
            if (chosen) {
              event.preventDefault();
              onSlashCommand(chosen.id);
            }
          } else {
            const chosen = promptResults[safeActiveIndex];
            if (chosen) {
              event.preventDefault();
              onSelect(chosen.slug);
            }
          }
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    open,
    onClose,
    onSelect,
    onCommitQuery,
    onSlashCommand,
    isSlashMode,
    canCommitToMainList,
    trimmedQuery,
    slashResults,
    promptResults,
    resultCount,
    safeActiveIndex,
  ]);

  useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    const container = listRef.current;
    if (!container) return;
    const activeOption = container.querySelector<HTMLElement>(`#palette-option-${safeActiveIndex}`);
    activeOption?.scrollIntoView({ block: "nearest" });
  }, [open, safeActiveIndex]);

  if (!open) return null;

  const activeDescendant = safeActiveIndex >= 0 ? `palette-option-${safeActiveIndex}` : undefined;

  const groupHeading = isSlashMode
    ? uiLang === "en"
      ? "Slash commands"
      : "快捷指令"
    : query.trim().length === 0
      ? uiLang === "en"
        ? "Quick start"
        : "快速开始"
      : uiLang === "en"
        ? `${promptResults.length} ${promptResults.length === 1 ? "match" : "matches"}`
        : `共 ${promptResults.length} 条匹配`;

  return (
    <div className="palette-layer">
      <button
        type="button"
        tabIndex={-1}
        className="palette-backdrop"
        aria-label={uiLang === "en" ? "Close search" : "关闭搜索"}
        onMouseDown={onClose}
        onClick={onClose}
      />
      <div className="palette-positioner">
        <div
          className="palette-surface"
          role="dialog"
          aria-modal="true"
          aria-label={uiLang === "en" ? "Search prompts" : "搜索提示词"}
        >
          <div className="palette-input-row">
            <Search
              size={17}
              strokeWidth={1.9}
              className="palette-search-icon"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls="palette-listbox"
              aria-activedescendant={activeDescendant}
              aria-autocomplete="list"
              aria-label={
                uiLang === "en" ? "Search prompts or slash commands" : "搜索提示词或快捷指令"
              }
              className="palette-input"
              placeholder={
                uiLang === "en"
                  ? "Search prompts, moments, or keywords..."
                  : "搜索提示词、场景或关键词..."
              }
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
            />
            <button
              type="button"
              className="palette-esc-btn"
              onClick={onClose}
              aria-label={uiLang === "en" ? "Close search (Esc)" : "关闭搜索 (Esc)"}
            >
              <span className="palette-esc-desktop">Esc</span>
              <span className="palette-esc-mobile">{uiLang === "en" ? "Close" : "关闭"}</span>
            </button>
          </div>

          <div
            ref={listRef}
            id="palette-listbox"
            role="listbox"
            aria-label={uiLang === "en" ? "Prompt results" : "搜索结果"}
            className="palette-list"
            onWheel={(event) => {
              event.nativeEvent.stopPropagation();
            }}
            onTouchMove={(event) => {
              event.nativeEvent.stopPropagation();
            }}
          >
            {isSlashMode ? (
              slashResults.length > 0 ? (
                <>
                  <div className="palette-group-label tabular-nums">{groupHeading}</div>
                  {slashResults.map((cmd, index) => {
                    const isSelected = index === safeActiveIndex;
                    const labelText = uiLang === "en" ? cmd.labelEn : cmd.labelZh;
                    const descText = uiLang === "en" ? cmd.descEn : cmd.descZh;
                    return (
                      <button
                        key={cmd.id}
                        id={`palette-option-${index}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        tabIndex={-1}
                        className="palette-option"
                        onMouseMove={() => {
                          if (activeIndex !== index) setActiveIndex(index);
                        }}
                        onClick={() => onSlashCommand(cmd.id)}
                      >
                        <span className="palette-option-top">
                          <span className="palette-option-cmd-group">
                            <span className="palette-option-cmd">
                              {renderHighlighted(cmd.command, highlightTokens, `${cmd.id}-c`)}
                            </span>
                            <span className="palette-option-title">
                              {renderHighlighted(labelText, highlightTokens, `${cmd.id}-l`)}
                            </span>
                          </span>
                          <span className="palette-option-meta">
                            {uiLang === "en" ? "Command" : "指令"}
                          </span>
                        </span>
                        <span className="palette-option-desc">
                          {renderHighlighted(descText, highlightTokens, `${cmd.id}-d`)}
                        </span>
                      </button>
                    );
                  })}
                </>
              ) : (
                <div className="palette-empty">
                  <p className="palette-empty-title">
                    {uiLang === "en" ? "Unknown slash command" : "未找到匹配的指令"}
                  </p>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setQuery("/");
                      setActiveIndex(0);
                      inputRef.current?.focus();
                    }}
                  >
                    {uiLang === "en" ? "Show commands" : "查看全部指令"}
                  </button>
                </div>
              )
            ) : promptResults.length > 0 ? (
              <>
                {canCommitToMainList && (
                  <button
                    type="button"
                    tabIndex={-1}
                    className="palette-commit-row tabular-nums"
                    onClick={() => onCommitQuery(trimmedQuery)}
                  >
                    <span className="palette-commit-left">
                      <ListFilter size={14} strokeWidth={2} aria-hidden="true" />
                      <span>
                        {uiLang === "en"
                          ? `Filter main list (${promptResults.length} ${promptResults.length === 1 ? "match" : "matches"})`
                          : `在主列表中筛选全部 ${promptResults.length} 条匹配`}
                      </span>
                    </span>
                    <kbd className="palette-kbd palette-commit-kbd">⇧↵</kbd>
                  </button>
                )}
                <div className="palette-group-label tabular-nums">{groupHeading}</div>
                {promptResults.map((item, index) => {
                  const isSelected = index === safeActiveIndex;
                  const counterpartLang = uiLang === "zh" ? "en" : "zh";
                  const publishDate = formatPublishDate(item.publishedAt);
                  const primarySource = item.sources[0];
                  const popularity = getPrimaryPopularity(item);
                  const popularityTitle = popularity
                    ? formatPopularityTitle(popularity.likes, popularity.bookmarks, uiLang)
                    : "";
                  const titleText = getItemTitle(item, uiLang);
                  const subTitleText = getItemTitle(item, counterpartLang);
                  const descText = getItemDescription(item, uiLang);
                  return (
                    <button
                      key={item.slug}
                      id={`palette-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      tabIndex={-1}
                      className="palette-option"
                      onMouseMove={() => {
                        if (activeIndex !== index) setActiveIndex(index);
                      }}
                      onClick={() => onSelect(item.slug)}
                    >
                      <span className="palette-option-top">
                        <span className="palette-option-title">
                          {renderHighlighted(titleText, highlightTokens, `${item.slug}-t`)}
                        </span>
                        <span className="palette-option-meta">
                          {publishDate && (
                            <time
                              className="palette-option-date tabular-nums"
                              dateTime={item.publishedAt}
                            >
                              {publishDate}
                            </time>
                          )}
                          <span>{getPrimaryItemMeta(item, uiLang)}</span>
                          {popularity && (
                            <span
                              className="palette-option-heat tabular-nums"
                              data-hot={popularity.isHot ? "true" : "false"}
                              data-heat-tier={popularity.tier}
                              title={popularityTitle}
                            >
                              {popularity.bookmarks >= popularity.likes ? (
                                <>
                                  <Bookmark
                                    size={11}
                                    strokeWidth={1.9}
                                    className="heat-icon"
                                    aria-hidden="true"
                                  />
                                  <span>{formatCompactCount(popularity.bookmarks)}</span>
                                </>
                              ) : (
                                <>
                                  <Heart
                                    size={11}
                                    strokeWidth={1.9}
                                    className="heat-icon"
                                    aria-hidden="true"
                                  />
                                  <span>{formatCompactCount(popularity.likes)}</span>
                                </>
                              )}
                            </span>
                          )}
                          {primarySource && (
                            <span className="palette-option-author">
                              <AuthorAvatar
                                src={primarySource.authorAvatar}
                                name={primarySource.authorName}
                                handle={primarySource.authorHandle}
                                size={16}
                                eager={true}
                              />
                              <span className="palette-option-handle">
                                @{primarySource.authorHandle}
                              </span>
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="palette-option-sub">
                        {renderHighlighted(subTitleText, highlightTokens, `${item.slug}-s`)}
                      </span>
                      <span className="palette-option-desc">
                        {renderHighlighted(descText, highlightTokens, `${item.slug}-d`)}
                      </span>
                    </button>
                  );
                })}
              </>
            ) : (
              <div className="palette-empty">
                <PixelWalkerSprite curious={true} className="empty-walker-sprite" />
                <p className="palette-empty-title">
                  {uiLang === "en" ? "No matching prompts" : "未找到匹配提示词"}
                </p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setQuery("");
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                >
                  {uiLang === "en" ? "Clear search" : "清空搜索"}
                </button>
              </div>
            )}
          </div>

          <div className="palette-kbd-bar" aria-hidden="true">
            <span className="palette-kbd-item">
              <kbd className="palette-kbd">↑↓</kbd>
              <span>{uiLang === "en" ? "Navigate" : "选择"}</span>
            </span>
            <span className="palette-kbd-item">
              <kbd className="palette-kbd">↵</kbd>
              <span>{uiLang === "en" ? "Open" : "打开"}</span>
            </span>
            {canCommitToMainList && (
              <span className="palette-kbd-item">
                <kbd className="palette-kbd">⇧↵</kbd>
                <span>{uiLang === "en" ? "Filter list" : "筛选主列表"}</span>
              </span>
            )}
            <span className="palette-kbd-item">
              <kbd className="palette-kbd">Esc</kbd>
              <span>{uiLang === "en" ? "Close" : "关闭"}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
