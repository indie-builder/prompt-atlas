import { ArrowUpRight, Bookmark, Heart } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { copyText } from "../lib/clipboard";
import { promptBySlug } from "../lib/dataset";
import { getCopyComboEasterEgg } from "../lib/easterEggs";
import {
  buildBilingualPairs,
  extractExtraPatternMarkdown,
  formatCompactCount,
  formatPopularityTitle,
  formatPublishDate,
  formatPublishDateTitle,
  formatVariantTitle,
  getHeatTier,
  getItemTitle,
  getOriginLanguage,
  hasBilingualBlocks,
  substituteTemplate,
  type UiLang,
} from "../lib/labels";
import { playCopy } from "../lib/sound";
import {
  clearSessionVariables,
  resolveInitialVariables,
  writeSessionVariable,
} from "../lib/variableMemory";
import type { PromptBlock, PromptIndexItem, PromptItem } from "../types/prompt";
import { AuthorAvatar } from "./AuthorAvatar";
import { MarkdownContent } from "./MarkdownContent";
import { ReaderActions } from "./reader/ReaderActions";
import { ReaderHeader } from "./reader/ReaderHeader";
import { ReaderTemplate } from "./reader/ReaderTemplate";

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
  onExitComplete?: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

const DESKTOP_MEDIA = "(min-width: 768px)";
const REDUCED_MOTION_MEDIA = "(prefers-reduced-motion: reduce)";
const DIALOG_EXIT_MS = 160;
const DIALOG_EXIT_REDUCED_MS = 140;

interface RetainedReaderSnapshot {
  item: PromptItem;
  isSaved: boolean;
  currentIndex: number;
  totalCount: number;
  navDirection: ReaderNavDirection;
}

function useMediaQuery(queryString: string, defaultMatches: boolean): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === "undefined") return defaultMatches;
    return window.matchMedia(queryString).matches;
  });

  useEffect(() => {
    const query = window.matchMedia(queryString);
    function handleChange(event: MediaQueryListEvent) {
      setMatches(event.matches);
    }
    setMatches(query.matches);
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, [queryString]);

  return matches;
}

function DrawerUnmountGuard({
  slug,
  onUnmounted,
}: {
  slug: string;
  onUnmounted: (slug: string) => void;
}) {
  useEffect(() => {
    return () => {
      onUnmounted(slug);
    };
  }, [slug, onUnmounted]);

  return null;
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
  animateNav: boolean;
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
  animateNav,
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
  const userSelectedPairRef = useRef(false);
  const [variableValues, setVariableValues] = useState<Record<string, string>>(() =>
    resolveInitialVariables(declaredVarNames, initialUrlVars),
  );
  const [exportingPng, setExportingPng] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (userSelectedPairRef.current || initialVariant <= 0 || pairs.length <= 1) return;
    setActivePairIndex(Math.min(initialVariant, pairs.length - 1));
  }, [initialVariant, pairs.length]);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
      if (bodyRef.current.parentElement) {
        bodyRef.current.parentElement.scrollTop = 0;
      }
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
  const originLang = activePair ? activePair.originalLanguage : getOriginLanguage(item);

  const primaryCopyBlock: PromptBlock | null = activePair
    ? originLang === "en"
      ? (activePair.en ?? activePair.zh)
      : (activePair.zh ?? activePair.en)
    : null;

  const activeVariables = useMemo(() => {
    if (!activePair) return [];
    return [...new Set([...(activePair.en?.variables ?? []), ...(activePair.zh?.variables ?? [])])];
  }, [activePair]);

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
        .filter(
          (entry): entry is PromptIndexItem => entry !== undefined && entry.slug !== item.slug,
        ),
    [item.relatedSlugs, item.slug],
  );

  function handleVariableChange(name: string, nextValue: string) {
    setVariableValues((prev) => ({ ...prev, [name]: nextValue }));
    writeSessionVariable(name, nextValue);
  }

  function handleClearVariables() {
    setVariableValues({});
    clearSessionVariables(declaredVarNames);
  }

  async function copyBlockWithToast(block: PromptBlock): Promise<boolean> {
    const payload = substituteTemplate(block.content, variableValues);
    const ok = await copyText(payload);
    if (ok) {
      playCopy();
      const combo = getCopyComboEasterEgg(item.slug, uiLang);
      if (combo) {
        toast.success(combo, { id: "copy-prompt" });
      }
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
        duration: 4000,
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
      playCopy();
      const combo = getCopyComboEasterEgg(item.slug, uiLang);
      if (combo) {
        toast.success(combo, { id: "copy-prompt" });
      }
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
        duration: 4000,
      });
    }
    return ok;
  }

  async function handleCopyShareLink(): Promise<boolean> {
    const shareUrl = `${window.location.origin}${window.location.pathname}?prompt=${encodeURIComponent(item.slug)}`;
    const ok = await copyText(shareUrl);
    if (ok) {
      playCopy();
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
        duration: 4000,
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
      playCopy();
    } else {
      toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
        id: "copy-error",
        duration: 4000,
      });
    }
    return ok;
  }

  async function handleExportPng(): Promise<void> {
    if (exportingPng) return;
    setExportingPng(true);
    const exportTask = (async () => {
      const { exportPromptPng } = await import("../lib/exportPromptPng");
      const ok = await exportPromptPng({
        item,
        block: primaryCopyBlock,
        variableValues,
        uiLang,
        activePairTitle: activePair?.title ? formatVariantTitle(activePair.title, uiLang) : null,
      });
      if (!ok) {
        throw new Error("PNG export failed");
      }
    })();

    toast.promise(exportTask, {
      id: "export-png",
      loading: uiLang === "en" ? "Exporting PNG..." : "正在导出 PNG...",
      success: uiLang === "en" ? "PNG saved" : "已保存 PNG",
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
        <div
          className="reader-body-stage"
          data-nav-dir={animateNav ? (navDirection ?? "none") : "none"}
        >
          {activePair ? (
            <ReaderTemplate
              item={item}
              uiLang={uiLang}
              pairs={pairs}
              activePairIndex={activePairIndex}
              activePair={activePair}
              originLang={originLang}
              activeVariables={activeVariables}
              variableValues={variableValues}
              onActivePairChange={(nextIndex) => {
                userSelectedPairRef.current = true;
                setActivePairIndex(nextIndex);
              }}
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
                  <div className="related-chips" data-vaul-no-drag="">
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
                  <div className="sources-list" data-vaul-no-drag="">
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
        hasActiveVariables={activeVariables.length > 0}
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
  onExitComplete,
}: PromptReaderProps) {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA, true);
  const prefersReducedMotion = useMediaQuery(REDUCED_MOTION_MEDIA, false);
  const [snapshot, setSnapshot] = useState<RetainedReaderSnapshot | null>(() =>
    item ? { item, isSaved, currentIndex, totalCount, navDirection } : null,
  );
  const [prevIsDesktop, setPrevIsDesktop] = useState(isDesktop);
  const [keyboardStep, setKeyboardStep] = useState(false);
  const exitTimerRef = useRef<number | null>(null);
  const currentItemRef = useRef<PromptItem | null>(item);
  const onExitCompleteRef = useRef(onExitComplete);
  const dialogLayerRef = useRef<HTMLDivElement | null>(null);
  const drawerOverlayRef = useRef<HTMLDivElement | null>(null);
  const drawerContentRef = useRef<HTMLDivElement | null>(null);

  if (prevIsDesktop !== isDesktop) {
    setPrevIsDesktop(isDesktop);
    if (item === null) {
      setSnapshot(null);
    }
  } else if (item !== null) {
    if (
      snapshot === null ||
      snapshot.item !== item ||
      snapshot.isSaved !== isSaved ||
      snapshot.currentIndex !== currentIndex ||
      snapshot.totalCount !== totalCount ||
      snapshot.navDirection !== navDirection
    ) {
      setSnapshot({ item, isSaved, currentIndex, totalCount, navDirection });
    }
  }

  useLayoutEffect(() => {
    currentItemRef.current = item;
    onExitCompleteRef.current = onExitComplete;
  }, [item, onExitComplete]);

  const hasSnapshot = snapshot !== null;

  useEffect(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (item !== null || !isDesktop || !hasSnapshot) {
      return;
    }
    const exitMs = prefersReducedMotion ? DIALOG_EXIT_REDUCED_MS : DIALOG_EXIT_MS;
    exitTimerRef.current = window.setTimeout(() => {
      setSnapshot(null);
      exitTimerRef.current = null;
    }, exitMs);
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [item, isDesktop, hasSnapshot, prefersReducedMotion]);

  useEffect(() => {
    if (item === null && !hasSnapshot) {
      onExitCompleteRef.current?.();
    }
  }, [item, hasSnapshot]);

  const activeSnapshot: RetainedReaderSnapshot | null = item
    ? { item, isSaved, currentIndex, totalCount, navDirection }
    : snapshot;
  const isClosing = item === null && activeSnapshot !== null;
  const overlayInert = escapeDisabled || isClosing;
  const overlayInertRef = useRef(overlayInert);

  useLayoutEffect(() => {
    overlayInertRef.current = overlayInert;
    if (dialogLayerRef.current) {
      dialogLayerRef.current.inert = overlayInert;
    }
    if (drawerOverlayRef.current) {
      drawerOverlayRef.current.inert = overlayInert;
    }
    if (drawerContentRef.current) {
      drawerContentRef.current.inert = overlayInert;
    }
  }, [overlayInert, isDesktop, item]);

  const setDrawerOverlayNode = useCallback((node: HTMLDivElement | null) => {
    drawerOverlayRef.current = node;
    if (node) {
      node.inert = overlayInertRef.current;
    }
  }, []);

  const setDrawerContentNode = useCallback((node: HTMLDivElement | null) => {
    drawerContentRef.current = node;
    if (node) {
      node.inert = overlayInertRef.current;
    }
  }, []);

  const handleDrawerContentUnmounted = useCallback((unmountedSlug: string) => {
    if (currentItemRef.current !== null) return;
    setSnapshot((prev) => (prev?.item.slug === unmountedSlug ? null : prev));
  }, []);

  useEffect(() => {
    if (!item || !isDesktop) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (escapeDisabled || event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [item, isDesktop, escapeDisabled, onClose]);

  const handlePointerStep = useCallback(
    (direction: "prev" | "next") => {
      setKeyboardStep(false);
      onStep(direction);
    },
    [onStep],
  );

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
        setKeyboardStep(true);
        onStep("prev");
      } else if (event.key === "ArrowRight" && currentIndex < totalCount - 1) {
        event.preventDefault();
        setKeyboardStep(true);
        onStep("next");
      }
    }
    window.addEventListener("keydown", handleStepKeyDown);
    return () => window.removeEventListener("keydown", handleStepKeyDown);
  }, [item, escapeDisabled, currentIndex, totalCount, onStep]);

  const activeDialogItem = activeSnapshot?.item ?? null;
  const isWideDialog =
    activeDialogItem !== null && hasBilingualBlocks(activeDialogItem.promptBlocks);

  function handleRequestClose() {
    if (item !== null && !isClosing && !escapeDisabled) {
      onClose();
    }
  }

  if (!isDesktop) {
    return (
      <Drawer.Root
        open={item !== null}
        dismissible={!escapeDisabled}
        shouldScaleBackground={!prefersReducedMotion}
        onOpenChange={(open) => {
          if (!open && item !== null && !escapeDisabled) onClose();
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay
            ref={setDrawerOverlayNode}
            className="vaul-overlay"
            style={isClosing ? { pointerEvents: "none" } : undefined}
          />
          <Drawer.Content
            ref={setDrawerContentNode}
            className="vaul-content"
            onEscapeKeyDown={(event) => {
              if (escapeDisabled) event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              if (escapeDisabled) event.preventDefault();
            }}
            onInteractOutside={(event) => {
              if (escapeDisabled) event.preventDefault();
            }}
          >
            <div className="sheet-handle-zone">
              <div className="drag-handle" aria-hidden="true" />
            </div>
            {activeSnapshot && (
              <>
                <DrawerUnmountGuard
                  key={`guard-${activeSnapshot.item.slug}`}
                  slug={activeSnapshot.item.slug}
                  onUnmounted={handleDrawerContentUnmounted}
                />
                <PromptReaderSession
                  key={activeSnapshot.item.slug}
                  item={activeSnapshot.item}
                  uiLang={uiLang}
                  initialVariant={initialVariant}
                  initialUrlVars={initialUrlVars}
                  isSaved={activeSnapshot.isSaved}
                  currentIndex={activeSnapshot.currentIndex}
                  totalCount={activeSnapshot.totalCount}
                  navDirection={activeSnapshot.navDirection}
                  animateNav={!keyboardStep}
                  onToggleBookmark={onToggleBookmark}
                  onSelectAuthor={onSelectAuthor}
                  onStep={handlePointerStep}
                  onClose={handleRequestClose}
                  onSelectSlug={onSelectSlug}
                  isDrawer={true}
                />
              </>
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  if (!activeSnapshot || !activeDialogItem) return null;

  const dialogState = isClosing ? "closing" : "open";

  return (
    <div ref={dialogLayerRef} className="dialog-layer">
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
            isSaved={activeSnapshot.isSaved}
            currentIndex={activeSnapshot.currentIndex}
            totalCount={activeSnapshot.totalCount}
            navDirection={activeSnapshot.navDirection}
            animateNav={!keyboardStep}
            onToggleBookmark={onToggleBookmark}
            onSelectAuthor={onSelectAuthor}
            onStep={handlePointerStep}
            onClose={handleRequestClose}
            onSelectSlug={onSelectSlug}
            isDrawer={false}
          />
        </div>
      </div>
    </div>
  );
}
