import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatVariableLabel,
  type PromptPair,
  splitTemplateSegments,
  type UiLang,
} from "../../lib/labels";
import type { PromptBlock, PromptItem, PromptLanguage } from "../../types/prompt";
import { CopyMorphButton } from "../CopyMorphButton";
import { PromptText } from "../PromptText";
import { SlidingPillIndicator } from "../SlidingPillIndicator";

export type ReaderViewMode = "en" | "zh" | "bilingual";

interface ReaderTemplateProps {
  item: PromptItem;
  uiLang: UiLang;
  pairs: readonly PromptPair[];
  activePairIndex: number;
  activePair: PromptPair;
  hasBothLanguages: boolean;
  originLang: PromptLanguage;
  effectiveMode: ReaderViewMode;
  activeSingleBlock: PromptBlock | null;
  counterpartSingleBlock: PromptBlock | null;
  activeVariables: readonly string[];
  variableValues: Readonly<Record<string, string>>;
  onViewModeChange: (mode: ReaderViewMode) => void;
  onActivePairChange: (index: number) => void;
  onVariableChange: (name: string, value: string) => void;
  onClearVariables: () => void;
  onCopyBlock: (block: PromptBlock) => Promise<boolean>;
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
  const segments = useMemo(
    () => splitTemplateSegments(block.content, variableValues),
    [block.content, variableValues],
  );

  return (
    <pre
      className={className ? `prompt-canvas ${className}` : "prompt-canvas"}
      data-vaul-no-drag=""
    >
      <PromptText blockId={block.id} segments={segments} />
    </pre>
  );
}

export function ReaderTemplate({
  item,
  uiLang,
  pairs,
  activePairIndex,
  activePair,
  hasBothLanguages,
  originLang,
  effectiveMode,
  activeSingleBlock,
  counterpartSingleBlock,
  activeVariables,
  variableValues,
  onViewModeChange,
  onActivePairChange,
  onVariableChange,
  onClearVariables,
  onCopyBlock,
}: ReaderTemplateProps) {
  const [promptHoverPeek, setPromptHoverPeek] = useState(false);
  const [hoveredVarName, setHoveredVarName] = useState<string | null>(null);
  const [prevViewKey, setPrevViewKey] = useState(`${effectiveMode}:${activePairIndex}`);

  const promptCloseTimerRef = useRef<number | null>(null);

  const nextViewKey = `${effectiveMode}:${activePairIndex}`;
  if (prevViewKey !== nextViewKey) {
    setPrevViewKey(nextViewKey);
    setPromptHoverPeek(false);
  }

  useEffect(() => {
    return () => {
      if (promptCloseTimerRef.current !== null) window.clearTimeout(promptCloseTimerRef.current);
    };
  }, []);

  const variableDescriptionMap = useMemo(
    () => new Map(item.variables.map((variable) => [variable.name, variable.description])),
    [item.variables],
  );

  const hasAnyFilledValue = activeVariables.some(
    (name) => (variableValues[name] ?? "").trim().length > 0,
  );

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

  const primaryCopiedLabel = uiLang === "en" ? "Copied" : "已复制";

  function openPromptPeek() {
    if (promptCloseTimerRef.current !== null) {
      window.clearTimeout(promptCloseTimerRef.current);
      promptCloseTimerRef.current = null;
    }
    setPromptHoverPeek(true);
  }

  function closePromptPeekSoon() {
    if (promptCloseTimerRef.current !== null) {
      window.clearTimeout(promptCloseTimerRef.current);
    }
    promptCloseTimerRef.current = window.setTimeout(() => {
      setPromptHoverPeek(false);
      promptCloseTimerRef.current = null;
    }, 140);
  }

  return (
    <>
      {(hasBothLanguages || pairs.length > 1) && (
        <div className="reader-controls-row" data-vaul-no-drag="">
          {hasBothLanguages && (
            <div
              className="variant-switcher"
              role="tablist"
              aria-label={uiLang === "en" ? "Prompt language view" : "切换提示词语言视图"}
            >
              <SlidingPillIndicator
                activeKey={effectiveMode}
                measureKey={`${uiLang}:${originLang}`}
                className="variant-tab-bg"
              />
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
              <SlidingPillIndicator
                activeKey={String(activePairIndex)}
                measureKey={`${uiLang}:${pairs.length}`}
                className="variant-tab-bg"
              />
              {pairs.map((pair, index) => {
                const selected = index === activePairIndex;
                const label = pair.title ?? (uiLang === "en" ? "Standard" : "标准版");
                return (
                  <button
                    key={pair.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className="variant-tab"
                    title={label}
                    onClick={() => onActivePairChange(index)}
                  >
                    <span className="variant-tab-label">{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeVariables.length > 0 && (
        <section
          className="variables-section"
          aria-label={uiLang === "en" ? "Prompt variables" : "变量填参"}
          data-vaul-no-drag=""
        >
          <div className="variables-header">
            <h3 className="section-label">{uiLang === "en" ? "Variables" : "变量填参"}</h3>
            {hasAnyFilledValue && (
              <button type="button" className="clear-vars-btn" onClick={onClearVariables}>
                {uiLang === "en" ? "Clear" : "清空"}
              </button>
            )}
          </div>
          <div className="variables-grid">
            {activeVariables.map((variableName) => {
              const inputId = `var-${item.slug}-${variableName}`;
              const formattedLabel = formatVariableLabel(variableName, uiLang);
              const counterpartVarLang: PromptLanguage = uiLang === "zh" ? "en" : "zh";
              const counterpartVarLabel = formatVariableLabel(variableName, counterpartVarLang);
              const rawHint = variableDescriptionMap.get(variableName) ?? null;
              const hint =
                uiLang === "zh" &&
                rawHint &&
                rawHint.trim().toLowerCase() !== formattedLabel.trim().toLowerCase()
                  ? rawHint
                  : null;
              const varTipText =
                uiLang === "en" && rawHint && rawHint.trim() !== counterpartVarLabel.trim()
                  ? `${counterpartVarLabel} (${rawHint})`
                  : counterpartVarLabel;
              const isVarHovered = hoveredVarName === variableName;
              return (
                <div key={variableName} className="variable-field">
                  <div
                    className="variable-label-row"
                    onPointerEnter={(event) => {
                      if (event.pointerType === "mouse") setHoveredVarName(variableName);
                    }}
                    onPointerLeave={(event) => {
                      if (event.pointerType === "mouse") setHoveredVarName(null);
                    }}
                  >
                    <label htmlFor={inputId} className="variable-label">
                      {formattedLabel}
                    </label>
                    {isVarHovered && (
                      <span className="variable-counterpart-tip" role="tooltip">
                        {varTipText}
                      </span>
                    )}
                  </div>
                  <input
                    id={inputId}
                    type="text"
                    className="variable-input"
                    placeholder={hint ?? `{{${variableName}}}`}
                    enterKeyHint="done"
                    value={variableValues[variableName] ?? ""}
                    onChange={(event) => onVariableChange(variableName, event.target.value)}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div key={`${effectiveMode}-${activePair.id}`} className="reader-template-stage">
        {effectiveMode === "bilingual" && activePair.en && activePair.zh ? (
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
                    return block ? onCopyBlock(block) : Promise.resolve(false);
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
                    return block ? onCopyBlock(block) : Promise.resolve(false);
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
          <div className="prompt-block-card" data-vaul-no-drag="">
            {counterpartSingleBlock && (
              <div className="prompt-block-header">
                <span className="prompt-block-lang">
                  {activeSingleBlock.language === "en" ? enColLabel : zhColLabel}
                </span>
                <button
                  type="button"
                  className="peek-trigger"
                  data-active={promptHoverPeek ? "true" : "false"}
                  aria-expanded={promptHoverPeek}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") openPromptPeek();
                  }}
                  onPointerLeave={(event) => {
                    if (event.pointerType === "mouse") closePromptPeekSoon();
                  }}
                  onClick={() => {
                    setPromptHoverPeek(false);
                    onViewModeChange("bilingual");
                  }}
                >
                  {counterpartSingleBlock.language === "zh" ? "中文释义" : "English"}
                </button>
              </div>
            )}

            <PromptCanvas
              block={activeSingleBlock}
              variableValues={variableValues}
              className={counterpartSingleBlock ? "bilingual-canvas" : undefined}
            />

            {promptHoverPeek && counterpartSingleBlock && (
              <section
                className="translation-popover"
                aria-label={
                  counterpartSingleBlock.language === "zh" ? "中文释义" : "English translation"
                }
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") openPromptPeek();
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === "mouse") closePromptPeekSoon();
                }}
              >
                <div className="bilingual-col-header">
                  <span className="bilingual-col-label">
                    {counterpartSingleBlock.language === "zh" ? zhColLabel : enColLabel}
                  </span>
                  <CopyMorphButton
                    key={`${counterpartSingleBlock.id}-peek-copy`}
                    variant="icon"
                    icon="copy"
                    idleLabel={uiLang === "en" ? "Copy" : "复制"}
                    copiedLabel={primaryCopiedLabel}
                    ariaLabel={
                      counterpartSingleBlock.language === "zh"
                        ? uiLang === "en"
                          ? "Copy Chinese"
                          : "复制中文"
                        : uiLang === "en"
                          ? "Copy English"
                          : "复制 English"
                    }
                    onAction={() => onCopyBlock(counterpartSingleBlock)}
                  />
                </div>
                <PromptCanvas
                  block={counterpartSingleBlock}
                  variableValues={variableValues}
                  className="bilingual-canvas"
                />
              </section>
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}
