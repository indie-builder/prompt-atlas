import "../styles/reader.css";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { copyText } from "../lib/clipboard";
import { promptBySlug } from "../lib/dataset";
import { formatCopyToastMessage } from "../lib/easterEggs";
import {
  buildBilingualPairs,
  extractExtraPatternMarkdown,
  formatPublishDate,
  formatPublishDateTitle,
  getItemTitle,
  getOriginLanguage,
  substituteTemplate,
  type UiLang,
} from "../lib/labels";
import type { PromptBlock, PromptItem } from "../types/prompt";
import { MarkdownContent } from "./MarkdownContent";
import { ReaderActions } from "./reader/ReaderActions";
import { ReaderHeader } from "./reader/ReaderHeader";
import { ReaderTemplate, type ReaderViewMode } from "./reader/ReaderTemplate";

interface PromptReaderProps {
  item: PromptItem | null;
  uiLang: UiLang;
  escapeDisabled: boolean;
  onClose: () => void;
  onSelectSlug: (slug: string) => void;
}

const DESKTOP_MEDIA = "(min-width: 768px)";
const DIALOG_EXIT_MS = 160;

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return window.matchMedia(DESKTOP_MEDIA).matches;
  });

  useEffect(() => {
    const query = window.matchMedia(DESKTOP_MEDIA);
    function handleChange(event: MediaQueryListEvent) {
      setIsDesktop(event.matches);
    }
    setIsDesktop(query.matches);
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);

  return isDesktop;
}

interface ReaderSessionProps {
  item: PromptItem;
  uiLang: UiLang;
  viewMode: ReaderViewMode;
  onViewModeChange: (mode: ReaderViewMode) => void;
  onClose: () => void;
  onSelectSlug: (slug: string) => void;
  isDrawer: boolean;
}

function PromptReaderSession({
  item,
  uiLang,
  viewMode,
  onViewModeChange,
  onClose,
  onSelectSlug,
  isDrawer,
}: ReaderSessionProps) {
  const pairs = useMemo(() => buildBilingualPairs(item.promptBlocks), [item.promptBlocks]);
  const [activePairIndex, setActivePairIndex] = useState(0);
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
    if (!isDrawer) {
      closeButtonRef.current?.focus();
    }
  }, [isDrawer]);

  const activePair = pairs[activePairIndex] ?? pairs[0] ?? null;
  const hasBothLanguages = Boolean(activePair?.en && activePair?.zh);
  const originLang = activePair ? activePair.originalLanguage : getOriginLanguage(item);

  const effectiveMode: ReaderViewMode = hasBothLanguages ? viewMode : activePair?.en ? "en" : "zh";

  const activeSingleBlock: PromptBlock | null = activePair
    ? effectiveMode === "en"
      ? (activePair.en ?? activePair.zh)
      : effectiveMode === "zh"
        ? (activePair.zh ?? activePair.en)
        : originLang === "en"
          ? (activePair.en ?? activePair.zh)
          : (activePair.zh ?? activePair.en)
    : null;

  const counterpartSingleBlock: PromptBlock | null =
    activePair && effectiveMode !== "bilingual"
      ? activeSingleBlock?.language === "en"
        ? activePair.zh
        : activePair.en
      : null;

  const primaryCopyBlock: PromptBlock | null = activeSingleBlock;

  const resolvedPayload = useMemo(
    () =>
      primaryCopyBlock
        ? substituteTemplate(primaryCopyBlock.content, variableValues)
        : item.bodyMarkdown,
    [primaryCopyBlock, variableValues, item.bodyMarkdown],
  );

  const activeVariables = useMemo(() => {
    if (!activePair) return [];
    const combined =
      effectiveMode === "bilingual"
        ? [...(activePair.en?.variables ?? []), ...(activePair.zh?.variables ?? [])]
        : (activeSingleBlock?.variables ?? []);
    return [...new Set(combined)];
  }, [activePair, effectiveMode, activeSingleBlock]);

  const extraPatternMarkdown = useMemo(
    () => (activePair ? extractExtraPatternMarkdown(item.bodyMarkdown) : ""),
    [activePair, item.bodyMarkdown],
  );

  const relatedItems = useMemo(
    () =>
      item.relatedSlugs
        .map((slug) => promptBySlug.get(slug))
        .filter((entry): entry is PromptItem => entry !== undefined && entry.slug !== item.slug),
    [item.relatedSlugs, item.slug],
  );

  async function copyBlockWithToast(block: PromptBlock): Promise<boolean> {
    const payload = substituteTemplate(block.content, variableValues);
    const ok = await copyText(payload);
    if (ok) {
      const baseMessage =
        uiLang === "en"
          ? block.language === "en"
            ? "English prompt copied"
            : "Chinese prompt copied"
          : block.language === "en"
            ? "已复制 English 原文"
            : "已复制中文提示词";
      toast.success(formatCopyToastMessage(item.slug, baseMessage, uiLang), {
        id: "copy-prompt",
      });
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
      });
    }
    return ok;
  }

  async function handleCopyPrimary(): Promise<boolean> {
    if (primaryCopyBlock) {
      return copyBlockWithToast(primaryCopyBlock);
    }
    const ok = await copyText(resolvedPayload);
    if (ok) {
      const baseMessage = uiLang === "en" ? "Markdown copied" : "已复制 Markdown";
      toast.success(formatCopyToastMessage(item.slug, baseMessage, uiLang), {
        id: "copy-prompt",
      });
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
      });
    }
    return ok;
  }

  async function handleCopyShareLink(): Promise<boolean> {
    const shareUrl = `${window.location.origin}${window.location.pathname}?prompt=${encodeURIComponent(item.slug)}`;
    const ok = await copyText(shareUrl);
    if (ok) {
      toast.success(uiLang === "en" ? "Share link copied" : "链接已复制", {
        id: "share-link",
      });
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
      });
    }
    return ok;
  }

  const primaryIdleLabel = primaryCopyBlock
    ? primaryCopyBlock.language === "en"
      ? uiLang === "en"
        ? "Copy English Prompt"
        : "复制英文提示词"
      : uiLang === "en"
        ? "Copy Chinese Prompt"
        : "复制中文提示词"
    : uiLang === "en"
      ? "Copy Markdown"
      : "复制 Markdown";

  const primaryCopiedLabel = uiLang === "en" ? "Copied" : "已复制";

  return (
    <>
      <ReaderHeader
        item={item}
        uiLang={uiLang}
        originLang={originLang}
        isDrawer={isDrawer}
        closeButtonRef={closeButtonRef}
        onClose={onClose}
      />

      <div ref={bodyRef} className="reader-body">
        {activePair ? (
          <ReaderTemplate
            item={item}
            uiLang={uiLang}
            pairs={pairs}
            activePairIndex={activePairIndex}
            activePair={activePair}
            hasBothLanguages={hasBothLanguages}
            originLang={originLang}
            effectiveMode={effectiveMode}
            activeSingleBlock={activeSingleBlock}
            counterpartSingleBlock={counterpartSingleBlock}
            activeVariables={activeVariables}
            variableValues={variableValues}
            onViewModeChange={onViewModeChange}
            onActivePairChange={setActivePairIndex}
            onVariableChange={(name, nextValue) =>
              setVariableValues((prev) => ({ ...prev, [name]: nextValue }))
            }
            onClearVariables={() => setVariableValues({})}
            onCopyBlock={copyBlockWithToast}
          />
        ) : (
          <MarkdownContent markdown={item.bodyMarkdown} onSelectSlug={onSelectSlug} />
        )}

        {activePair && item.triggerScene && (
          <section className="context-section">
            <h3 className="section-label">{uiLang === "en" ? "When to use" : "触发场景"}</h3>
            <p className="context-text">{item.triggerScene}</p>
          </section>
        )}

        {activePair && extraPatternMarkdown.length > 0 && (
          <MarkdownContent markdown={extraPatternMarkdown} onSelectSlug={onSelectSlug} />
        )}

        {(relatedItems.length > 0 || item.sources.length > 0) && (
          <div className="reader-links-section">
            {relatedItems.length > 0 && (
              <div className="context-section">
                <h3 className="section-label">{uiLang === "en" ? "Related" : "相关推荐"}</h3>
                <div className="related-chips">
                  {relatedItems.map((related) => (
                    <button
                      key={related.slug}
                      type="button"
                      className="related-chip"
                      onClick={() => onSelectSlug(related.slug)}
                    >
                      {getItemTitle(related, uiLang)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {item.sources.length > 0 && (
              <div className="context-section">
                <h3 className="section-label">{uiLang === "en" ? "Source" : "原始出处"}</h3>
                <div className="sources-list">
                  {item.sources.map((source) => {
                    const sourceDate = formatPublishDate(source.publishedAt);
                    const sourceDateTitle = formatPublishDateTitle(source.publishedAt, uiLang);
                    return (
                      <a
                        key={source.id}
                        href={source.xUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="source-link"
                      >
                        <span className="source-handle">@{source.authorHandle}</span>
                        <span className="source-author-name">{source.authorName}</span>
                        {sourceDate && (
                          <time
                            className="source-date tabular-nums"
                            dateTime={source.publishedAt}
                            title={sourceDateTitle}
                          >
                            {sourceDate}
                          </time>
                        )}
                        <ArrowUpRight size={14} strokeWidth={1.9} aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ReaderActions
        slug={item.slug}
        blockKey={primaryCopyBlock?.id ?? "markdown"}
        uiLang={uiLang}
        primaryIdleLabel={primaryIdleLabel}
        primaryCopiedLabel={primaryCopiedLabel}
        onCopyShareLink={handleCopyShareLink}
        onCopyPrimary={handleCopyPrimary}
      />
    </>
  );
}

export function PromptReader({
  item,
  uiLang,
  escapeDisabled,
  onClose,
  onSelectSlug,
}: PromptReaderProps) {
  const isDesktop = useIsDesktop();
  const [viewMode, setViewMode] = useState<ReaderViewMode>(() =>
    item ? getOriginLanguage(item) : "en",
  );
  const [renderedItem, setRenderedItem] = useState<PromptItem | null>(item);
  const [closing, setClosing] = useState(false);
  const [prevItemSlug, setPrevItemSlug] = useState<string | null>(item?.slug ?? null);
  const exitTimerRef = useRef<number | null>(null);

  const currentSlug = item?.slug ?? null;
  if (prevItemSlug !== currentSlug) {
    setPrevItemSlug(currentSlug);
    if (item) {
      setViewMode(getOriginLanguage(item));
      setRenderedItem(item);
      setClosing(false);
    }
  }

  useEffect(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (item !== null) {
      setRenderedItem(item);
      setClosing(false);
      return;
    }
    if (!isDesktop) {
      setRenderedItem(null);
      setClosing(false);
      return;
    }
    setClosing(true);
    exitTimerRef.current = window.setTimeout(() => {
      setRenderedItem(null);
      setClosing(false);
      exitTimerRef.current = null;
    }, DIALOG_EXIT_MS);
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [item, isDesktop]);

  useEffect(() => {
    if (!item || !isDesktop) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (escapeDisabled) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [item, isDesktop, escapeDisabled, onClose]);

  const activeDialogItem = item ?? renderedItem;
  const isWideDialog = Boolean(
    activeDialogItem && activeDialogItem.promptBlocks.length > 1 && viewMode === "bilingual",
  );

  if (!isDesktop) {
    return (
      <Drawer.Root
        open={item !== null}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="vaul-overlay" />
          <Drawer.Content className="vaul-content">
            <div className="sheet-handle-zone">
              <div className="drag-handle" aria-hidden="true" />
            </div>
            {item && (
              <PromptReaderSession
                key={item.slug}
                item={item}
                uiLang={uiLang}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                onClose={onClose}
                onSelectSlug={onSelectSlug}
                isDrawer={true}
              />
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  if (!activeDialogItem) return null;

  const dialogState = closing ? "closing" : "open";

  function handleRequestClose() {
    if (item !== null && !closing) {
      onClose();
    }
  }

  return (
    <div>
      <button
        type="button"
        tabIndex={-1}
        className="dialog-backdrop"
        data-state={dialogState}
        aria-label={uiLang === "en" ? "Close prompt" : "关闭提示词"}
        onClick={handleRequestClose}
      />
      <div className="dialog-positioner">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="prompt-reader-title"
          data-state={dialogState}
          className={isWideDialog ? "dialog-surface dialog-surface-wide" : "dialog-surface"}
        >
          <PromptReaderSession
            key={activeDialogItem.slug}
            item={activeDialogItem}
            uiLang={uiLang}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onClose={handleRequestClose}
            onSelectSlug={onSelectSlug}
            isDrawer={false}
          />
        </div>
      </div>
    </div>
  );
}
