import { ArrowUpRight, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { copyText } from "../lib/clipboard";
import { promptBySlug } from "../lib/dataset";
import {
  buildBilingualPairs,
  extractExtraPatternMarkdown,
  formatDomainLabel,
  formatSectionLabel,
  formatTriggerLabel,
  formatVariableLabel,
  getItemDescription,
  getItemTitle,
  getOriginLanguage,
  splitTemplateSegments,
  substituteTemplate,
  type UiLang,
} from "../lib/labels";
import type { PromptBlock, PromptItem, PromptLanguage } from "../types/prompt";
import { CopyMorphButton } from "./CopyMorphButton";
import { MarkdownContent } from "./MarkdownContent";

type ReaderViewMode = "en" | "zh" | "bilingual";

interface PromptReaderProps {
  item: PromptItem | null;
  uiLang: UiLang;
  escapeDisabled: boolean;
  onClose: () => void;
  onSelectSlug: (slug: string) => void;
}

const DESKTOP_MEDIA = "(min-width: 768px)";
const MODAL_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];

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

interface ReaderInnerProps {
  item: PromptItem;
  uiLang: UiLang;
  viewMode: ReaderViewMode;
  onViewModeChange: (mode: ReaderViewMode) => void;
  onClose: () => void;
  onSelectSlug: (slug: string) => void;
  isDrawer: boolean;
}

function PromptCanvas({
  block,
  variableValues,
  className,
}: {
  block: PromptBlock;
  variableValues: Readonly<Record<string, string>>;
  className?: string;
}) {
  return (
    <pre className={className ? `prompt-canvas ${className}` : "prompt-canvas"} data-vaul-no-drag="">
      {splitTemplateSegments(block.content, variableValues).map((segment, index) =>
        segment.kind === "variable" ? (
          <mark
            key={`${block.id}-${index}`}
            className={
              segment.filled ? "var-token var-token-filled" : "var-token var-token-empty"
            }
          >
            {segment.value}
          </mark>
        ) : (
          <span key={`${block.id}-${index}`}>{segment.value}</span>
        ),
      )}
    </pre>
  );
}

function PromptReaderContent({
  item,
  uiLang,
  viewMode,
  onViewModeChange,
  onClose,
  onSelectSlug,
  isDrawer,
}: ReaderInnerProps) {
  const pairs = useMemo(() => buildBilingualPairs(item.promptBlocks), [item.promptBlocks]);
  const [activePairIndex, setActivePairIndex] = useState(0);
  const [headerLangOverride, setHeaderLangOverride] = useState<PromptLanguage | null>(null);
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setActivePairIndex(0);
    setHeaderLangOverride(null);
    setVariableValues({});
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [item.slug]);

  useEffect(() => {
    setHeaderLangOverride(null);
  }, [uiLang]);

  useEffect(() => {
    if (!isDrawer) {
      closeButtonRef.current?.focus();
    }
  }, [isDrawer, item.slug]);

  const activePair = pairs[activePairIndex] ?? pairs[0] ?? null;
  const hasBothLanguages = Boolean(activePair?.en && activePair?.zh);
  const originLang = activePair ? activePair.originalLanguage : getOriginLanguage(item);

  const effectiveMode: ReaderViewMode = hasBothLanguages
    ? viewMode
    : activePair?.en
      ? "en"
      : "zh";

  const activeSingleBlock: PromptBlock | null = activePair
    ? effectiveMode === "en"
      ? (activePair.en ?? activePair.zh)
      : effectiveMode === "zh"
        ? (activePair.zh ?? activePair.en)
        : originLang === "en"
          ? (activePair.en ?? activePair.zh)
          : (activePair.zh ?? activePair.en)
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

  const variableDescriptionMap = useMemo(
    () => new Map(item.variables.map((variable) => [variable.name, variable.description])),
    [item.variables],
  );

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

  const headerLang: PromptLanguage = headerLangOverride ?? uiLang;
  const displayTitle = getItemTitle(item, headerLang);
  const displayDescription = getItemDescription(item, headerLang);
  const triggerLabels = item.triggers.map((trigger) =>
    formatTriggerLabel(trigger, headerLang),
  );
  const domainLabels = item.domains.map((domain) =>
    formatDomainLabel(domain, headerLang),
  );

  const headerToggleLabel =
    headerLang === "zh"
      ? originLang === "en"
        ? "显示原文"
        : "English"
      : "查看中文";

  const enColLabel =
    originLang === "en"
      ? uiLang === "en"
        ? "English (Original)"
        : "English 原文"
      : uiLang === "en"
        ? "English"
        : "English 对照";

  const zhColLabel =
    originLang === "zh"
      ? uiLang === "en"
        ? "中文 (Original)"
        : "中文原文"
      : uiLang === "en"
        ? "中文"
        : "中文对照";

  const modeTabs: { id: ReaderViewMode; label: string }[] =
    originLang === "en"
      ? [
          { id: "en", label: uiLang === "en" ? "English" : "English 原文" },
          { id: "zh", label: uiLang === "en" ? "中文" : "中文对照" },
          { id: "bilingual", label: uiLang === "en" ? "Bilingual" : "双语对照" },
        ]
      : [
          { id: "zh", label: uiLang === "en" ? "中文" : "中文原文" },
          { id: "en", label: uiLang === "en" ? "English" : "English 对照" },
          { id: "bilingual", label: uiLang === "en" ? "Bilingual" : "双语对照" },
        ];

  async function copyBlockWithToast(block: PromptBlock): Promise<boolean> {
    const payload = substituteTemplate(block.content, variableValues);
    const ok = await copyText(payload);
    if (ok) {
      const msg =
        uiLang === "en"
          ? block.language === "en"
            ? "English prompt copied"
            : "Chinese prompt copied"
          : block.language === "en"
            ? "已复制 English 原文"
            : "已复制中文提示词";
      toast.success(msg, { id: "copy-prompt" });
    } else {
      toast.error(
        uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板",
        { id: "copy-error" },
      );
    }
    return ok;
  }

  async function handleCopyPrimary(): Promise<boolean> {
    if (primaryCopyBlock) {
      return copyBlockWithToast(primaryCopyBlock);
    }
    const ok = await copyText(item.bodyMarkdown);
    if (ok) {
      toast.success(uiLang === "en" ? "Markdown copied" : "已复制 Markdown", {
        id: "copy-prompt",
      });
    } else {
      toast.error(
        uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板",
        { id: "copy-error" },
      );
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
      toast.error(
        uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板",
        { id: "copy-error" },
      );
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
      <div className="reader-header">
        <div className="reader-header-copy">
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
            {triggerLabels.length > 0 ? (
              triggerLabels.map((label) => <span key={`t-${label}`}>{label}</span>)
            ) : (
              <span>{formatSectionLabel(item.section, headerLang)}</span>
            )}
            {domainLabels.map((label) => (
              <span key={`d-${label}`}>{label}</span>
            ))}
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
              onClick={() => setHeaderLangOverride(headerLang === "zh" ? "en" : "zh")}
            >
              {headerToggleLabel}
            </button>
          </div>
        </div>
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

      <div ref={bodyRef} className="reader-body">
        {(hasBothLanguages || pairs.length > 1) && (
          <div className="reader-controls-row" data-vaul-no-drag="">
            {hasBothLanguages && (
              <div
                className="variant-switcher"
                role="tablist"
                aria-label={uiLang === "en" ? "Prompt language view" : "切换提示词语言视图"}
              >
                {modeTabs.map((tab) => {
                  const selected = tab.id === effectiveMode;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className="variant-tab"
                      onClick={() => onViewModeChange(tab.id)}
                    >
                      {selected && (
                        <motion.span
                          layoutId="variant-pill"
                          className="variant-tab-bg"
                          transition={{ type: "spring", duration: 0.22, bounce: 0 }}
                        />
                      )}
                      <span className="variant-tab-label">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {pairs.length > 1 && (
              <div
                className="variant-switcher sub-variant-switcher"
                role="tablist"
                aria-label={uiLang === "en" ? "Prompt variants" : "切换提示词子模板"}
              >
                {pairs.map((pair, index) => {
                  const selected = index === activePairIndex;
                  const label =
                    pair.title ?? (uiLang === "en" ? "Standard" : "标准版");
                  return (
                    <button
                      key={pair.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className="variant-tab"
                      title={label}
                      onClick={() => setActivePairIndex(index)}
                    >
                      {selected && (
                        <motion.span
                          layoutId="sub-variant-pill"
                          className="variant-tab-bg"
                          transition={{ type: "spring", duration: 0.22, bounce: 0 }}
                        />
                      )}
                      <span className="variant-tab-label">{label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activePair && activeVariables.length > 0 && (
          <section
            className="variables-section"
            aria-label={uiLang === "en" ? "Prompt variables" : "变量填参"}
            data-vaul-no-drag=""
          >
            <div className="variables-header">
              <h3 className="section-label">
                {uiLang === "en" ? "Variables" : "变量填参"}
              </h3>
              {hasAnyFilledValue && (
                <button
                  type="button"
                  className="clear-vars-btn"
                  onClick={() => setVariableValues({})}
                >
                  {uiLang === "en" ? "Clear" : "清空"}
                </button>
              )}
            </div>
            <div className="variables-grid">
              {activeVariables.map((variableName) => {
                const inputId = `var-${item.slug}-${variableName}`;
                const formattedLabel = formatVariableLabel(variableName, uiLang);
                const rawHint = variableDescriptionMap.get(variableName) ?? null;
                const hint =
                  uiLang === "zh" &&
                  rawHint &&
                  rawHint.trim().toLowerCase() !== formattedLabel.trim().toLowerCase()
                    ? rawHint
                    : null;
                return (
                  <div key={variableName} className="variable-field">
                    <label htmlFor={inputId} className="variable-label">
                      {formattedLabel}
                    </label>
                    <input
                      id={inputId}
                      type="text"
                      className="variable-input"
                      placeholder={`{{${variableName}}}`}
                      enterKeyHint="done"
                      value={variableValues[variableName] ?? ""}
                      onChange={(event) => {
                        const nextValue = event.target.value;
                        setVariableValues((prev) => ({
                          ...prev,
                          [variableName]: nextValue,
                        }));
                      }}
                    />
                    {hint && <span className="variable-hint">{hint}</span>}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {activePair ? (
          effectiveMode === "bilingual" && activePair.en && activePair.zh ? (
            <div className="bilingual-grid" data-vaul-no-drag="">
              <div className="bilingual-col">
                <div className="bilingual-col-header">
                  <span className="bilingual-col-label">{enColLabel}</span>
                  <CopyMorphButton
                    key={`${activePair.en.id}-col-copy`}
                    variant="icon"
                    icon="copy"
                    idleLabel="Copy"
                    copiedLabel={primaryCopiedLabel}
                    ariaLabel={uiLang === "en" ? "Copy English" : "复制 English"}
                    onAction={() => {
                      const block = activePair.en;
                      return block ? copyBlockWithToast(block) : Promise.resolve(false);
                    }}
                  />
                </div>
                <PromptCanvas
                  block={activePair.en}
                  variableValues={variableValues}
                  className="bilingual-canvas"
                />
              </div>

              <div className="bilingual-col">
                <div className="bilingual-col-header">
                  <span className="bilingual-col-label">{zhColLabel}</span>
                  <CopyMorphButton
                    key={`${activePair.zh.id}-col-copy`}
                    variant="icon"
                    icon="copy"
                    idleLabel="复制"
                    copiedLabel={primaryCopiedLabel}
                    ariaLabel={uiLang === "en" ? "Copy Chinese" : "复制中文"}
                    onAction={() => {
                      const block = activePair.zh;
                      return block ? copyBlockWithToast(block) : Promise.resolve(false);
                    }}
                  />
                </div>
                <PromptCanvas
                  block={activePair.zh}
                  variableValues={variableValues}
                  className="bilingual-canvas"
                />
              </div>
            </div>
          ) : activeSingleBlock ? (
            <PromptCanvas block={activeSingleBlock} variableValues={variableValues} />
          ) : null
        ) : (
          <MarkdownContent markdown={item.bodyMarkdown} onSelectSlug={onSelectSlug} />
        )}

        {activePair && item.triggerScene && (
          <section className="context-section">
            <h3 className="section-label">
              {uiLang === "en" ? "When to use" : "触发场景"}
            </h3>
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
                <h3 className="section-label">
                  {uiLang === "en" ? "Related" : "相关推荐"}
                </h3>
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
                <h3 className="section-label">
                  {uiLang === "en" ? "Source" : "原始出处"}
                </h3>
                <div className="sources-list">
                  {item.sources.map((source) => (
                    <a
                      key={source.id}
                      href={source.xUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="source-link"
                    >
                      <span className="source-handle">@{source.authorHandle}</span>
                      <span>{source.authorName}</span>
                      <ArrowUpRight size={14} strokeWidth={1.9} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="reader-action-bar">
        <CopyMorphButton
          key={`${item.slug}-${uiLang}-share`}
          variant="secondary"
          icon="link"
          idleLabel={uiLang === "en" ? "Share Link" : "分享链接"}
          copiedLabel={uiLang === "en" ? "Link Copied" : "链接已复制"}
          ariaLabel={uiLang === "en" ? "Copy share link" : "复制分享链接"}
          onAction={handleCopyShareLink}
        />
        <CopyMorphButton
          key={`${item.slug}-${primaryCopyBlock?.id ?? "markdown"}-${uiLang}-copy`}
          variant="primary"
          icon="copy"
          idleLabel={primaryIdleLabel}
          copiedLabel={primaryCopiedLabel}
          ariaLabel={primaryIdleLabel}
          onAction={handleCopyPrimary}
        />
      </div>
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
  const prefersReducedMotion = useReducedMotion();
  const [viewMode, setViewMode] = useState<ReaderViewMode>(() =>
    item ? getOriginLanguage(item) : "en",
  );

  useEffect(() => {
    if (item) {
      setViewMode(getOriginLanguage(item));
    }
  }, [item]);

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

  const isWideDialog =
    Boolean(item && item.promptBlocks.length > 1 && viewMode === "bilingual");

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
              <PromptReaderContent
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

  return (
    <AnimatePresence>
      {item && (
        <div key="desktop-reader-layer">
          <motion.div
            className="dialog-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.15 : 0.2, ease: MODAL_EASE }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                onClose();
              }
            }}
          />
          <div className="dialog-positioner">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="prompt-reader-title"
              className={
                isWideDialog ? "dialog-surface dialog-surface-wide" : "dialog-surface"
              }
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0, transition: { duration: 0.15, ease: "easeOut" } }
                  : { opacity: 0, scale: 0.96, transition: { duration: 0.16, ease: MODAL_EASE } }
              }
              transition={{ duration: prefersReducedMotion ? 0.15 : 0.22, ease: MODAL_EASE }}
            >
              <PromptReaderContent
                item={item}
                uiLang={uiLang}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                onClose={onClose}
                onSelectSlug={onSelectSlug}
                isDrawer={false}
              />
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
