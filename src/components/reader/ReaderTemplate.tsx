import { useMemo, useRef, useState } from "react";
import {
  formatVariableLabel,
  formatVariantTitle,
  type PromptPair,
  splitTemplateSegments,
  type UiLang,
} from "../../lib/labels";
import type { PromptBlock, PromptItem, PromptLanguage } from "../../types/prompt";
import { CopyMorphButton } from "../CopyMorphButton";
import { PromptText } from "../PromptText";
import { SlidingPillIndicator } from "../SlidingPillIndicator";

interface ReaderTemplateProps {
  item: PromptItem;
  uiLang: UiLang;
  pairs: readonly PromptPair[];
  activePairIndex: number;
  activePair: PromptPair;
  originLang: PromptLanguage;
  activeVariables: readonly string[];
  variableValues: Readonly<Record<string, string>>;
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
  originLang,
  activeVariables,
  variableValues,
  onActivePairChange,
  onVariableChange,
  onClearVariables,
  onCopyBlock,
}: ReaderTemplateProps) {
  const [hoveredVarName, setHoveredVarName] = useState<string | null>(null);
  const variantTabRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  function handleVariantTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    let nextIndex = -1;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % pairs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + pairs.length) % pairs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = pairs.length - 1;
    }
    if (nextIndex < 0) return;
    const nextPair = pairs[nextIndex];
    if (!nextPair) return;
    event.preventDefault();
    onActivePairChange(nextIndex);
    variantTabRefs.current.get(nextPair.id)?.focus();
  }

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

  const primaryCopiedLabel = uiLang === "en" ? "Copied" : "已复制";

  const bilingualPanes =
    activePair.en && activePair.zh
      ? originLang === "zh"
        ? [
            {
              block: activePair.zh,
              label: zhColLabel,
              idleLabel: "复制",
              ariaLabel: uiLang === "en" ? "Copy Chinese" : "复制中文",
            },
            {
              block: activePair.en,
              label: enColLabel,
              idleLabel: "Copy",
              ariaLabel: uiLang === "en" ? "Copy English" : "复制英文",
            },
          ]
        : [
            {
              block: activePair.en,
              label: enColLabel,
              idleLabel: "Copy",
              ariaLabel: uiLang === "en" ? "Copy English" : "复制英文",
            },
            {
              block: activePair.zh,
              label: zhColLabel,
              idleLabel: "复制",
              ariaLabel: uiLang === "en" ? "Copy Chinese" : "复制中文",
            },
          ]
      : [];

  const singleFallbackBlock = activePair.en ?? activePair.zh;

  return (
    <>
      {pairs.length > 1 ? (
        <div className="reader-controls-row" data-vaul-no-drag="">
          <div
            className="variant-switcher"
            role="tablist"
            aria-label={uiLang === "en" ? "Prompt variants" : "切换模板变体"}
          >
            <SlidingPillIndicator
              activeKey={String(activePairIndex)}
              measureKey={`${uiLang}:${pairs.length}`}
              className="variant-tab-bg"
            />
            {pairs.map((pair, index) => {
              const selected = index === activePairIndex;
              const label = formatVariantTitle(pair.title, uiLang);
              return (
                <button
                  key={pair.id}
                  ref={(node) => {
                    if (node) {
                      variantTabRefs.current.set(pair.id, node);
                    } else {
                      variantTabRefs.current.delete(pair.id);
                    }
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  className="variant-tab"
                  title={label}
                  onClick={() => onActivePairChange(index)}
                  onKeyDown={(event) => handleVariantTabKeyDown(event, index)}
                >
                  <span className="variant-tab-label">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        item.variantPairCount > 1 && <div className="reader-controls-row" aria-hidden="true" />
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
                    autoComplete="off"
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

      <div key={activePair.id} className="reader-template-stage">
        {bilingualPanes.length === 2 ? (
          <div className="bilingual-grid" data-vaul-no-drag="">
            {bilingualPanes.map((pane) => (
              <div key={pane.block.id} className="bilingual-col">
                <div className="bilingual-col-header">
                  <span className="bilingual-col-label">{pane.label}</span>
                  <CopyMorphButton
                    key={`${pane.block.id}-col-copy`}
                    variant="icon"
                    icon="copy"
                    idleLabel={pane.idleLabel}
                    copiedLabel={primaryCopiedLabel}
                    ariaLabel={pane.ariaLabel}
                    onAction={() => onCopyBlock(pane.block)}
                  />
                </div>
                <PromptCanvas
                  block={pane.block}
                  variableValues={variableValues}
                  className="bilingual-canvas"
                />
              </div>
            ))}
          </div>
        ) : singleFallbackBlock ? (
          <div className="bilingual-col" data-vaul-no-drag="">
            <div className="bilingual-col-header">
              <span className="bilingual-col-label">
                {singleFallbackBlock.language === "en" ? enColLabel : zhColLabel}
              </span>
              <CopyMorphButton
                key={`${singleFallbackBlock.id}-single-copy`}
                variant="icon"
                icon="copy"
                idleLabel={singleFallbackBlock.language === "en" ? "Copy" : "复制"}
                copiedLabel={primaryCopiedLabel}
                ariaLabel={
                  singleFallbackBlock.language === "en"
                    ? uiLang === "en"
                      ? "Copy English"
                      : "复制英文"
                    : uiLang === "en"
                      ? "Copy Chinese"
                      : "复制中文"
                }
                onAction={() => onCopyBlock(singleFallbackBlock)}
              />
            </div>
            <PromptCanvas
              block={singleFallbackBlock}
              variableValues={variableValues}
              className="bilingual-canvas"
            />
          </div>
        ) : null}
      </div>
    </>
  );
}
