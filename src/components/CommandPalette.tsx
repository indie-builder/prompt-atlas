import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchPrompts } from "../lib/dataset";
import {
  getItemDescription,
  getItemTitle,
  getPrimaryItemMeta,
  type UiLang,
} from "../lib/labels";
import type { PromptItem } from "../types/prompt";

interface CommandPaletteProps {
  open: boolean;
  items: readonly PromptItem[];
  uiLang: UiLang;
  onClose: () => void;
  onSelect: (slug: string) => void;
}

export function CommandPalette({
  open,
  items,
  uiLang,
  onClose,
  onSelect,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const results = useMemo(
    () => searchPrompts(items, query, uiLang),
    [items, query, uiLang],
  );
  const safeActiveIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : -1;

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) =>
          results.length === 0 ? 0 : (prev - 1 + results.length) % results.length,
        );
        return;
      }
      if (event.key === "Enter" && safeActiveIndex >= 0) {
        const chosen = results[safeActiveIndex];
        if (chosen) {
          event.preventDefault();
          onSelect(chosen.slug);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, onSelect, results, safeActiveIndex]);

  useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    const container = listRef.current;
    if (!container) return;
    const activeOption = container.querySelector<HTMLElement>(
      `#palette-option-${safeActiveIndex}`,
    );
    activeOption?.scrollIntoView({ block: "nearest" });
  }, [open, safeActiveIndex]);

  if (!open) return null;

  const activeDescendant =
    safeActiveIndex >= 0 ? `palette-option-${safeActiveIndex}` : undefined;

  const groupHeading =
    query.trim().length === 0
      ? uiLang === "en"
        ? "Quick start"
        : "快速开始"
      : uiLang === "en"
        ? `${results.length} ${results.length === 1 ? "match" : "matches"}`
        : `共 ${results.length} 条匹配`;

  return (
    <div
      className="palette-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="palette-surface"
        role="dialog"
        aria-modal="true"
        aria-label={uiLang === "en" ? "Search prompts" : "搜索提示词"}
      >
        <div className="palette-input-row">
          <Search size={17} strokeWidth={1.9} className="palette-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-listbox"
            aria-activedescendant={activeDescendant}
            aria-autocomplete="list"
            className="palette-input"
            placeholder={
              uiLang === "en"
                ? "Search prompts, moments, or keywords..."
                : "搜索提示词、场景或关键词..."
            }
            enterKeyHint="search"
            autoComplete="off"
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
            aria-label={uiLang === "en" ? "Close search" : "按 Esc 关闭"}
          >
            <span className="palette-esc-desktop">
              {uiLang === "en" ? "Esc" : "按 Esc 关闭"}
            </span>
            <span className="palette-esc-mobile">
              {uiLang === "en" ? "Close" : "关闭"}
            </span>
          </button>
        </div>

        <div
          ref={listRef}
          id="palette-listbox"
          role="listbox"
          aria-label={uiLang === "en" ? "Prompt results" : "搜索结果"}
          className="palette-list"
        >
          {results.length > 0 ? (
            <>
              <div className="palette-group-label tabular-nums">{groupHeading}</div>
              {results.map((item, index) => {
                const isSelected = index === safeActiveIndex;
                const counterpartLang = uiLang === "zh" ? "en" : "zh";
                return (
                  <button
                    key={item.slug}
                    id={`palette-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className="palette-option"
                    onMouseMove={() => {
                      if (activeIndex !== index) setActiveIndex(index);
                    }}
                    onClick={() => onSelect(item.slug)}
                  >
                    <span className="palette-option-top">
                      <span className="palette-option-title">
                        {getItemTitle(item, uiLang)}
                      </span>
                      <span className="palette-option-meta">
                        {getPrimaryItemMeta(item, uiLang)}
                      </span>
                    </span>
                    <span className="palette-option-sub">
                      {getItemTitle(item, counterpartLang)}
                    </span>
                    <span className="palette-option-desc">
                      {getItemDescription(item, uiLang)}
                    </span>
                  </button>
                );
              })}
            </>
          ) : (
            <div className="palette-empty">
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
                {uiLang === "en" ? "Clear filters" : "清空筛选"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
