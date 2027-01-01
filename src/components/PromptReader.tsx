import "../styles/reader.css";
import { ArrowUpRight, Bookmark, Heart } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { copyText } from "../lib/clipboard";
import { promptBySlug } from "../lib/dataset";
import { formatCopyToastMessage } from "../lib/easterEggs";
import {
  buildBilingualPairs,
  extractExtraPatternMarkdown,
  formatCompactCount,
  formatPopularityTitle,
  formatPublishDate,
  formatPublishDateTitle,
  getHeatTier,
  getItemTitle,
  getOriginLanguage,
  substituteTemplate,
  type UiLang,
} from "../lib/labels";
import {
  clearSessionVariables,
  resolveInitialVariables,
  writeSessionVariable,
} from "../lib/variableMemory";
import type { PromptBlock, PromptItem } from "../types/prompt";
import { AuthorAvatar } from "./AuthorAvatar";
import { MarkdownContent } from "./MarkdownContent";
import { ReaderActions } from "./reader/ReaderActions";
import { ReaderHeader } from "./reader/ReaderHeader";
import { ReaderTemplate, type ReaderViewMode } from "./reader/ReaderTemplate";

export type ReaderNavDirection = "prev" | "next" | null;

interface PromptReaderProps {
  item: PromptItem | null;
  uiLang: UiLang;
  initialVariant: number;
  initialUrlVars: Readonly<Record<string, string>>;
  isSaved: boolean;
  escapeDisabled: boolean;
  currentIndex: number;
  totalCount: number;
  navDirection: ReaderNavDirection;
  onToggleBookmark: (slug: string) => void;
  onSelectAuthor: (handle: string) => void;
  onStep: (direction: "prev" | "next") => void;
  onClose: () => void;
  onSelectSlug: (slug: string) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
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
  initialVariant: number;
  initialUrlVars: Readonly<Record<string, string>>;
  isSaved: boolean;
  currentIndex: number;
  totalCount: number;
  navDirection: ReaderNavDirection;
  viewMode: ReaderViewMode;
  onViewModeChange: (mode: ReaderViewMode) => void;
  onToggleBookmark: (slug: string) => void;
  onSelectAuthor: (handle: string) => void;
  onStep: (direction: "prev" | "next") => void;
  onClose: () => void;
  onSelectSlug: (slug: string) => void;
  isDrawer: boolean;
}

function PromptReaderSession({
  item,
  uiLang,
  initialVariant,
  initialUrlVars,
  isSaved,
  currentIndex,
  totalCount,
  navDirection,
  viewMode,
  onViewModeChange,
  onToggleBookmark,
  onSelectAuthor,
  onStep,
  onClose,
  onSelectSlug,
  isDrawer,
}: ReaderSessionProps) {
  const pairs = useMemo(() => buildBilingualPairs(item.promptBlocks), [item.promptBlocks]);
  const declaredVarNames = useMemo(
    () => item.variables.map((variable) => variable.name),
    [item.variables],
  );
  const [activePairIndex, setActivePairIndex] = useState(() =>
    pairs.length > 0 ? Math.max(0, Math.min(initialVariant, pairs.length - 1)) : 0,
  );
  const [variableValues, setVariableValues] = useState<Record<string, string>>(() =>
    resolveInitialVariables(declaredVarNames, initialUrlVars),
  );
  const [exportingPng, setExportingPng] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
    if (!isDrawer) {
      if (navDirection === null) {
        closeButtonRef.current?.focus();
      } else {
        bodyRef.current?.focus({ preventScroll: true });
      }
    }
  }, [isDrawer, navDirection]);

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

  const activeVariables = useMemo(() => {
    if (!activePair) return [];
    const combined =
      effectiveMode === "bilingual"
        ? [...(activePair.en?.variables ?? []), ...(activePair.zh?.variables ?? [])]
        : (activeSingleBlock?.variables ?? []);
    return [...new Set(combined)];
  }, [activePair, effectiveMode, activeSingleBlock]);

  const hasAnyFilledValue = activeVariables.some(
    (name) => (variableValues[name] ?? "").trim().length > 0,
  );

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

  function handleVariableChange(name: string, nextValue: string) {
    setVariableValues((prev) => ({ ...prev, [name]: nextValue }));
    writeSessionVariable(name, nextValue);
  }

  function handleClearVariables() {
    const snapshot: Record<string, string> = {};
    declaredVarNames.forEach((name) => {
      const existing = variableValues[name];
      if (existing && existing.length > 0) {
        snapshot[name] = existing;
      }
    });
    setVariableValues({});
    clearSessionVariables(declaredVarNames);
    if (Object.keys(snapshot).length === 0) return;

    toast(uiLang === "en" ? "Variables cleared" : "已清空变量", {
      id: "clear-vars",
      duration: 4000,
      action: {
        label: uiLang === "en" ? "Undo" : "撤销",
        onClick: () => {
          setVariableValues((prev) => ({ ...prev, ...snapshot }));
          Object.entries(snapshot).forEach(([name, value]) => {
            writeSessionVariable(name, value);
          });
        },
      },
    });
  }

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
    const ok = await copyText(item.bodyMarkdown);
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

  async function handleCopyParameterizedLink(): Promise<boolean> {
    const params = new URLSearchParams();
    params.set("prompt", item.slug);
    if (activePairIndex > 0) {
      params.set("variant", String(activePairIndex));
    }
    activeVariables.forEach((name) => {
      const val = (variableValues[name] ?? "").trim();
      if (val.length > 0) {
        params.set(`v.${name}`, val);
      }
    });
    const shareUrl = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    const ok = await copyText(shareUrl);
    if (ok) {
      toast.success(uiLang === "en" ? "Parameterized link copied" : "已复制带参分享链接", {
        id: "share-link-params",
      });
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
      });
    }
    return ok;
  }

  async function handleExportPng(): Promise<void> {
    if (exportingPng) return;
    setExportingPng(true);
    const exportTask = (async () => {
      const { exportSpecimenPng } = await import("../lib/exportSpecimen");
      const ok = await exportSpecimenPng({
        item,
        block: primaryCopyBlock,
        variableValues,
        uiLang,
        activePairTitle: activePair?.title ?? null,
      });
      if (!ok) {
        throw new Error("PNG export failed");
      }
    })();

    toast.promise(exportTask, {
      id: "export-png",
      loading: uiLang === "en" ? "Rendering 2x specimen PNG..." : "正在生成 2x 标本图…",
      success: uiLang === "en" ? "Specimen PNG saved" : "标本卡片图已保存",
      error: uiLang === "en" ? "Could not export PNG" : "无法导出图片",
    });

    try {
      await exportTask;
    } catch {
      return;
    } finally {
      setExportingPng(false);
    }
  }

  const primaryIdleLabel = primaryCopyBlock
    ? primaryCopyBlock.language === "en"
      ? uiLang === "en"
        ? "Copy English"
        : "复制英文提示词"
      : uiLang === "en"
        ? "Copy Chinese"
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
        isDrawer={isDrawer}
        isSaved={isSaved}
        currentIndex={currentIndex}
        totalCount={totalCount}
        closeButtonRef={closeButtonRef}
        onToggleBookmark={onToggleBookmark}
        onSelectAuthor={onSelectAuthor}
        onStep={onStep}
        onClose={onClose}
      />

      <div ref={bodyRef} tabIndex={-1} className="reader-body">
        <div className="reader-body-stage" data-nav-dir={navDirection ?? "none"}>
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
              onVariableChange={handleVariableChange}
              onClearVariables={handleClearVariables}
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
                      const hasHeat = source.likeCount > 0 || source.bookmarkCount > 0;
                      const sourceHeatTitle = hasHeat
                        ? formatPopularityTitle(source.likeCount, source.bookmarkCount, uiLang)
                        : "";
                      const sourceTier = getHeatTier(source.likeCount, source.bookmarkCount);
                      return (
                        <a
                          key={source.id}
                          href={source.xUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="source-link"
                        >
                          <AuthorAvatar
                            src={source.authorAvatar}
                            name={source.authorName}
                            handle={source.authorHandle}
                            size={20}
                            eager={true}
                          />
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
                          {hasHeat && (
                            <span
                              className="source-heat-stats tabular-nums"
                              data-hot={sourceTier === "hot" ? "true" : "false"}
                              data-heat-tier={sourceTier}
                              title={sourceHeatTitle}
                            >
                              <span className="sr-only">{sourceHeatTitle}</span>
                              {source.likeCount > 0 && (
                                <span className="heat-metric" aria-hidden="true">
                                  <Heart size={11} strokeWidth={1.9} className="heat-icon" />
                                  <span>{formatCompactCount(source.likeCount)}</span>
                                </span>
                              )}
                              {source.bookmarkCount > 0 && (
                                <span className="heat-metric" aria-hidden="true">
                                  <Bookmark size={11} strokeWidth={1.9} className="heat-icon" />
                                  <span>{formatCompactCount(source.bookmarkCount)}</span>
                                </span>
                              )}
                            </span>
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
      </div>

      <ReaderActions
        slug={item.slug}
        blockKey={primaryCopyBlock?.id ?? "markdown"}
        uiLang={uiLang}
        hasAnyFilledValue={hasAnyFilledValue}
        primaryIdleLabel={primaryIdleLabel}
        primaryCopiedLabel={primaryCopiedLabel}
        exportingPng={exportingPng}
        onCopyShareLink={handleCopyShareLink}
        onCopyParameterizedLink={handleCopyParameterizedLink}
        onExportPng={handleExportPng}
        onCopyPrimary={handleCopyPrimary}
      />
    </>
  );
}

export function PromptReader({
  item,
  uiLang,
  initialVariant,
  initialUrlVars,
  isSaved,
  escapeDisabled,
  currentIndex,
  totalCount,
  navDirection,
  onToggleBookmark,
  onSelectAuthor,
  onStep,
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

  useEffect(() => {
    if (!item || totalCount <= 1 || currentIndex < 0) return;
    function handleStepKeyDown(event: KeyboardEvent) {
      if (
        escapeDisabled ||
        event.isComposing ||
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        isEditableTarget(event.target)
      ) {
        return;
      }
      if (event.target instanceof HTMLElement && event.target.getAttribute("role") === "tab") {
        return;
      }
      if (event.key === "ArrowLeft" && currentIndex > 0) {
        event.preventDefault();
        onStep("prev");
      } else if (event.key === "ArrowRight" && currentIndex < totalCount - 1) {
        event.preventDefault();
        onStep("next");
      }
    }
    window.addEventListener("keydown", handleStepKeyDown);
    return () => window.removeEventListener("keydown", handleStepKeyDown);
  }, [item, escapeDisabled, currentIndex, totalCount, onStep]);

  const activeDialogItem = item ?? renderedItem;
  const isWideDialog = Boolean(
    activeDialogItem && activeDialogItem.promptBlocks.length > 1 && viewMode === "bilingual",
  );

  if (!isDesktop) {
    return (
      <Drawer.Root
        open={item !== null}
        shouldScaleBackground={true}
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
                initialVariant={initialVariant}
                initialUrlVars={initialUrlVars}
                isSaved={isSaved}
                currentIndex={currentIndex}
                totalCount={totalCount}
                navDirection={navDirection}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                onToggleBookmark={onToggleBookmark}
                onSelectAuthor={onSelectAuthor}
                onStep={onStep}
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
            initialVariant={initialVariant}
            initialUrlVars={initialUrlVars}
            isSaved={isSaved}
            currentIndex={currentIndex}
            totalCount={totalCount}
            navDirection={navDirection}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onToggleBookmark={onToggleBookmark}
            onSelectAuthor={onSelectAuthor}
            onStep={onStep}
            onClose={handleRequestClose}
            onSelectSlug={onSelectSlug}
            isDrawer={false}
          />
        </div>
      </div>
    </div>
  );
}
